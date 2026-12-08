# ApplyIQ testing and verification

Billing is on hold; see [BILLING.md](BILLING.md). Mocked Stripe calls and test-mode price lookups do not establish a working payment flow.

## Local checks

```sh
npm ci
npm run typecheck
npm run lint
npm run test:run
npm audit --omit=dev
npm run build -- --webpack
```

Vitest configuration lives in `vitest.config.mts`. Tests cover state transitions, returned database errors, ordered save recovery, AI validation/accounting, URL classification and connection guards, Stripe checkout/webhook behavior, and DOCX preview sanitization. Paid external API calls are mocked.

The GitHub Actions workflow uses placeholder credentials and does not access a real Supabase project or spend AI tokens.

## Disposable backend verification

After applying migrations, point `.env.local` at the intended test database and run:

```sh
RUN_BACKEND_VERIFICATION=yes node --env-file=.env.local scripts/verify-backend.mjs
```

The script creates two uniquely named disposable accounts and synthetic records. It tests:

1. Signup profile creation after restricting trigger-function permissions.
2. Free application limits and repeated saves using the same record ID.
3. Cross-account read and write isolation.
4. Pro résumé limits and an atomic, owned default-résumé change.
5. Concurrent Free AI quota reservations and server-only reservation access.
6. Checkout reservation reuse and denied client access to billing coordination.
7. Private file ownership and the storage bucket upload-size limit.
8. Immutable job résumé snapshots, including later vault edits and idempotent saves.
9. Concurrent analysis retries that save one linked analysis/letter bundle.
10. Atomic rollback when any part of a bundle fails.
11. Cross-account and cross-application material references.
12. Reopened posting text, next action, submission history, and actual status events.
13. Application deletion cascading through disposable workspace records.

Its `finally` block removes the generated files and accounts. It never updates existing accounts or creates Stripe subscriptions. Resolve any failed cleanup before treating the run as complete.

## Browser workspace smoke test

`scripts/verify-workspace-browser.mjs` supports a disposable browser walkthrough. Every command requires `RUN_BACKEND_VERIFICATION=yes` and the intended `.env.local`. Use `create` to make the fixture. Credentials are stored with restricted permissions in the OS temporary directory; never copy them into repository files.

Sign in with that fixture, add **Northstar Studio (synthetic)** / **Product Engineer**, paste a synthetic description containing “accessible React,” and save the next action **Follow up with recruiting** with a due date. Attach the fixture's vault résumé. Run the helper with `seed-analysis` to insert a clearly synthetic analysis and letter through the authenticated RPC, avoiding a paid AI call.

In the UI, open the generated letter and save an edited version containing **Edited version for a later application**. Record a submission using the original résumé and original letter. Run `verify` to check the database and change only the disposable vault résumé. Reload the app and reopen the submitted materials: their original text must remain unchanged. Check a 390px viewport and duplicate-creation confirmation. Sign out, then run `cleanup` to remove the fixture and temporary credentials.

## Today and draft recovery

```sh
RUN_BACKEND_VERIFICATION=yes node --env-file=.env.local scripts/verify-today.mjs create
# Complete the browser walkthrough below.
RUN_BACKEND_VERIFICATION=yes node --env-file=.env.local scripts/verify-today.mjs verify-browser
RUN_BACKEND_VERIFICATION=yes node --env-file=.env.local scripts/verify-today.mjs cleanup
```

`create` makes two uniquely named disposable accounts, three synthetic jobs, one résumé, and synthetic analysis/letter/submission snapshots. It checks profile/application/résumé isolation, denied ownership reassignment, quick action persistence, and cross-account denial of materials. It never calls Stripe or changes billing records. Cleanup verifies the generated email before deleting only those disposable accounts.

In the browser, sign in as the first fixture account. Complete Cedar's **Prepare interview examples** action. Reschedule Harbor's **Review the role requirements** to the fixture's `rescheduledDate`. Open Northstar, opt into recovery, replace notes with **Notes recovered after reload.**, and write a new letter **Recovered draft letter for review.** Close while keeping the draft, reload, reopen Northstar, and choose **Restore draft**. Confirm edits are offered for review and have not automatically saved. Save job details and save the letter as a new version. Reopen the original submitted materials; the first résumé and letter must remain unchanged. `verify-browser` checks these results in Supabase. Sign out, sign back in, and confirm device recovery is off and no stored candidate appears.

## Interview scheduling and calendar exports

Use `scripts/verify-planning-schema.sql` only in an isolated schema test database with the scheduling and follow-up draft migrations applied. Its fixture transaction rolls back. It covers row ownership, same-job references, stale writes, time-zone rules, and cascading job deletion.

Use `RUN_BACKEND_VERIFICATION=yes node --env-file=.env.local scripts/verify-planning.mjs create` to exercise the hosted RPCs with two disposable accounts. It checks simultaneous writes, retries, access isolation, and the per-job limit. Run the same command with `cleanup` afterwards.

In the browser, open the fixture interview from **Today** and add **Jordan Recruiter (synthetic)**. Schedule **Portfolio conversation (synthetic)** with that contact, then reschedule it to a new date and time in `America/Vancouver`. Reload and check the contact and time. Complete, reopen, and cancel an interview. Restore an archived contact and check that its appointment link stays intact. Download the interview and confirm the UTC start time and exclusion of private notes and links. The suite uses an independent iCalendar parser for format, escaping, cancellation status, and date-only events.

## Recruiter follow-up drafts

Using the planning fixture, open a job with an interview and saved contact. In **Follow-up drafts**, create an interview thank-you, select the interview, and verify that its linked contact is selected. Edit and save the draft, reload, edit again, and use **Copy draft** to verify the saved subject and message. Copied text must exclude contact email, notes, and the meeting link. Try a check-in without an interview to verify the generic template.

## Transactional email

Hosted Auth email needs a verified sending domain before public signups. Configure SPF, DKIM, and DMARC for a sending subdomain, set the SMTP sender in Supabase Auth, and disable link click tracking so Auth links are not rewritten. Test with a dedicated inbox: signup confirmation, recovery, used-link rejection, old-password rejection, and inbox (not junk) placement. Keep inbox addresses, links, and tokens out of test records.

## Launch checks

- Set the production Supabase Site URL to the canonical HTTPS domain and allowlist its `/auth/callback` endpoint. Keep preview origins separately allowlisted.
- Verify signup and recovery email delivery from the production sender.
- Preserve the 12-character password minimum and [leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) in hosted Auth.
- Keep Supabase Auth "Secure password change" on (sign-in within 24 hours, otherwise reauthentication). Without it, any open session can set a new password through the Auth API, whatever the app's pages allow. Retest password recovery from a real email link after any Auth change.
- Review previously seeded remote test accounts for reused credentials.
- Test mobile navigation, dialogs, keyboard scrolling, uploads, retry notices, and slow/offline saves on a physical phone.
- Measure dashboard load, interaction latency, bundle requests, and AI cost with representative data before claiming performance improvements.
- With a disposable account holding a job, saved versions, a submission, an interview, a contact and an uploaded résumé: download the export from Profile and confirm every section is present; then delete the account and confirm its rows, storage folder and auth user are gone and its old session cookie is rejected.
- Confirm the AI notice on registration, AI Analysis and the job workspace still matches what `/api/analyze` sends.
- On the production domain, `/robots.txt` must allow indexing; preview and local builds return `Disallow: /`.
- Walk through sign-in, résumé upload and preview, AI analysis and export with the console open: the Content-Security-Policy in `next.config.ts` must report no violations. A new third-party script or API origin has to be added there.
- The production setup order (domain, email, environment, legal pages) is in [LAUNCH.md](LAUNCH.md).
- Billing launch checks are listed in [BILLING.md](BILLING.md).
