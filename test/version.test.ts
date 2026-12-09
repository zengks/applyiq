import { describe, expect, it, vi } from 'vitest';
import { normalizeReleases, normalizeCommits, VERSION_LABEL } from '@/lib/version';

describe('VERSION_LABEL', () => {
  it('looks like "vX.Y.Z (sha)" and never shows the "dev" placeholder', () => {
    expect(VERSION_LABEL).toMatch(/^v[^ ]+( \([0-9a-f]+\))?$/);
    expect(VERSION_LABEL).not.toContain('dev');
  });

  it('drops the sha when the build has no git history', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '1.2.3');
    vi.stubEnv('NEXT_PUBLIC_GIT_SHA', 'dev');
    expect((await import('@/lib/version')).VERSION_LABEL).toBe('v1.2.3');
    vi.stubEnv('NEXT_PUBLIC_GIT_SHA', 'abc1234');
    vi.resetModules();
    expect((await import('@/lib/version')).VERSION_LABEL).toBe('v1.2.3 (abc1234)');
    vi.unstubAllEnvs();
  });
});

describe('normalizeReleases', () => {
  it('maps releases and prefers name over tag', () => {
    const out = normalizeReleases([
      { id: 1, tag_name: 'v0.2.0', name: 'Cost tracking', body: '  notes  ', html_url: 'u', published_at: '2026-06-22T00:00:00Z' },
    ]);
    expect(out[0]).toEqual({
      id: '1', title: 'Cost tracking', date: '2026-06-22T00:00:00Z', body: 'notes', url: 'u', kind: 'release',
    });
  });

  it('falls back to the tag when name is empty, and skips drafts', () => {
    const out = normalizeReleases([
      { id: 2, tag_name: 'v0.1.0', name: '', body: '', html_url: 'u' },
      { id: 3, tag_name: 'v0.3.0-draft', name: 'WIP', draft: true },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].title).toBe('v0.1.0');
  });

  it('handles an empty list', () => {
    expect(normalizeReleases([])).toEqual([]);
  });
});

describe('normalizeCommits', () => {
  it('splits the subject (title) from the body', () => {
    const out = normalizeCommits([
      { sha: 'abc1234def', html_url: 'u', commit: { message: 'Fix bug\n\nDetailed explanation\nmore', author: { date: '2026-06-22T00:00:00Z' } } },
    ]);
    expect(out[0].title).toBe('Fix bug');
    expect(out[0].body).toBe('Detailed explanation\nmore');
    expect(out[0].kind).toBe('commit');
    expect(out[0].id).toBe('abc1234def');
  });

  it('falls back to the short SHA when the message is empty', () => {
    const out = normalizeCommits([{ sha: 'abc1234def', commit: { message: '' } }]);
    expect(out[0].title).toBe('abc1234');
  });
});
