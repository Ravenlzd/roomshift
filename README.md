# ROOMSHIFT

ROOMSHIFT is an interior design concept studio built with Next.js. The project includes image uploads, a current OpenAI image-editing adapter, Supabase accounts and private storage, and Stripe subscription billing.

## Local development

Requirements: Node.js 20+ and npm.

```sh
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Demo mode is the default when `IMAGE_PROVIDER=demo`; it does not fabricate a transformed image.

## OpenAI image generation

Set `IMAGE_PROVIDER=openai` and add a server-only `OPENAI_API_KEY`. The default model is `gpt-image-2.6-sunburst`. API use is billed by OpenAI. Keep the key out of `.env.example`, source control, and every `NEXT_PUBLIC_*` setting.

## Accounts and database

Create a Supabase project and set:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (server only)

Apply `supabase/migrations/202612260001_roomshift_billing.sql` in the Supabase SQL editor or with the Supabase CLI. The migration creates private design storage, account-scoped subscriptions/projects/designs, and atomic free/paid usage reservations. Configure the Supabase Auth site URL and redirect URL for local development and the deployed site.

Users create an account at `/login`. In production, live transformations fail closed unless Supabase Auth, the admin key, the private storage bucket, and an active subscription are configured. The free account gets one transformation for its lifetime, the Scandinavian, Japandi, and Cozy styles, and one saved room project. Plus is €12.99/month with 20 transformations per billing period, all twelve styles, and up to five saved room projects. Optional room measurements are included as approximate image-generation scale guidance; results are not construction drawings.

## Stripe test mode

Create a recurring €12.99/month ROOMSHIFT Plus price in Stripe test mode. Then set:

- `STRIPE_MODE=test`
- `STRIPE_SECRET_KEY=sk_test_...`
- `STRIPE_PRICE_ID=price_...`
- `STRIPE_WEBHOOK_SECRET=whsec_...`
- `NEXT_PUBLIC_APP_URL=http://localhost:3000`

The server checks that the configured Stripe price is active, EUR, €12.99, and monthly. Enable the Stripe Customer Portal in test mode.

For local webhooks, run Stripe CLI and forward the three subscription events:

```sh
stripe listen --events customer.subscription.created,customer.subscription.updated,customer.subscription.deleted --forward-to localhost:3000/api/billing/webhook
```

Use the `whsec_...` value printed by Stripe CLI for the local `STRIPE_WEBHOOK_SECRET`. Test Checkout with Stripe's documented test card `4242 4242 4242 4242`, any future expiry, and any CVC. Checkout completion alone does not grant access: the verified subscription webhook updates the database, and the transformation API checks the active subscription and reserves usage atomically.

Never use test keys in a live Stripe account or commit them. To switch to live billing, create a live €12.99 monthly price, set `STRIPE_MODE=live`, use live credentials and a production webhook endpoint, and complete the launch checks below.

## Checks

```sh
npm run typecheck
npm test
npm run lint
npm run build
```

## Before accepting real customers

- Configure Stripe tax behavior and VAT obligations for the countries you serve.
- Publish reviewed Terms, Privacy, refund, and subscription cancellation information.
- Verify account ownership, email delivery, webhook retries, subscription cancellation and failed-payment behavior in Stripe test mode.
- Add rate limiting, abuse monitoring, data deletion/retention controls, and a durable job queue.
- Review private storage quotas, backups, and generated-image retention.
- The default request upload cap is 4 MB to fit Vercel Hobby function-body limits. Use direct-to-storage uploads if you need larger room photos.
- Set `STRIPE_MODE=live` only after all test-mode flows work.

Supabase Free projects can pause after a week of low activity and do not include automatic database backups. This setup is suitable for development and test-mode checkout; use an operational plan with backups before relying on it for paying customers.
