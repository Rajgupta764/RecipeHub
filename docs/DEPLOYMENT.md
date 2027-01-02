# Deployment Guide

Recommended split: **Vercel** for `apps/web`, **Render** for `apps/api`, and a
managed **PostgreSQL** database (Render Postgres or Neon).

## 1. API on Render

The repository includes `render.yaml`, which builds the workspace, applies
Prisma migrations with `prisma migrate deploy`, and starts
`node dist/main` from the API package.

Set these environment variables in Render:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | managed Postgres connection string |
| `JWT_ACCESS_SECRET` | `openssl rand -base64 32` |
| `CORS_ORIGIN` | `https://<your-web-domain>` (comma-separated if multiple) |
| `APP_URL` | `https://<your-web-domain>` (used in email links) |
| `TRUST_PROXY` | `1` behind Render's proxy |
| `COOKIE_SAME_SITE` | `lax` for the same-origin Vercel proxy (or shared custom domain) |
| `RESEND_API_KEY` | Resend API key for verification, reset and order emails |
| `MAIL_FROM` | verified sender, e.g. `RecipeHub <no-reply@yourdomain.com>` |
| `AI_API_KEY` | Gemini key (optional) |
| `AI_MODEL` | `gemini-2.5-flash` (optional) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `RAZORPAY_KEY_ID` | Razorpay key id (optional; enables online payment) |
| `RAZORPAY_KEY_SECRET` | Razorpay key secret |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook secret for payment confirmations |

Health check: `GET /api/v1/health`. Swagger is disabled by default in production;
set `ENABLE_SWAGGER=true` only if you want `/api/docs` public.

Keep `COOKIE_SAME_SITE=lax` (or `strict`) so the refresh cookie is first-party.
The production web app proxies `/api/*` and `/uploads/*` through Vercel to this
Render service, so the browser sees one origin. Mobile Safari/ITP and some mobile
browsers block cross-site cookies, which makes `SameSite=None` log users out
after a reload. Only use `none` for a separate direct cross-site API integration
and expect mobile browser restrictions. The cookie remains `HttpOnly` and
`Secure` in production.

If you use custom domains instead of the proxy, serve the web app and API from
the same site (for example `app.example.com` and `api.example.com`) and keep
`COOKIE_SAME_SITE=lax`.

## 2. Web on Vercel

- Root directory: `apps/web`
- Build command: `pnpm --filter web build` (run from the repository root; Vercel
  detects the pnpm workspace)
- Output directory: `dist`
- Environment variables:
  - `VITE_API_URL` is **not required in production** — production builds use the
    same-origin `/api/v1` proxy defined in `vercel.json`. For local development
    it can remain `http://localhost:3000/api/v1` (or `/api/v1` with the Vite
    proxy).
  - `VITE_CONTACT_EMAIL=support@<your-domain>` (shown on Contact/Privacy/Terms)
  - `VITE_PLAUSIBLE_DOMAIN=<your-site-domain>` (optional privacy-friendly analytics;
    leave unset to disable)
  - `VITE_PLAUSIBLE_SCRIPT_URL` (optional, for self-hosted Plausible)

`apps/web/vercel.json` proxies `/api/:path*` and `/uploads/:path*` to the Render
API before the catch-all rewrite to `/index.html`. That keeps auth cookies
first-party while preserving React Router deep links on refresh.

## 3. Database

1. Create the managed Postgres database.
2. Set `DATABASE_URL` on the API service.
3. Deploy the API; `prisma migrate deploy` runs before startup.
4. Do **not** run `prisma migrate reset` against production.
5. Seed intentionally. The demo seed creates `demo_admin` with the shared demo
   password. For a public launch, change that account's password or omit demo
   accounts from the production seed and create the first admin separately.

## 4. Uploads

Set all three `CLOUDINARY_*` variables in production. New recipe covers, avatars,
cooked-attempt photos, kitchen covers and dish photos upload to Cloudinary under
`recipehub/<type>/`, and replaced/deleted images are removed best-effort.

Without Cloudinary credentials, uploads fall back to `apps/api/uploads` for local
development. That directory is ephemeral on Render's default filesystem, so do
not rely on it in production. The API still serves `/uploads/*` for seeded and
already-stored local files. Committed demo recipe covers live in
`apps/api/seed-assets/covers` and are served from `/uploads/covers/*` as a
fallback, so seeded recipe images work on ephemeral hosts. User-uploaded images
still require Cloudinary in production.

## 5. Email and order notifications

Transactional email uses Resend's HTTPS API. Set `RESEND_API_KEY`, `MAIL_FROM`
and `APP_URL` in production. The app sends:

- account email verification, password-reset and email-change confirmation links;
- an order confirmation to the customer and a new-order alert to the kitchen
  owner when an order is placed;
- order status updates to the customer, plus a cancellation alert to the kitchen
  owner when the customer cancels.

Without `RESEND_API_KEY`, local development logs the email content and tests stay
silent; in production the API logs a warning and order/auth flows still work.
Verify your sending domain in Resend before announcing a public launch.

## 6. Online payments (Razorpay)

Checkout always supports **cash on delivery**. Setting `RAZORPAY_KEY_ID` and
`RAZORPAY_KEY_SECRET` enables the **Pay online** option (UPI, cards, netbanking):

1. The web app creates an order with `paymentMethod: "ONLINE"`.
2. The order page calls `POST /api/v1/payments/orders/:id/initiate`; the API
   creates a Razorpay order server-side and returns the public key id plus
   Razorpay order id.
3. Razorpay Checkout collects payment; the browser posts the signed result to
   `POST /api/v1/payments/orders/:id/verify`.
4. The API verifies the HMAC signature and marks the order `PAID`. Kitchens
   cannot accept an online order until it is paid.

Configure a Razorpay webhook pointing to
`https://<api-domain>/api/v1/payments/webhook` with the `payment.captured`
event and set `RAZORPAY_WEBHOOK_SECRET`; the raw-body signature is verified and
matching orders are marked paid even if the customer closes the browser.
Without Razorpay keys, the checkout hides the online option and COD continues
to work. Paid cancellations currently need a manual refund from the Razorpay
dashboard; there is no automated refund API yet.

## 7. Monitoring and analytics

- **Health checks:** point Render/UptimeRobot/Better Stack at
  `GET /api/v1/health`; it returns `200` with `{ status, db, timestamp }` and
  reports `db: "error"` / `status: "degraded"` if Postgres is unreachable.
- **Request logs:** the API adds an `x-request-id` response header (reusing a
  safe incoming one) and logs one line per request with method, path, status,
  duration and request id. Use the request id to trace failures in Render logs.
- **Error tracking:** Render/Vercel logs are the baseline. For a public launch,
  add Sentry (API + web) using the platform's native integration or an SDK, and
  alert on new error groups and failed payment/email logs.
- **Analytics:** set `VITE_PLAUSIBLE_DOMAIN` on Vercel to load Plausible
  (cookieless page analytics). No analytics script loads when it is unset.
- **Payment/email operations:** watch Razorpay dashboard webhooks and Resend
  delivery/bounce reports; `payments.service.ts` and `mail.service.ts` log
  provider failures without blocking checkout or account flows.

## 8. Backups and restore

Managed Postgres on Render/Neon should have automated daily backups and
point-in-time recovery enabled according to your plan. Keep an independent
logical backup as well:

```bash
pnpm backup:db
# creates backups/recipehub-<timestamp>.dump using pg_dump (custom format)
# copy the file to encrypted off-site storage
pnpm restore:db backups/recipehub-<timestamp>.dump --yes
# or target a staging DB with RESTORE_DATABASE_URL
```

`pg_dump`/`pg_restore` must be installed (Postgres client tools). Never run the
restore command against production without a verified backup and explicit
approval. Test a restore into a scratch database before a pilot launch and
record the restore drill in the release checklist.
