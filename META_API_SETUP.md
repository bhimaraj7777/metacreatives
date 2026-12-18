# Meta Ads setup

The connected project already has the schema, Vault key, Edge Function and five-minute cron job. Do not reapply the migrations.

## Activate
1. In [Meta for Developers](https://developers.facebook.com/apps/), choose the business app with Marketing API and Facebook Login access. Check your app's approved access level for ads_read. For Facebook Login for Business, create a user access token configuration with read-only ads_read permission and copy its Configuration ID. Never request ads_management for this workflow.
2. Register this exact Valid OAuth Redirect URI in the login settings, with no trailing slash.

       https://hskonedcdmvmjwiyqjrt.supabase.co/functions/v1/meta-ads

3. In [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/hskonedcdmvmjwiyqjrt/functions/secrets), add META_APP_ID and META_APP_SECRET. Add META_CONFIG_ID for Login for Business. META_GRAPH_VERSION defaults to v27.0 and can be overridden for an app-supported version. No access token, service-role key or password needs to be shared. Keep secrets out of browser variables and Git.
4. Sign in to Creative Score as workspace owner. Select Meta Ads beside the workspace, Connect Meta, then Continue to Facebook. Complete authorization and paste the single-use confirmation code into the original workspace tab within ten minutes. Never share that code. Click Confirm connection, Refresh accounts, and Add & sync for each account. Each selection shares that report with all members of the chosen workspace.
5. Set each account to manual, hourly, every six hours or daily. Manual is the default. Scheduling queues an immediate run. Refresh status, then View report to load the latest synced rows. Existing dashboard tabs are snapshots. Compare the same dates, currency, events and attribution settings in Ads Manager before using the report for decisions.

## Scope and operational limits
OAuth connects a Meta user after Supabase authentication. The access token is encrypted with AES-GCM and a Supabase Vault key. Disconnect drops that user's local Meta token across workspaces and pauses their schedules. To revoke at the provider, remove authorization at Meta. Remove deletes only the selected workspace's cached Meta report. Each workspace keeps its CSV import separately.

The first pull covers 30 calendar days including today in account time. Subsequent pulls overlap at least eight prior days for attribution changes. Up to 90 days are retained on successful sync. Failed jobs preserve the prior snapshot. Credentials that expire require reconnection. The worker attempts a long-lived user-token exchange for short-lived tokens. It requests daily ad insights without placement or individual asset breakdowns. Generic leads and purchases are mapped from exact action types. Missing values remain missing. Mixed or unsupported objectives may be unscored. No individual asset attribution, creative media fetch, CRM qualification or WhatsApp attribution is provided. The worker never writes to Meta Ads.

The scheduler checks every five minutes and processes up to three due accounts per invocation. A four-minute lease protects against overlapping jobs. The synchronous adapter rejects pulls exceeding 25,000 records and can hit Edge runtime limits earlier. Use asynchronous Marketing API report jobs before onboarding large accounts. An account failure retries after 30 minutes unless reconnection is required. Confirm app review, business verification, data deletion, privacy disclosures and current permission requirements in the Meta developer console before external onboarding.

## Deployment and checks
For a different project, replace the project URL in meta.sql before applying it after the base Supabase migrations. Deploy meta/index.ts and meta/graph.mjs together as meta-ads. Gateway JWT verification is off because the callback and scheduler use separate credentials. Interactive actions validate Supabase sessions and owner access inside the function. The OAuth callback verifies a browser-bound single-use state. Scheduled requests use one-time database tickets. Run meta-hosted-test.sql as a rollback-only database test. Run npm test and node auth-smoke.mjs for local checks. OAuth and live ad data require an authorized test account.

[Meta insights](https://developers.facebook.com/docs/marketing-api/insights/) · [Ad account insights](https://developers.facebook.com/docs/graph-api/reference/adaccount/insights) · [Supabase scheduling](https://supabase.com/docs/guides/functions/schedule-functions)
