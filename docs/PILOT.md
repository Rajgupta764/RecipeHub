# Pilot Launch Runbook

This checklist covers a small public pilot (3–5 home kitchens, 20–50 diners, 2 weeks)
on top of the deployment guide in `docs/DEPLOYMENT.md`.

## 1. Pre-launch gate

- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm --filter api test:e2e` pass.
- [ ] `pnpm --filter api exec prisma migrate status` shows all migrations applied.
- [ ] Production database is backed up and a restore into a scratch database was tested.
- [ ] `JWT_ACCESS_SECRET` is a strong random value; demo passwords are changed or demo
      accounts are removed from the production seed.
- [ ] Only the intended admin account has `ADMIN` role.
- [ ] `CORS_ORIGIN`, `APP_URL`, `VITE_API_URL`, and `COOKIE_SAME_SITE` match the real
      web/api domains; sign-in, refresh, and logout work in an incognito window.
- [ ] `RESEND_API_KEY` + `MAIL_FROM` are set; verification, password reset, and order
      emails arrive (check spam too). The sending domain is verified in Resend.
- [ ] All three `CLOUDINARY_*` variables are set; uploaded images persist after a
      restart and are visible on the web app.
- [ ] Either Razorpay keys + webhook are configured and a live/test payment succeeded
      end-to-end, **or** online payment is intentionally disabled and checkout is COD-only.
- [ ] `VITE_CONTACT_EMAIL` points to a monitored inbox; `/privacy`, `/terms`, `/contact`
      are linked from the footer and reviewed by a legal adviser.
- [ ] `VITE_PLAUSIBLE_DOMAIN` is set (or analytics intentionally disabled) and `/health`
      is monitored by an external uptime check.
- [ ] `TRUST_PROXY` matches the hosting proxy and rate limiting is active in production.
- [ ] Swagger is disabled in production unless intentionally exposed.

## 2. Smoke test with two roles

1. Register a fresh diner, verify the email, log in, and update the profile.
   From the profile's Account & security tab, change the password (confirm other
   sessions are signed out) and change the email (confirm the new address and
   log in with it).
2. Register/log in as a kitchen owner, create a kitchen, upload a cover and a dish.
3. As admin, approve the kitchen; as owner, open it.
4. As the diner, place a COD order with a saved address; confirm confirmation email and
   owner new-order email; walk the order through `ACCEPTED → DELIVERED` and confirm
   status emails/notifications, then submit verified dish reviews and an owner reply.
5. Repeat with an online order if enabled: pay, verify the kitchen can accept only after
   payment, and test a cancelled/unpaid order.
6. Submit a report on a recipe/comment/review; as admin, triage it in `/admin`.
7. Trigger forgot-password; confirm the old password stops working and existing sessions
   are revoked.

## 3. Pilot scope and operating rhythm

- Keep the pilot focused on a few kitchens with reliable menus; add a short onboarding
  call covering menu photos, prices, prep time, packaging and cancellation expectations.
- Confirm each kitchen has a WhatsApp/phone workflow for orders until notification
  preferences are finalized, and tell diners that kitchens are pilot partners.
- **Daily (15 min):** check `/health`, failed email/payment logs, pending reports and
  flagged reviews, active orders, and that last night's backup exists.
- **Weekly:** review metrics below with kitchen owners, fix top 3 friction points,
  collect 5 diner and 5 kitchen-owner feedback notes, and verify a backup restore.

## 4. Metrics to watch

Track weekly by role and kitchen:

| Metric | Definition | Target signal |
|---|---|---|
| Orders placed / completed / cancelled | Counts from `orders` and status history | Low cancellation rate; no stuck `PLACED` orders |
| Delivered GMV | Sum of `total_cents` for `DELIVERED` orders | Growth week over week |
| Average order value | Delivered GMV / delivered orders | Stable or increasing |
| Repeat diners | Diner with ≥2 orders / diners with ≥1 order | Increasing week 2 |
| Kitchen acceptance & fulfilment time | `PLACED→ACCEPTED` and `ACCEPTED→DELIVERED` durations | Under 10 min to accept; under 45 min to deliver |
| Dish ratings | Visible `dish_reviews` average and count | ≥4.0; watch low-rating flags |
| Online payment success | Paid online orders / initiated online payments | ≥90%, zero signature/webhook failures |
| Reports / moderation time | Pending reports and time to resolution | Zero pending >48h |
| API health | 5xx rate and p95 latency from logs/uptime monitor | <1% 5xx; p95 <500 ms |
| Email delivery | Resend delivered/bounced | No increase in bounces |

Useful starter SQL (read-only; run from a reporting tool or `psql`):

```sql
-- Weekly funnel and GMV
SELECT date_trunc('week', placed_at) AS week,
       count(*) AS placed,
       count(*) FILTER (WHERE status = 'DELIVERED') AS delivered,
       count(*) FILTER (WHERE status = 'CANCELLED') AS cancelled,
       coalesce(sum(total_cents) FILTER (WHERE status = 'DELIVERED'), 0) / 100.0 AS delivered_inr
FROM orders
GROUP BY 1 ORDER BY 1 DESC;

-- Diner repeat rate (all time)
SELECT count(*) FILTER (WHERE orders >= 2)::float / greatest(count(*), 1) AS repeat_rate
FROM (SELECT user_id, count(*) AS orders FROM orders GROUP BY user_id) per_user;

-- Slow or stuck placed orders
SELECT id, status, placed_at
FROM orders
WHERE status = 'PLACED' AND placed_at < now() - interval '30 minutes'
ORDER BY placed_at;

-- Moderation queue age
SELECT status, count(*), min(created_at) AS oldest
FROM reports GROUP BY status;

-- Flagged reviews awaiting moderation
SELECT count(*) FROM dishes WHERE flagged_for_review = true;
```

## 5. Incident and rollback

- **API bad deploy:** roll back to the previous Render deploy, verify `/health`, and only
  then investigate logs by `x-request-id`.
- **Web bad deploy:** promote the previous Vercel deployment.
- **Bad data/migration:** stop writes, restore the latest verified `pg_dump` into a scratch
  database first, confirm the data, then restore production with explicit approval.
- **Payment or email outage:** checkout stays COD-capable; if Razorpay is unavailable,
  disable online payment keys to hide the option rather than blocking orders. Note failed
  notifications and follow up manually for affected orders.
- Keep a written log of incidents and follow-ups; do not commit secrets or backups.
