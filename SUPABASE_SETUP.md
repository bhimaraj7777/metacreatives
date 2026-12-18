# Phase 2 • Supabase staging

Connect Supabase and identify the staging project by name or project reference. A publishable key and the project URL are sufficient for the browser. The database password and service role key are unnecessary for workspace operations.

1. For a fresh project, apply migration.sql, phase2.sql and phase2_hardening.sql in order using the SQL editor or an authorized Supabase connection. If the original migration already ran, apply phase2.sql and then phase2_hardening.sql. Keep mcs_private outside the exposed Data API schemas. Enable the Data API for public.
2. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local at the app root. Use the project's Connect panel. Never use a secret key in either field.
3. Enable email/password with email confirmation. Set the Auth site URL and allowed redirects to the exact app origin and its trailing-slash form. Local production uses http://127.0.0.1:3040 and development uses http://127.0.0.1:3000. Add your HTTPS deployment before testing hosted links. Enable Google only after configuring the provider ID and secret in Supabase and registering its callback URL in Google Cloud.
4. Run npm ci, npm run build and npm start -- -H 127.0.0.1 -p 3040 after stopping an earlier server on that port. Public variables are embedded at build time. Without both values, only local mode runs. Existing pre-cloud browser data stays on that device and is never uploaded automatically.
5. Sign up, confirm email and create a workspace. Import one daily report per workspace. A confirmed replacement changes the shared report for all members. Open the workspace again to refresh it. Use the workspace button in the header to return to the selector and sign out.
6. Owners manage workspace names, deletion, invitations and roles. Share the one-time code privately with the confirmed invited email address. Codes expire after seven days. Cancel an expired invitation before reissuing. No automatic invitation email. Admin and Performance Marketer can replace reports. Analyst and Client Viewer can read. Membership removal prevents subsequent database reads. An already displayed view rechecks on focus and every 30 seconds. Downloaded exports cannot be revoked.
7. Only report rows sync. Tags, media, notes and targets are session-only in cloud mode. A local-only build uses browser storage. Use one account, currency and objective per workspace. Concurrent replacements are serialized and the last committed report wins.

## Verification
Run npm test for the engine and database suite. PGlite runs PostgreSQL with an auth.users fixture and a simulated auth.uid(). Run node auth-smoke.mjs with Chrome for simulated browser sessions on port 3034. These tests do not contact Supabase.

For a live staging check, use two separate confirmed test accounts. Provide TEST_EMAIL_1, TEST_PASSWORD_1, TEST_EMAIL_2 and TEST_PASSWORD_2 privately in a local ignored .env.test.local file. Run node --env-file=.env.local --env-file=.env.test.local hosted-check.mjs. This creates one temporary workspace, checks report visibility, invitation acceptance, viewer restrictions and revocation, then deletes only that workspace. Remove test credentials after verification. Check signup, reset email and Google redirect separately. Do not use customer accounts.

The connected project already has all three schema scripts applied. Do not rerun them. hosted-isolation.sql tests temporary database identities with transaction rollback. It does not exercise live email or OAuth flows. Google is disabled in the connected project.
