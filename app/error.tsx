'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { authStyles as s } from '@/components/auth/authStyles';

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error('[error boundary]', error);
  }, [error]);

  const digest = error instanceof Error && 'digest' in error ? String(error.digest) : null;

  return (
    <main style={s.page}>
      <div style={s.card} role="alert">
        <h1 style={s.brand}>Something went wrong</h1>
        <p style={s.subtitle}>
          This page hit an unexpected error. Your saved work is not affected.
          {digest && <><br />Reference: {digest}</>}
        </p>
        <button type="button" style={s.button} onClick={() => retry()}>Try again</button>
        <p style={s.footer}><Link href="/" style={s.link}>Go to the home page</Link></p>
      </div>
    </main>
  );
}
