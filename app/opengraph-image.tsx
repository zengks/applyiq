import { ImageResponse } from 'next/og';

export const alt = 'ApplyIQ — track every application and tailor it with AI';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 96px', background: '#f5f3f0', color: '#1c1b19' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginBottom: 48 }}>
          <div style={{ width: 88, height: 88, borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)', color: '#fff', fontSize: 52, fontWeight: 800 }}>
            A
          </div>
          <div style={{ fontSize: 44, fontWeight: 800 }}>ApplyIQ</div>
        </div>
        <div style={{ fontSize: 60, fontWeight: 800, lineHeight: 1.15 }}>Land your next role,</div>
        <div style={{ fontSize: 60, fontWeight: 800, lineHeight: 1.15, color: '#ec4899' }}>one smart application at a time.</div>
        <div style={{ fontSize: 30, color: '#6b6862', marginTop: 36 }}>Track every application · Score your fit · Tailor résumés and cover letters</div>
      </div>
    ),
    size,
  );
}
