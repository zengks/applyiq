// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ getUser: vi.fn(), rows: vi.fn(), rpc: vi.fn(), fetchPosting: vi.fn() }));

vi.mock('@/lib/supabase/server', () => {
  const query = { select: () => query, eq: () => query, in: () => m.rows() };
  return {
    createClient: async () => ({ auth: { getUser: m.getUser }, from: () => query }),
    createAdminClient: () => ({ rpc: m.rpc }),
  };
});
vi.mock('@/lib/server/postingFetch', () => ({ fetchPosting: m.fetchPosting, UnsafePostingUrl: class extends Error {} }));

import { POST } from '@/app/api/posting-status/route';

const ID = '11111111-1111-4111-8111-111111111111';
const request = () => new Request('https://applyiq.example/api/posting-status', {
  method: 'POST', body: JSON.stringify({ ids: [ID] }),
}) as never;

beforeEach(() => {
  vi.clearAllMocks();
  m.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  m.rows.mockResolvedValue({ data: [{ id: ID, url: 'https://jobs.example.com/1' }], error: null });
  m.rpc.mockResolvedValue({ error: null });
  m.fetchPosting.mockResolvedValue({ status: 200, html: '<html><body>Apply now</body></html>' });
});

describe('POST /api/posting-status', () => {
  it('reserves one check per URL before fetching', async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(m.rpc).toHaveBeenCalledWith('reserve_posting_checks', { account_id: 'user-1', urls: 1 });
    expect(m.fetchPosting).toHaveBeenCalledTimes(1);
  });

  it('returns 429 and fetches nothing when the hourly cap is reached', async () => {
    m.rpc.mockResolvedValue({ error: { message: 'Usage limit: Too many job link checks this hour. Please try again later.' } });
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect((await response.json()).error).toMatch(/^Usage limit:/);
    expect(m.fetchPosting).not.toHaveBeenCalled();
  });

  it('fails closed when the reservation cannot be made', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    m.rpc.mockResolvedValue({ error: { message: 'function does not exist' } });
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(m.fetchPosting).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it('skips the reservation when no saved row has a link', async () => {
    m.rows.mockResolvedValue({ data: [{ id: ID, url: '  ' }], error: null });
    const response = await POST(request());
    expect(await response.json()).toEqual({ results: [] });
    expect(m.rpc).not.toHaveBeenCalled();
  });
});
