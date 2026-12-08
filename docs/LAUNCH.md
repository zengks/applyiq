# Launch checklist

Steps to take Pursora from preview deployments to a public production site, in order. Each step depends on the ones before it. Keep project IDs, keys, inbox addresses and dashboard URLs out of this repository.

## 1. Name and domain

- [ ] Secure the name Pursora (renamed from ApplyIQ, which another job-search company uses). Run a USPTO and CIPO trademark search, then buy the domain and claim the app-store and social names.
- [ ] Register the domain and decide the canonical host (apex or `www`) plus a sending subdomain for email (for example `mail.<domain>`).
- [ ] If the name changes, replace the brand string across `app/`, `components/`, `lib/` and `docs/` (a plain text search finds every occurrence).

## 2. Email

Supabase's built-in email sender is rate-limited and meant for development only.

- [ ] Pick a transactional email provider and verify the sending subdomain (SPF, DKIM, DMARC).
- [ ] In Supabase Auth, set custom SMTP with that sender, and turn off link click tracking at the provider so Auth links are not rewritten.
- [ ] Send signup confirmation and password recovery to a test inbox; confirm both land in the inbox (not junk) and both links work.

## 3. Production environment

- [ ] Decide whether the existing hosted Supabase project becomes production. It already holds real accounts; if a fresh project is used instead, plan how those users move or are told.
- [ ] Apply every migration in `supabase/migrations/` to the production database, in order, and confirm with the migration list.
- [ ] Supabase Auth: set the Site URL to `https://<domain>` and allowlist `https://<domain>/auth/callback` and `/auth/confirm`. Keep preview origins on the allowlist only if previews should keep working against the same project.
- [ ] Supabase Auth: keep the 12-character minimum, leaked-password protection and "Secure password change" on.
- [ ] Vercel: create the production deployment target and add the domain. Set production environment variables from `.env.local.example`; `NEXT_PUBLIC_SITE_URL` must be the canonical `https://` origin.
- [ ] Anthropic: set a monthly spend limit on the API key's workspace. The app's own guards (per-user reservations, soft and daily alerts in `lib/costTracker.ts`) only log; they do not cap the provider bill.
- [ ] Set `ADMIN_EMAILS` to the operator's address for the cost dashboard.

## 4. Legal pages

`/privacy` and `/terms` are drafts written from what the app actually stores and sends.

- [ ] Fill in the bracketed fields: operator legal name, contact email, email provider and governing jurisdiction.
- [ ] Have them reviewed for the markets you will serve (for example GDPR for EU users, CCPA/CPRA for California).
- [ ] Remove the draft notice in `app/(legal)/layout.tsx` and update the "Last updated" dates.

## 5. Billing (on hold)

Launching free-only is supported: the Free plan's limits are enforced by the database, and the landing and signup copy promise only the free plan. See [BILLING.md](BILLING.md) before resuming billing.

- [x] Hide "Upgrade to Pro" while billing is on hold. Upgrade prompts and checkout only appear when `NEXT_PUBLIC_BILLING_ENABLED=true`; leave it unset in production.
- [ ] When billing resumes, set `NEXT_PUBLIC_BILLING_ENABLED=true` (a build-time value, so redeploy), restore the Pro trial notice on `/register` from git history and re-check the landing copy.

## 6. Before announcing

- [ ] Run the launch checks in [TESTING.md](TESTING.md) against the production domain, including `/robots.txt` allowing indexing and a console free of Content-Security-Policy violations.
- [ ] Create one real account end to end: signup email, onboarding, résumé upload and preview, a job with an AI analysis, export, password reset, and account deletion.
- [ ] Test on a physical phone.
- [ ] Start with an invite-only soft launch and watch Vercel runtime logs and AI spend for a week before announcing publicly.
