import Link from 'next/link';

// shortcut: placeholder notice and [bracketed] fields; remove both once the owner finalizes the text.
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main style={{ minHeight: '100vh', background: '#f5f3f0', padding: '48px 24px' }}>
      <article className="legal" style={{ maxWidth: 720, margin: '0 auto', background: '#fff', border: '1px solid #e5e1da', borderRadius: 14, padding: '36px 32px', color: '#1c1b19', lineHeight: 1.65, fontSize: 15 }}>
        <p role="note" style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', fontSize: 13, padding: '10px 12px', borderRadius: 9, marginBottom: 24 }}>
          Draft — this text has not been reviewed yet and may change before launch.
        </p>
        {children}
        <p style={{ marginTop: 32, fontSize: 14 }}>
          <Link href="/" style={{ color: '#ec4899', fontWeight: 600 }}>← Back to Pursora</Link>
        </p>
      </article>
    </main>
  );
}
