import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Terms of Service — ApplyIQ' };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of Service</h1>
      <p><em>Last updated: December 7, 2026</em></p>

      <p>
        These terms govern your use of ApplyIQ, operated by [operator legal name] (&ldquo;we&rdquo;). By creating an
        account you agree to them. Our <Link href="/privacy">Privacy Policy</Link> explains how we handle your data.
      </p>

      <h2>Your account</h2>
      <p>
        You must be at least 16 and give a valid email address. Keep your password private; you are responsible for
        activity on your account. Tell us at [contact email] if you think it has been compromised.
      </p>

      <h2>Your content</h2>
      <p>
        You keep ownership of everything you add, including résumés, notes and job postings. You give us permission to
        store and process it only as needed to run ApplyIQ for you. Only add content you have the right to use.
      </p>

      <h2>AI suggestions</h2>
      <p>
        Match scores, keywords, cover letters and other AI output are suggestions and can be wrong or incomplete. Review
        everything before you send it to an employer; you are responsible for what you submit. ApplyIQ does not
        guarantee interviews or job offers.
      </p>

      <h2>Acceptable use</h2>
      <p>
        Do not misuse ApplyIQ: no attempts to access other accounts, overload or probe the service, get around plan or
        rate limits, automate access without permission, or use it for unlawful content or activity.
      </p>

      <h2>Plans</h2>
      <p>
        The free plan has usage limits shown in the app. If paid plans are offered, their price, billing period and
        cancellation terms will be shown before you subscribe, and payments are processed by Stripe.
      </p>

      <h2>Service changes and termination</h2>
      <p>
        We may change or discontinue features. You can delete your account at any time from your profile. We may
        suspend accounts that break these terms; where reasonable we will tell you first and let you export your data.
      </p>

      <h2>Disclaimers and liability</h2>
      <p>
        ApplyIQ is provided &ldquo;as is&rdquo; without warranties of any kind. To the extent the law allows, we are not
        liable for indirect or consequential losses, and our total liability is limited to the amount you paid us in the
        12 months before the claim. Nothing here limits rights you have under consumer law that cannot be waived.
      </p>

      <h2>Changes and contact</h2>
      <p>
        We will post changes here and update the date above. These terms are governed by the laws of [jurisdiction].
        Questions: [contact email].
      </p>
    </>
  );
}
