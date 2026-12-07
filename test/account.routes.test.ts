// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  getUser: vi.fn(), signOut: vi.fn(), verify: vi.fn(), verifierSignOut: vi.fn(),
  subscription: vi.fn(), deleteUser: vi.fn(), list: vi.fn(), remove: vi.fn(), rows: vi.fn(),
  events: [] as string[],
}));

function rowsQuery(table: string) {
  const query = {
    eq: () => query,
    order: () => query,
    range: (from: number) => Promise.resolve(m.rows(table, from)),
  };
  return query;
}
const storage = { from: () => ({ list: m.list, remove: m.remove }) };

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: m.getUser, signOut: m.signOut },
    from: (table: string) => ({ select: () => rowsQuery(table) }),
    storage,
  }),
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: m.subscription }) }) }),
    auth: { admin: { deleteUser: m.deleteUser } },
    storage,
  }),
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { signInWithPassword: m.verify, signOut: m.verifierSignOut } }),
}));

import { GET as exportData } from '@/app/api/account/export/route';
import { POST as deleteAccount } from '@/app/api/account/delete/route';
import { EXPORT_TABLES, blocksDeletion } from '@/lib/server/accountData';

const user = { id: 'user-1', email: 'person@example.com', created_at: '2026-01-01T00:00:00Z' };
const del = (body: unknown) => new Request('https://applyiq.example/api/account/delete', { method: 'POST', body: JSON.stringify(body) });

beforeEach(() => {
  vi.clearAllMocks();
  m.events.length = 0;
  m.getUser.mockResolvedValue({ data: { user } });
  m.verify.mockResolvedValue({ data: { user: { id: user.id } }, error: null });
  m.verifierSignOut.mockResolvedValue({ error: null });
  m.subscription.mockResolvedValue({ data: null, error: null });
  m.rows.mockReturnValue({ data: [], error: null });
  let files = ['a.pdf', 'b.docx'];
  m.list.mockImplementation(async () => ({ data: files.map(name => ({ name })), error: null }));
  m.remove.mockImplementation(async (paths: string[]) => { m.events.push(`remove:${paths.join(',')}`); files = []; return { data: [], error: null }; });
  m.deleteUser.mockImplementation(async () => { m.events.push('deleteUser'); return { error: null }; });
});

describe('account export', () => {
  it('rejects anonymous callers', async () => {
    m.getUser.mockResolvedValue({ data: { user: null } });
    expect((await exportData()).status).toBe(401);
  });

  it('downloads every owned table, paging past the response cap, plus file paths', async () => {
    const page = Array.from({ length: 1000 }, (_, i) => ({ id: `app-${i}` }));
    m.rows.mockImplementation((table: string, from: number) =>
      ({ data: table === 'applications' ? (from === 0 ? page : [{ id: 'app-1000' }]) : [], error: null }));
    const response = await exportData();
    expect(response.headers.get('Content-Disposition')).toMatch(/^attachment; filename="applyiq-export-/);
    const body = await response.json();
    expect(Object.keys(body.tables)).toEqual(EXPORT_TABLES.map(([table]) => table));
    expect(body.tables.applications).toHaveLength(1001);
    expect(body.files).toEqual(['user-1/a.pdf', 'user-1/b.docx']);
    expect(body.account).toEqual({ id: 'user-1', email: 'person@example.com', createdAt: '2026-01-01T00:00:00Z' });
  });

  it('fails instead of returning a partial export', async () => {
    m.rows.mockImplementation((table: string) => ({ data: null, error: table === 'resumes' ? { message: 'boom' } : null }));
    expect((await exportData()).status).toBe(500);
  });
});

describe('account deletion', () => {
  it('requires the correct password and deletes nothing otherwise', async () => {
    m.verify.mockResolvedValue({ data: { user: null }, error: { message: 'Invalid login credentials' } });
    expect((await deleteAccount(del({ password: 'wrong' }))).status).toBe(403);
    expect((await deleteAccount(del({}))).status).toBe(400);
    expect(m.remove).not.toHaveBeenCalled();
    expect(m.deleteUser).not.toHaveBeenCalled();
  });

  it('refuses while a subscription would keep billing', async () => {
    m.subscription.mockResolvedValue({ data: { status: 'active', cancel_at_period_end: false }, error: null });
    expect((await deleteAccount(del({ password: 'right' }))).status).toBe(409);
    expect(m.deleteUser).not.toHaveBeenCalled();
  });

  it('removes stored files, then the auth user, then the session', async () => {
    const response = await deleteAccount(del({ password: 'right' }));
    expect(await response.json()).toEqual({ deleted: true });
    expect(m.events).toEqual(['remove:user-1/a.pdf,user-1/b.docx', 'deleteUser']);
    expect(m.deleteUser).toHaveBeenCalledWith('user-1');
    expect(m.verifierSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(m.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('keeps the account when file removal fails', async () => {
    m.remove.mockResolvedValue({ data: null, error: { message: 'storage down' } });
    expect((await deleteAccount(del({ password: 'right' }))).status).toBe(500);
    expect(m.deleteUser).not.toHaveBeenCalled();
  });
});

describe('blocksDeletion', () => {
  it('blocks only subscriptions that will keep charging', () => {
    expect(blocksDeletion(null)).toBe(false);
    expect(blocksDeletion({ status: 'canceled', cancel_at_period_end: false })).toBe(false);
    expect(blocksDeletion({ status: 'trialing', cancel_at_period_end: false })).toBe(true);
    expect(blocksDeletion({ status: 'active', cancel_at_period_end: true })).toBe(false);
  });
});
