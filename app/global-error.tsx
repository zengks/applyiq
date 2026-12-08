'use client';

import { useEffect } from 'react';

// Replaces the root layout when it fails, so it carries its own html/body and no app imports.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error('[global error]', error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f5f3f0', fontFamily: 'system-ui, sans-serif', color: '#1c1b19' }}>
        <div role="alert" style={{ textAlign: 'center', padding: 24 }}>
          <h1 style={{ fontSize: 22, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ color: '#6b6862', marginBottom: 20 }}>The app failed to load. Please try again.</p>
          <button type="button" onClick={() => retry()} style={{ padding: '12px 20px', borderRadius: 9, border: 'none', background: '#ec4899', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
