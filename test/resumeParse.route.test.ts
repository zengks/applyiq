// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ getUser: vi.fn(), upload: vi.fn() }));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: m.getUser }, storage: { from: () => ({ upload: m.upload }) } }),
}));

import { POST } from '@/app/api/resume/parse/route';

// One-page PDF whose only text is "Throwaway resume PDF".
const PDF = Buffer.from('JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMTQ0XSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNSAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA1MSA+PgpzdHJlYW0KQlQgL0YxIDE4IFRmIDIwIDEwMCBUZCAoVGhyb3dhd2F5IHJlc3VtZSBQREYpIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKNSAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlwZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbiAKMDAwMDAwMDI0MSAwMDAwMCBuIAowMDAwMDAwMzQyIDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKNDEyCiUlRU9GCg==', 'base64');

const request = (file: File) => {
  const form = new FormData();
  form.append('file', file);
  return new Request('https://applyiq.example/api/resume/parse', { method: 'POST', body: form }) as never;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  m.upload.mockResolvedValue({ error: null });
});

describe('POST /api/resume/parse', () => {
  it('stores the full PDF after extracting its text', async () => {
    const response = await POST(request(new File([PDF], 'cv.pdf', { type: 'application/pdf' })));
    expect(response.status).toBe(200);
    expect((await response.json()).text).toContain('Throwaway resume PDF');
    const [path, stored] = m.upload.mock.calls[0];
    expect(path).toMatch(/^user-1\/.+-cv\.pdf$/);
    expect(Buffer.from(stored as Uint8Array).equals(PDF)).toBe(true);
  });

  it('rejects a file with no extractable text without storing it', async () => {
    const response = await POST(request(new File(['  \n\t '], 'scan.txt', { type: 'text/plain' })));
    expect(response.status).toBe(422);
    expect((await response.json()).error).toMatch(/No text found/);
    expect(m.upload).not.toHaveBeenCalled();
  });
});
