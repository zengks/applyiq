import Link from 'next/link';
import { authStyles as s } from '@/components/auth/authStyles';

export default function NotFound() {
  return (
    <main style={s.page}>
      <div style={s.card}>
        <h1 style={s.brand}>Page not found</h1>
        <p style={s.subtitle}>The page you’re looking for doesn’t exist or has moved.</p>
        <Link href="/" style={{ ...s.button, display: 'block', textAlign: 'center', textDecoration: 'none' }}>
          Go to the home page
        </Link>
      </div>
    </main>
  );
}
