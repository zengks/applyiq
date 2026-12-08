import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { discardRejectedUpload, persistAction, INITIAL, type State } from '@/lib/store';
import type { Application, Resume } from '@/lib/types';

function makeSupabase() {
  const result = { error: null as unknown, data: { id: 'saved' } };
  const chain = { eq: vi.fn(), select: vi.fn(), single: vi.fn(), then: (resolve: (value: typeof result) => void) => resolve(result) };
  chain.eq.mockReturnValue(chain); chain.select.mockReturnValue(chain); chain.single.mockImplementation(() => Promise.resolve(result));
  const upsert = vi.fn(() => chain);
  const update = vi.fn(() => chain);
  const del = vi.fn(() => chain);
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const from = vi.fn(() => ({ update, upsert, delete: del }));
  return { client: { from, rpc } as unknown as SupabaseClient, from, upsert, update, del, rpc, eq: chain.eq, select: chain.select, result };
}

const UID = 'user-123';
const app = (over: Partial<Application> = {}): Application => ({
  id: 'a1', company: 'Stripe', role: 'FE', status: 'saved', match: 80, deadline: null, url: '', notes: '',
  postingStatus: 'unknown', postingCheckedAt: null, postingNote: '', ...over,
});
const resume = (over: Partial<Resume> = {}): Resume => ({
  id: 'r1', name: 'R', updatedAt: '2026-06-01', jobsMatched: 0, atsScore: 70, isDefault: true, text: 'cv', filePath: 'user-123/x.pdf', ...over,
});

describe('persistAction', () => {
  it('POSTING_CHECK_DONE writes each verdict back to its row', async () => {
    const m = makeSupabase();
    const state: State = { ...INITIAL, applications: [app({ id: 'a1' }), app({ id: 'a2' })] };
    await persistAction({
      type: 'POSTING_CHECK_DONE',
      results: [
        { id: 'a1', status: 'removed', note: 'gone', checkedAt: '2026-06-22T12:00:00.000Z' },
        { id: 'a2', status: 'active', note: 'live', checkedAt: '2026-06-22T12:00:00.000Z' },
      ],
    }, state, m.client, UID);
    expect(m.from).toHaveBeenCalledWith('applications');
    expect(m.update).toHaveBeenCalledWith({ posting_status: 'removed', posting_checked_at: '2026-06-22T12:00:00.000Z', posting_note: 'gone' });
    expect(m.update).toHaveBeenCalledWith({ posting_status: 'active', posting_checked_at: '2026-06-22T12:00:00.000Z', posting_note: 'live' });
    expect(m.eq).toHaveBeenCalledWith('id', 'a1');
    expect(m.eq).toHaveBeenCalledWith('id', 'a2');
  });

  it('POSTING_CHECK_DONE tolerates a row deleted during the check', async () => {
    const m = makeSupabase();
    await persistAction({
      type: 'POSTING_CHECK_DONE',
      results: [{ id: 'gone', status: 'active', note: '', checkedAt: '2026-06-22T12:00:00.000Z' }],
    }, INITIAL, m.client, UID);
    expect(m.update).toHaveBeenCalledOnce();
    expect(m.select).not.toHaveBeenCalled();
  });

  it('ADD_APP inserts the snake-cased row from state.applications[0]', async () => {
    const m = makeSupabase();
    const state: State = { ...INITIAL, applications: [app()] };
    await persistAction({ type: 'ADD_APP', app: app() }, state, m.client, UID);
    expect(m.from).toHaveBeenCalledWith('applications');
    expect(m.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1', user_id: UID, company: 'Stripe', match: 80 }));
  });

  it('UPDATE_APP_STATUS updates by id', async () => {
    const m = makeSupabase();
    await persistAction({ type: 'UPDATE_APP_STATUS', id: 'a1', status: 'offer' }, INITIAL, m.client, UID);
    expect(m.update).toHaveBeenCalledWith({ status: 'offer' });
    expect(m.eq).toHaveBeenCalledWith('id', 'a1');
  });

  it('quick action updates persist only the requested fields within the owner', async () => {
    const m = makeSupabase();
    await persistAction({ type: 'UPDATE_APP_ACTION', id: 'a1', done: true }, INITIAL, m.client, UID);
    expect(m.update).toHaveBeenLastCalledWith({ next_action_done: true });
    await persistAction({ type: 'UPDATE_APP_ACTION', id: 'a1', due: null }, INITIAL, m.client, UID);
    expect(m.update).toHaveBeenLastCalledWith({ next_action_due: null });
    expect(m.eq).toHaveBeenCalledWith('user_id', UID);
    expect(m.eq).toHaveBeenCalledWith('id', 'a1');
    m.result.error = { message: 'No owned row' };
    await expect(persistAction({ type: 'UPDATE_APP_DEADLINE', id: 'a1', deadline: '2026-11-10' }, INITIAL, m.client, UID)).rejects.toEqual(m.result.error);
    expect(m.update).toHaveBeenLastCalledWith({ deadline: '2026-11-10' });
  });

  it('DELETE_APP deletes by id', async () => {
    const m = makeSupabase();
    await persistAction({ type: 'DELETE_APP', id: 'a1' }, INITIAL, m.client, UID);
    expect(m.del).toHaveBeenCalled();
    expect(m.eq).toHaveBeenCalledWith('id', 'a1');
  });

  it('ADD_RESUME inserts mapped row incl. file_path', async () => {
    const m = makeSupabase();
    const state: State = { ...INITIAL, resumes: [resume()] };
    await persistAction({ type: 'ADD_RESUME', resume: resume() }, state, m.client, UID);
    expect(m.upsert).toHaveBeenCalledWith(expect.objectContaining({
      id: 'r1', user_id: UID, name: 'R', file_path: 'user-123/x.pdf', ats_score: 70, is_default: false,
    }));
    expect(m.rpc).toHaveBeenCalledWith('set_default_resume', { resume_id: 'r1' });
  });

  it('SET_DEFAULT_RESUME selects the owned resume atomically', async () => {
    const m = makeSupabase();
    await persistAction({ type: 'SET_DEFAULT_RESUME', id: 'r2' }, INITIAL, m.client, UID);
    expect(m.rpc).toHaveBeenCalledWith('set_default_resume', { resume_id: 'r2' });
    expect(m.update).not.toHaveBeenCalled();
  });

  it('SET_PROFILE upserts the profile', async () => {
    const m = makeSupabase();
    const state: State = { ...INITIAL, profileName: 'Alex', profileTitle: 'Dev', resumeText: 'cv' };
    await persistAction({ type: 'SET_PROFILE', name: 'Alex', title: 'Dev', resume: 'cv' }, state, m.client, UID);
    expect(m.from).toHaveBeenCalledWith('profiles');
    expect(m.upsert).toHaveBeenCalledWith({ id: UID, full_name: 'Alex', job_title: 'Dev', resume_text: 'cv' });
  });

  it('SET_DARK / CLOSE_ONBOARDING update the profile', async () => {
    const m1 = makeSupabase();
    await persistAction({ type: 'SET_DARK', value: true }, INITIAL, m1.client, UID);
    expect(m1.update).toHaveBeenCalledWith({ dark_mode: true });

    const m2 = makeSupabase();
    await persistAction({ type: 'CLOSE_ONBOARDING' }, INITIAL, m2.client, UID);
    expect(m2.update).toHaveBeenCalledWith({ onboarded: true });
  });

  it('UI-only actions perform no DB writes', async () => {
    const m = makeSupabase();
    await persistAction({ type: 'SET_TAB', tab: 'cover' }, INITIAL, m.client, UID);
    await persistAction({ type: 'OPEN_DETAIL', id: 'a1' }, INITIAL, m.client, UID);
    expect(m.from).not.toHaveBeenCalled();
  });

  it('propagates returned database errors instead of reporting a successful save', async () => {
    const m = makeSupabase();
    m.result.error = { message: 'db down', code: 'PGRST000' };
    const state: State = { ...INITIAL, applications: [app()] };
    await expect(persistAction({ type: 'ADD_APP', app: app() }, state, m.client, UID)).rejects.toEqual(m.result.error);
  });
});

describe('persistAction DELETE_RESUME', () => {
  function client(materials: { data: unknown[] | null; error: { message: string } | null }) {
    const calls: string[] = [];
    const del = vi.fn(() => { const q = { eq: vi.fn(() => q), then: (ok: (v: unknown) => void) => ok({ error: null }) }; return q; });
    const lookup = { select: vi.fn(() => lookup), eq: vi.fn(() => lookup), limit: vi.fn(() => Promise.resolve(materials)) };
    const from = vi.fn((table: string) => { calls.push(table); return table === 'resumes' ? { delete: del } : lookup; });
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const remove = vi.fn().mockResolvedValue({ error: null });
    const c = { from, rpc, storage: { from: () => ({ remove }) } } as unknown as SupabaseClient;
    return { c, calls, del, lookup, rpc, remove };
  }
  const removed = resume({ id: 'r1', isDefault: true, filePath: 'user-123/x.pdf' });
  const after: State = { ...INITIAL, resumes: [resume({ id: 'r2', isDefault: true })] };

  it('deletes the row, moves the default and removes an unreferenced file', async () => {
    const m = client({ data: [], error: null });
    await persistAction({ type: 'DELETE_RESUME', resume: removed }, after, m.c, UID);
    expect(m.calls[0]).toBe('resumes');
    expect(m.rpc).toHaveBeenCalledWith('set_default_resume', { resume_id: 'r2' });
    expect(m.lookup.eq).toHaveBeenCalledWith('body->>filePath', 'user-123/x.pdf');
    expect(m.remove).toHaveBeenCalledWith(['user-123/x.pdf']);
  });

  it('keeps the file while a job workspace version links to it', async () => {
    const m = client({ data: [{ id: 'mat-1' }], error: null });
    await persistAction({ type: 'DELETE_RESUME', resume: removed }, after, m.c, UID);
    expect(m.remove).not.toHaveBeenCalled();
  });

  it('keeps the file when the reference check fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const m = client({ data: null, error: { message: 'timeout' } });
    await persistAction({ type: 'DELETE_RESUME', resume: removed }, after, m.c, UID);
    expect(m.remove).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('leaves the default alone when a non-active résumé is removed', async () => {
    const m = client({ data: [], error: null });
    await persistAction({ type: 'DELETE_RESUME', resume: resume({ id: 'r3', isDefault: false, filePath: null }) }, after, m.c, UID);
    expect(m.rpc).not.toHaveBeenCalled();
    expect(m.calls).toEqual(['resumes']);
  });
});

describe('discardRejectedUpload', () => {
  const storageClient = (error: { message: string } | null = null) => {
    const remove = vi.fn().mockResolvedValue({ data: [], error });
    const from = vi.fn(() => ({ remove }));
    return { client: { storage: { from } } as unknown as SupabaseClient, from, remove };
  };

  it('deletes the stored file of a refused résumé', async () => {
    const s = storageClient();
    await discardRejectedUpload({ type: 'ADD_RESUME', resume: resume() }, s.client);
    expect(s.from).toHaveBeenCalledWith('resumes');
    expect(s.remove).toHaveBeenCalledWith(['user-123/x.pdf']);
  });

  it('does nothing for a pasted résumé or another action', async () => {
    const s = storageClient();
    await discardRejectedUpload({ type: 'ADD_RESUME', resume: resume({ filePath: null }) }, s.client);
    await discardRejectedUpload({ type: 'DELETE_APP', id: 'a1' }, s.client);
    expect(s.remove).not.toHaveBeenCalled();
  });

  it('logs when the file cannot be removed', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await discardRejectedUpload({ type: 'ADD_RESUME', resume: resume() }, storageClient({ message: 'denied' }).client);
    expect(error).toHaveBeenCalledWith('[resume] Could not remove the stored file:', 'denied');
    error.mockRestore();
  });
});
