// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ create: vi.fn(), getUser: vi.fn(), reserve: vi.fn(), logUsage: vi.fn() }));

vi.mock('@anthropic-ai/sdk', () => ({ default: class { messages = { create: m.create }; } }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: m.getUser } }) }));
vi.mock('@/lib/costTracker', () => ({
  enforceRateLimits: m.reserve,
  logUsage: m.logUsage,
  RateLimitError: class extends Error {},
}));

import { POST } from '@/app/api/analyze/route';

const result = {
  matchScore: 80, role: 'Engineer', company: 'Co', matchedKeywords: ['a'], missingKeywords: ['b'],
  aiSuggestion: 'Tip', coverLetter: 'Dear Hiring Manager', interviewQuestions: [{ q: 'Q?', hint: 'H' }],
  salaryRange: 'Unknown', industry: 'Tech', seniority: 'Mid', culture: ['x'],
};
const message = { model: 'claude-sonnet-4-6', stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: 'text', text: JSON.stringify(result) }] };
const request = (body: unknown) => new Request('https://applyiq.example/api/analyze', { method: 'POST', body: JSON.stringify(body) }) as never;

beforeEach(() => {
  vi.clearAllMocks();
  m.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  m.reserve.mockResolvedValue(undefined);
  m.create.mockResolvedValue(message);
  m.logUsage.mockResolvedValue({ feature: 'ai_analysis', model: 'claude-sonnet-4-6', costUsd: 0.001, monthSpendUsd: 0.001, softLimitAlert: false });
});

describe('POST /api/analyze', () => {
  it('accepts a saved posting and résumé at their full character limits in multi-byte text', async () => {
    const wide = 'é'.repeat(60_000); // 2 bytes each in UTF-8: ~240 KB across both fields
    const response = await POST(request({ jobUrl: '', jobDescription: wide, resumeText: wide }));
    expect(response.status).toBe(200);
  });

  it('returns the paid result when the usage record cannot be written', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    m.logUsage.mockRejectedValue(new Error('database unavailable'));
    const response = await POST(request({ jobUrl: '', jobDescription: 'Saved posting text' }));
    expect(response.status).toBe(200);
    expect((await response.json()).matchScore).toBe(80);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('Usage record failed'), expect.objectContaining({ userId: 'user-1' }));
    error.mockRestore();
  });

  it('does not call the model when the usage reservation fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    m.reserve.mockRejectedValue(new Error('database unavailable'));
    expect((await POST(request({ jobUrl: '', jobDescription: 'Saved posting text' }))).status).toBe(503);
    expect(m.create).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
