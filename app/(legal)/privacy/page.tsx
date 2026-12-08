import type { Metadata } from 'next';
import Link from 'next/link';
import { AI_DATA_NOTICE } from '@/lib/ai';

export const metadata: Metadata = { title: 'Privacy Policy — ApplyIQ' };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p><em>Last updated: December 7, 2026</em></p>

      <p>
        ApplyIQ is operated by [operator legal name] (&ldquo;we&rdquo;). This policy explains what we collect when you
        use ApplyIQ, why, who processes it for us, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your email address and a password (stored only as a hash by our authentication provider), your name and job title.</li>
        <li><strong>Your job search:</strong> the applications you save (company, role, posting link and text, status, deadlines, notes, next actions), interviews, contacts you add, follow-up drafts and submission records.</li>
        <li><strong>Résumés:</strong> résumé text and the files you upload (PDF, DOCX, TXT or Markdown), plus résumé and cover-letter versions you save to a job.</li>
        <li><strong>AI results and usage:</strong> analysis results you save, and a record of each analysis (model, token counts and cost) used to enforce plan limits and control costs.</li>
        <li><strong>Billing, if you subscribe:</strong> your plan and subscription status. Card details are handled by Stripe and never reach us.</li>
      </ul>
      <p>We do not use advertising or third-party analytics trackers.</p>

      <h2>How we use it</h2>
      <p>
        Only to provide ApplyIQ: storing and showing your job search, running the analyses you request, checking whether
        saved postings are still live, enforcing plan limits, preventing abuse, and sending account emails such as
        sign-up confirmation and password reset. We do not sell your data or use it to train AI models.
      </p>

      <h2>AI analysis</h2>
      <p>{AI_DATA_NOTICE} Analyses run only when you start one.</p>

      <h2>Who processes your data</h2>
      <ul>
        <li><strong>Supabase</strong> — database, authentication and file storage.</li>
        <li><strong>Vercel</strong> — hosting and request logs.</li>
        <li><strong>Anthropic</strong> — AI analysis, as described above.</li>
        <li><strong>Stripe</strong> — payments, only if you subscribe.</li>
        <li><strong>[email provider]</strong> — delivery of account emails.</li>
      </ul>
      <p>
        When ApplyIQ checks whether a saved posting is still live, our server visits that posting&rsquo;s link. The page
        content is used only to decide the posting&rsquo;s status and is not stored.
      </p>

      <h2>Cookies and local storage</h2>
      <p>
        We use cookies only to keep you signed in. If you turn on recovery drafts in a job workspace, unsaved edits are
        kept in your browser for up to seven days; signing out clears them.
      </p>

      <h2>Your choices and rights</h2>
      <ul>
        <li><strong>Export:</strong> download all of your data as JSON from <em>Profile → Your data</em>.</li>
        <li><strong>Delete:</strong> delete your account from the same place. This removes your account, saved records and uploaded files immediately; it cannot be undone.</li>
        <li><strong>Correct:</strong> edit or remove your information in the app at any time.</li>
      </ul>
      <p>
        Depending on where you live, you may have further rights (such as objecting to processing or complaining to a
        data-protection authority). Contact us to exercise them.
      </p>

      <h2>Retention</h2>
      <p>
        We keep your data while your account exists and delete it when you delete your account. Hosting and security
        logs kept by our providers expire on their own schedules.
      </p>

      <h2>Security</h2>
      <p>
        Data is encrypted in transit, access is limited to your own account by database rules, and uploaded files are
        stored in a private folder only you can read.
      </p>

      <h2>Children</h2>
      <p>ApplyIQ is not intended for anyone under 16.</p>

      <h2>Changes and contact</h2>
      <p>
        We will post changes here and update the date above; significant changes will be announced in the app. Questions:
        [contact email]. See also our <Link href="/terms">Terms of Service</Link>.
      </p>
    </>
  );
}
