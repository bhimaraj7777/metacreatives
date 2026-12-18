# Phase 4 • Operations guide

The web app runs on http://127.0.0.1:3040. Its Supabase operations function and report scheduler are deployed. The active project already has the migrations. No billing product, price, subscription, recipient or customer schedule was created during development.

## Workspace plans

| Per workspace | Free | Pro | Agency |
|---|---:|---:|---:|
| Seats including owner and pending invitations | 3 | 10 | 40 |
| Meta accounts | 1 | 5 | 25 |
| Schedules including paused schedules | 1 | 5 | 25 |
| Daily rows in an uploaded report | 5,000 | 30,000 | 100,000 |
| Archived reports | Yes | Yes | Yes |
| Scheduled email | No | Yes | Yes |

These are initial configurable defaults in public.plan_catalog. Update the local demo preview in operations/report.mjs alongside catalog changes. All plans include white-label exports. AI still requires separate approval and is limited to 20 attempts per owner per UTC day. The row cap is an entitlement ceiling. The browser and server can have lower file, payload and execution limits. A downgrade pauses excess schedules, paid email delivery and excess Meta synchronization. Existing rows and memberships remain available. New additions are blocked above the limit. Remove unused resources to regain capacity. No automatic access removal takes place.

## Roles
Owners manage subscription, schedules, team membership, metadata, Meta connections and AI. Owners and Admins can save report branding. Both can import reports, as can Performance Marketers. Analysts and Client Viewers have read and export access. All members can see the workspace's shared reporting data. Use separate workspaces for different clients. From Workspaces choose Manage to invite, revoke or change a member. Invitations use an email-bound, one-time code shared manually.

## Stripe
Use test mode first. Create two recurring Stripe prices with your intended amounts, currency and intervals. Configure the customer portal to allow the desired price changes and cancellation. Register the following webhook URL for customer.subscription.created, customer.subscription.updated and customer.subscription.deleted.

    https://hskonedcdmvmjwiyqjrt.supabase.co/functions/v1/operations?stripe=1

Add these settings to [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/hskonedcdmvmjwiyqjrt/functions/secrets). Never put private keys in browser code, chat or a public repository.

- STRIPE_SECRET_KEY — server API key for the selected mode.
- STRIPE_WEBHOOK_SECRET — signing secret for the endpoint above.
- STRIPE_PRICE_PRO and STRIPE_PRICE_AGENCY — distinct recurring price IDs from the same mode.
- APP_URL — the deployed HTTPS frontend origin, without a path. A public frontend has not been deployed.

Select Plans & Team and choose a paid plan as the workspace owner. Stripe shows pricing and renewal terms. Checkout redirects have no authority to grant entitlements. The signed webhook retrieves the subscription from Stripe, checks the customer, workspace and price, and enables paid access only for active or trialing subscriptions. A past-due or canceled plan falls back to Free. Cancellation at period end remains paid while Stripe reports active. Verify each state with Stripe test subscriptions and redeliver failed events before live billing. Check cancellation before deleting a workspace.

## Reports and email
Open an imported workspace or a synced account. In Reports set the title, agency, client, accent, logos and notes. Save shared branding. Use Print / PDF inside the preview or download HTML. CSV and Excel exports carry data only. The branded view shows up to 50 creatives and totals over all rows.

Scheduled Reports generates an in-app snapshot by default. Pick daily, Monday weekly or first-of-month delivery and a UTC hour. Dates refer to the prior complete calendar period, using source reporting dates. Workers run every five minutes with four claims per batch. Delayed jobs may skip intervening periods. The report uses saved branding, default targets and the latest data in that source. Keep sources client-specific. Replacement imports can change future reports. No-data periods record a status and send no email. Archived snapshots expire after 90 days. Removing a schedule leaves previous snapshots until retention cleanup.

For paid email delivery, verify a sender domain in Resend. Add RESEND_API_KEY and REPORT_FROM, a verified sender email, to Edge Function Secrets. The owner must explicitly confirm the single recipient for each recurring schedule. Email contains text branding and report tables without embedded logos or PDF attachments. Provider acceptance does not establish inbox delivery. Check Resend delivery logs and bounces. Failed deliveries are visible in Monitoring. There is no automatic resend after a recorded email failure.

## Monitoring and release
- Local health check at http://127.0.0.1:3040/api/health
- Hosted worker check at https://hskonedcdmvmjwiyqjrt.supabase.co/functions/v1/operations
- Monitoring shows heartbeat timestamps, Meta sync issues and recent report history. Database heartbeats older than 15 minutes and report worker heartbeats older than 45 minutes are considered delayed. HTTP 503 also signals errors in the most recent batch. Check Supabase function logs and cron.job_run_details when unhealthy.
- Connect a separate uptime monitor to both public endpoints after deploying the frontend for proactive incident notifications. No external paging or error tracking provider is configured.
- Enable leaked-password protection where available in Supabase Auth. Verify live OAuth, billing, refunds and cancellation, email delivery, quota enforcement, backups and alert routing before a public launch.

## Reproduction
For another project follow the earlier setup guides, including phase3.sql and meta.sql. Substitute the new Supabase project URL in phase4-cron.sql. Apply phase4.sql, phase4-guards.sql and phase4-brand.sql. Deploy operations/index.ts as operations including operations/billing.mjs, operations/report.mjs, engine.mjs and strategy.mjs with relative paths preserved. The gateway allows webhooks, scheduler and public health checks. The function verifies Supabase users, signed Stripe events or one-use scheduler tickets itself. Apply phase4-cron.sql last.

Run npm test, npm run build, then npm start -- -H 127.0.0.1 -p 3040. Use node phase4-smoke.mjs with Chrome and a writable sibling work folder. phase4-check.sql is a rollback-only test for an isolated staging project. It claims due jobs inside the test transaction, so avoid concurrent live scheduling when running it.
