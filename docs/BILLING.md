# Billing status

**Billing is on hold.** Leave the Stripe integration, products, prices, Payment Links, and webhooks as they are until the owner explicitly resumes billing work. Do not activate live payments.

## What exists

- Checkout for a Pro subscription (monthly and annual Price IDs), the Billing Portal, and a webhook handler at `/api/stripe/webhook`.
- Server-controlled `subscriptions`, `billing_checkouts`, and `stripe_webhook_events` tables. Checkout uses a database reservation plus Stripe idempotency keys and refuses repeated trials.
- Unit tests with mocked Stripe calls. These do not prove the complete payment flow works.

## Decisions required before resuming

The Stripe sandbox currently holds an unreconciled CAD subscription Payment Link and a USD Pro checkout configuration. Before changing billing code or Stripe configuration, record:

1. Which Stripe sandbox account the app's test credentials belong to, verified from the Stripe dashboard rather than inferred from a test-mode key.
2. The intended offer: product, currency, interval, prices, trial eligibility, renewal, and cancellation/downgrade behavior.
3. The customer entry point: Payment Link or in-app Checkout, and how a Stripe customer links to an ApplyIQ account.
4. Which existing products, prices, links, portal settings, and webhook endpoints to keep. Preserve experimental records.

## Sandbox checks after resuming

Set `NEXT_PUBLIC_BILLING_ENABLED=true` locally first; without it the app hides upgrade prompts and refuses checkout. Exercise in Stripe test mode: Checkout, trial start and end, renewal, failed payment, cancellation, portal changes, webhook delivery and retries, and the resulting app entitlements. Configure trial reminder emails and review Stripe Tax before accepting real payments. Never commit keys, signing secrets, or payment details.
