'use client';

import Link from 'next/link';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { clearDraftsOnSignOut } from '@/lib/workspaceDraft';

interface Props {
  accountId: string | null;
  colors: { p: string; s: string };
  cardStyle: CSSProperties;
  inputStyle: CSSProperties;
}

/** Export everything the account holds, or delete the account after re-entering the password. */
export default function AccountDataCard({ accountId, colors, cardStyle, inputStyle }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    // Autofill may not emit a React change; read the submitted control.
    const submitted = String(new FormData(event.currentTarget).get('password') ?? password);
    if (!submitted) { setError('Enter your password.'); return; }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: submitted }),
      });
      const data = await res.json().catch(() => ({})) as { deleted?: boolean; error?: string };
      if (!res.ok || !data.deleted) { setError(data.error || 'Could not delete your account. Try again.'); return; }
      clearDraftsOnSignOut({ preventDefault() {} }, accountId);
      window.location.replace('/');
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const button: CSSProperties = { padding: '10px 20px', borderRadius: 9, fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };

  return (
    <div style={cardStyle}>
      <h2 style={{ fontSize: 15, fontWeight: 700, color: colors.p, margin: '0 0 6px' }}>Your data</h2>
      <p style={{ fontSize: 13, color: colors.s, margin: '0 0 16px' }}>
        Download a JSON copy of your jobs, résumés, saved versions, contacts, interviews and usage, or delete your account and everything in it.
        {' '}<Link href="/privacy" style={{ color: '#ec4899' }}>Privacy policy</Link>
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <a href="/api/account/export" download style={{ ...button, border: `1px solid ${colors.s}`, color: colors.p, textDecoration: 'none' }}>
          Download my data
        </a>
        {!confirming && (
          <button type="button" onClick={() => setConfirming(true)} style={{ ...button, border: '1px solid #fca5a5', background: 'transparent', color: '#ef4444' }}>
            Delete account…
          </button>
        )}
      </div>
      {confirming && (
        <form onSubmit={deleteAccount} style={{ marginTop: 16 }}>
          <p style={{ fontSize: 13, color: '#ef4444', margin: '0 0 10px' }}>
            This permanently deletes your account, jobs, résumés and uploaded files. It cannot be undone.
          </p>
          <label htmlFor="delete-password" style={{ fontSize: 13, color: colors.s, display: 'block', marginBottom: 6 }}>Enter your password to confirm</label>
          <input
            id="delete-password" name="password" type="password" autoComplete="current-password"
            value={password} onChange={event => setPassword(event.target.value)} style={inputStyle}
          />
          {error && <div role="alert" style={{ fontSize: 12, color: '#ef4444', marginTop: 8 }}>{error}</div>}
          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <button type="submit" disabled={busy} style={{ ...button, border: 'none', background: '#ef4444', color: '#fff', opacity: busy ? 0.6 : 1 }}>
              {busy ? 'Deleting…' : 'Permanently delete account'}
            </button>
            <button type="button" disabled={busy} onClick={() => { setConfirming(false); setPassword(''); setError(''); }} style={{ ...button, border: `1px solid ${colors.s}`, background: 'transparent', color: colors.p }}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
