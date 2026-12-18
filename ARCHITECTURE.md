# Architecture
Next App Router renders the dashboard shell. app/page.jsx selects local account and time slices. app/io.jsx parses CSV and the first Excel sheet client-side. engine.mjs handles aggregation, benchmarks and daily keys. Local state uses the mcs storage key. Separate batch prefixes isolate demo annotations from imported notes.

app/cloud.jsx handles optional Supabase sessions and explicit backups. ai/index.ts handles optional creative analysis. The old Next endpoint is retired. The hosted meta-ads function verifies users, binds OAuth to a one-time state, requires manual confirmation and encrypts tokens with AES-GCM. Service role access bypasses RLS, so keep this route server-only. The initial migration covers workspaces, membership, daily JSON metrics and encrypted connections. Team membership provisioning and normalized campaign, asset, score and reporting tables are pending.

Phase 2 adds app/workspace.jsx and phase2.sql. The session gate separates local and authenticated views. Owner-managed invitations require verified email. Report reads and transactional replacement use security-invoker RPCs and RLS. See SUPABASE_SETUP.md.

Phase 3 uses strategy.mjs for target comparisons and local briefs. ai/model.mjs defines the structured response schema. Usage is limited atomically via phase3.sql. See AI_SETUP.md.

Phase 4 uses app/business.jsx, operations/ and the phase4 SQL migrations. See COMMERCIAL_SETUP.md for access boundaries and deployment.
