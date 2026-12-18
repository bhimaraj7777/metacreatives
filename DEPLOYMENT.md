# Production release

Vercel builds the Next.js application automatically when changes reach `main` in [bhimaraj7777/metacreatives](https://github.com/bhimaraj7777/metacreatives). Check the commit hash and Production status in [Deployments](https://vercel.com/meta-creative-score/meta-creative-score/deployments), then check the live health endpoint. Supabase migrations and Edge Functions are deployed separately.

[Live application](https://meta-creative-score.vercel.app) · [Health](https://meta-creative-score.vercel.app/api/health) · [Vercel deployment](https://vercel.com/meta-creative-score/meta-creative-score/AynUrGTbm1FKAwjcBNfoPtqKz7eQ)

Production passed the same health, nonce, framing and environment file checks as the local build. The live demo smoke test passed including Excel export and mobile layout. Email flows still need verification. The application requests the origin https://meta-creative-score.vercel.app for Auth redirects.

Deploy the Next.js app using the npm lockfile and npm run build. The frontend requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in Vercel Production. Copy the two public values from the configured .env.local on the development computer. Never upload that file. Keep provider credentials and privileged keys in Supabase function secrets.

After deployment, set the [Supabase Site URL and redirect allowlist](https://supabase.com/dashboard/project/hskonedcdmvmjwiyqjrt/auth/url-configuration) to the canonical HTTPS origin and allow the app's exact callback paths. Verify email confirmation and password recovery with a controlled mailbox. Configure any Meta callback separately per the integration guide.

## Release checks

The local production build returned 200 for the home page and /api/health. The hosted database and worker reported healthy with zero worker errors. Two home requests returned different CSP nonces. Framing was denied and /.env.local returned 404. The npm audit reported zero known vulnerabilities after dependency updates. Browser tests covered demo imports and exports, mobile layout, and simulated owner and AI workflows. These checks do not establish that provider billing, OAuth or report delivery works in production.

Supabase flagged disabled leaked-password protection. Enable it in Auth settings if available. Review tables with row security and no policies before granting any client access. Keep backend-only tables restricted.

## Live verification

Set TEST_URL to the deployment origin without a trailing slash and run node smoke.mjs with Chrome installed. Verify /api/health reports database and worker true and workerErrors zero. Check sign-in and sign-out with test users in separate workspaces. Confirm access isolation before inviting customers. Monitor /api/health and Vercel runtime logs. If checks fail, roll back to the last verified deployment and investigate before retrying.
