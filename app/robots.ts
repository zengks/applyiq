import type { MetadataRoute } from 'next';

// Only the production deployment may be indexed; previews and local builds stay out of search.
export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV !== 'production') {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/dashboard'] } };
}
