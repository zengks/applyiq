# ApplyIQ dependency maintenance

All direct dependencies were checked against npm's stable `latest` tag on November 2 2026. Installed versions are pinned in `package.json`, and the lockfile includes compatible transitive updates.

The update includes Next.js 16.4.4, React 19.3.1, Stripe 23.1.0, Anthropic SDK 1.4.0, Supabase JS 2.118.0, Supabase SSR 0.12.7, and Vitest 5.1.0. The installed dependency tree passes `npm ls --depth=0`.

On November 22, 2026, the pilot release moved the Next.js runtime to 16.4.6. This stable patch includes the fixes from the [November Next.js security release](https://nextjs.org/blog/november-2026-security-release).

On December 7, 2026, patch and minor updates were applied: Next.js 16.5.1, Anthropic SDK 1.18.0, Supabase JS 2.120.0, Tailwind 4.3.5, Vitest 5.1.2, Vite 8.4.1, and related type and tooling packages. Stripe packages stay at 23.1.0 / 10.2.1 while billing is on hold.

## Version exceptions

| Package | Installed | Latest checked | Reason |
| --- | --- | --- | --- |
| `eslint` | 9.39.5 | 10.16.0 | The current Next.js lint plugin dependencies do not declare support for ESLint 10. |
| `typescript` | 6.0.3 | 7.0.2 | The current TypeScript ESLint dependencies require TypeScript below 6.1. |
| `@testing-library/jest-dom` | 7.0.1 | 8.0.0 | Major version; review migration notes separately. |
| `jsdom` | 30.1.3 | 31.0.1 | Major version; review migration notes separately. |
| `stripe`, `@stripe/stripe-js` | 23.1.0, 10.2.1 | 23.2.0, 10.5.0 | Billing hold. |

No dependency was forced past its peer requirements to make the version list appear current. Recheck these constraints on the next maintenance pass.

## Audit result

The production-only audit reported zero findings. The full audit retained 16 moderate findings in development lint tooling, rooted in legacy minimatch dependencies. npm suggested incompatible downgrades for that chain, so `npm audit fix --force` was not used. The remaining findings are not reported as resolved.

```sh
npm outdated
npm audit
npm audit --omit=dev
npm ls --depth=0
```

Apply compatible updates first, review major-version migration notes and peer ranges, then run type checks, lint, tests, and the production build. Verify actual billing and database behavior when upgrading those SDKs; type assertions must not hide changed response fields.
