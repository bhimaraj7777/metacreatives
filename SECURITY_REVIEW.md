# Client account readiness · 19 December 2026

**Hold client onboarding until a test-only Meta identity completes the live checks.**

## Checks performed

- Reviewed Meta OAuth state, token exchange and AES-GCM storage, account selection, sync and disconnect. Server access uses a Supabase service credential, so database policies alone cannot protect against errors in server authorization.
- Reviewed AI owner and email checks, explicit consent and the request's store=false setting. The configured provider still receives submitted material. Obtain client approval before using AI on any client data.
- Reviewed report scheduling and owner checks. Scheduled delivery can send reports outside the workspace. Confirm the destination independently before enabling it.
- Live database checks found row-level security on all public tables and no direct browser grants on Meta credential tables. The rollback-only test in meta-hosted-test.sql checked two synthetic users, report isolation, concurrent job exclusion, ticket reuse and key access restrictions. No client data was imported.
- No connected Meta accounts at review time. Live site returned CSP, framing, referrer and HTTPS security headers. npm audit returned zero known vulnerabilities. These checks cannot guarantee security.
- Supabase flagged disabled leaked-password protection and three private tables with RLS but no policies. Keep private tables closed. Enable leaked-password protection when available and require strong account protection for administrators.

## Changes and tests

The Meta function checks granted permissions before storing a pending token and before using saved tokens. Only ads_read and optional public_profile are permitted. A permission lookup failure blocks access. The callback blocks framing and referrers. Meta actions require a verified email. Report delivery checks workspace and recipient again against the active lease immediately before sending. This reduces stale-recipient risk but cannot recall mail already dispatched.

Run npm test and node scripts/prepare-supabase.mjs before release. Mocked Graph responses exercise the read path and denied grants. They do not establish real API compatibility.

## Required live acceptance checks

1. Use an isolated test-only identity with no client assets. Configure the developer app for ads_read and the exact callback from META_API_SETUP.md. Keep secrets in Supabase. Verify app review status, privacy policy, deletion process and administrator MFA.
2. Use two separate test workspaces with different owners. Test consent, cancellation, expired and reused confirmation codes. Confirm the actual granted scopes and available assets. Stop if client assets appear.
3. Select a test account, compare one manual pull to Ads Manager, and verify a scheduled pull. Confirm only intended workspace members see the report. Test removal of member access in a fresh session. Use synthetic data for AI and scheduled delivery to an authorized inbox.
4. Disconnect and verify that jobs stop. Remove cached reports and archives separately. Revoke the app in Meta. Verify removal before enabling client accounts.

Use one workspace per client. A Meta login is shared across workspaces owned by that user. The workspace selection limits which reports are imported, not which assets Meta grants to the token. Disconnecting affects all that user's workspaces and leaves prior reports in place.

This review does not certify provider-side permissions, production secrets, backup retention, third-party processing, legal compliance or live Meta behavior.
