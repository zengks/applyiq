import { describe, expect, it, vi } from 'vitest';
import { PersistenceQueue, type SyncStatus } from '@/lib/persistenceQueue';

describe('save recovery', () => {
  it('retains failed writes, stops later writes, then retries in order', async () => {
    const statuses: SyncStatus[] = [];
    const queue = new PersistenceQueue(status => statuses.push(status));
    const events: string[] = [];
    let unavailable = true;
    const first = () => { events.push('first'); return unavailable ? Promise.reject({ message: 'database unavailable' }) : Promise.resolve(); };
    expect(await queue.enqueue(first)).toBe(false);
    expect(await queue.enqueue(async () => { events.push('second'); })).toBe(false);
    expect(events).toEqual(['first']);
    expect(statuses.at(-1)).toMatchObject({ pending: 2, saving: false, error: expect.any(String) });
    unavailable = false;
    await queue.retry();
    expect(events).toEqual(['first', 'first', 'second']);
    expect(statuses.at(-1)).toEqual({ pending: 0, saving: false, error: '' });
  });

  it('does not write a newer edit before an earlier slow save finishes', async () => {
    const events: number[] = [];
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const queue = new PersistenceQueue(vi.fn());
    const one = queue.enqueue(async () => { await gate; events.push(1); });
    const two = queue.enqueue(async () => { events.push(2); });
    expect(events).toEqual([]);
    release();
    expect(await Promise.all([one, two])).toEqual([true, true]);
    expect(events).toEqual([1, 2]);
  });

  it('reports the saved-version limit without retrying it or blocking later writes', async () => {
    const statuses: SyncStatus[] = [];
    const queue = new PersistenceQueue(status => statuses.push(status));
    const message = 'This workspace has reached its 200 saved-version limit';
    const limitedSave = vi.fn().mockRejectedValue({ code: 'P0001', message });
    const onRejected = vi.fn();
    const otherSave = vi.fn().mockResolvedValue(undefined);

    const limited = queue.enqueue(limitedSave, onRejected);
    const other = queue.enqueue(otherSave);

    expect(await Promise.all([limited, other])).toEqual([false, true]);
    expect(onRejected).toHaveBeenCalledExactlyOnceWith(message);
    await queue.retry();
    expect(limitedSave).toHaveBeenCalledTimes(1);
    expect(otherSave).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toEqual({ pending: 0, saving: false, error: '' });
  });

  it('drops a plan-limit rejection and keeps saving later writes', async () => {
    const queue = new PersistenceQueue(vi.fn());
    const message = 'Plan limit: Free includes 5 applications. Upgrade or remove a saved application.';
    const onRejected = vi.fn();
    const later = vi.fn().mockResolvedValue(undefined);
    const results = await Promise.all([
      queue.enqueue(() => Promise.reject({ code: 'P0001', message }), onRejected),
      queue.enqueue(later),
    ]);
    expect(results).toEqual([false, true]);
    expect(onRejected).toHaveBeenCalledExactlyOnceWith(message);
    expect(queue.pending).toBe(0);
  });

  it('still blocks on a plan-limit message without the raise code', async () => {
    const queue = new PersistenceQueue(vi.fn());
    expect(await queue.enqueue(() => Promise.reject({ message: 'Plan limit: spoofed' }))).toBe(false);
    expect(queue.pending).toBe(1);
  });

  it.each([
    ['a row removed elsewhere', { code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object' }, /changed or was removed elsewhere/],
    ['a broken reference', { code: '23503', message: 'insert or update violates foreign key constraint' }, /changed or was removed elsewhere/],
    ['a revision conflict', { code: 'P0001', message: 'Record changed elsewhere. Reload saved data and review your edits.' }, /^Record changed elsewhere/],
  ])('drops %s and keeps saving later writes', async (_label, error, expected) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const queue = new PersistenceQueue(vi.fn());
    const refused = vi.fn().mockRejectedValue(error);
    const onRejected = vi.fn();
    const later = vi.fn().mockResolvedValue(undefined);
    expect(await Promise.all([queue.enqueue(refused, onRejected), queue.enqueue(later)])).toEqual([false, true]);
    expect(onRejected).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(expected));
    expect(refused).toHaveBeenCalledTimes(1);
    expect(queue.pending).toBe(0);
  });

  it.each([
    ['a network failure', new TypeError('Failed to fetch')],
    ['a statement timeout', { code: '57014', message: 'canceling statement due to statement timeout' }],
  ])('keeps %s for retry', async (_label, error) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const queue = new PersistenceQueue(vi.fn());
    const onRejected = vi.fn();
    expect(await queue.enqueue(() => Promise.reject(error), onRejected)).toBe(false);
    expect(onRejected).not.toHaveBeenCalled();
    expect(queue.pending).toBe(1);
  });
});
