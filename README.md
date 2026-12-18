# META CREATIVE SCORE

[Production deployment and checks](DEPLOYMENT.md)
Know what works. Scale what wins.

[Phase 4 plans, reporting, billing and monitoring](COMMERCIAL_SETUP.md)

## Local setup
Use Node 26 and npm. From this folder run `npm ci`, then `npm run dev` and open http://127.0.0.1:3000. No credentials required. For an optimized build run `npm run build`, then `npm start -- -H 127.0.0.1 -p 3040`. Stop that server before rebuilding. Run `npm test` for the calculation suite. For a separate local-mode build without Supabase variables, with Chrome installed, a sibling work directory and the optimized server on port 3033, run `node smoke.mjs`.

## Analyze a report
Choose Data Import and download Sample CSV. Export daily rows for a single account, currency, objective, attribution setting and timezone. Exclude totals and breakdown rows. Use ISO dates, text IDs and dot decimal numbers. Map only equivalent metrics. The last duplicate ad day wins on confirmation. Import replaces the active report. Check targets in Settings. Demo dates use UTC. Missing values show as dashes. Reports export aggregate rows, not a daily backup. Use Print / PDF and choose Save as PDF.

This is a local-first prototype. Use trusted reports only. Browser storage is unencrypted and quota-limited. Large reports or media can exceed quota. Anyone using the same browser profile can see local data even after cloud logout. Clear the local workspace on shared machines. Don't use confidential client data until access controls and retention are validated.

## Optional staging configuration
See [Supabase setup](SUPABASE_SETUP.md) for all migrations, confirmed email authentication, role management and hosted verification. Signed-in reports are database-backed. The local storage warning above applies to standalone mode.

See [AI setup](AI_SETUP.md) for the local brief builder and optional OpenAI analysis, and [Meta setup](META_API_SETUP.md) for ad synchronization. Both integrations use Supabase Edge Functions.

## Deployment
Use a private staging project on Vercel, select this folder as root and Next.js as framework, configure environment variables and HTTPS redirects and deploy. Keep secrets out of client-prefixed variables. Validate permissions using separate owners and members, run real OAuth and data reconciliation tests, add rate limits, monitoring and retention controls before any public launch. The frontend runs locally and the Edge Functions are deployed on Supabase.
