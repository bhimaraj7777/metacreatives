# Creative analysis and strategy

## Try without an API key
Open http://127.0.0.1:3040 and choose Explore demo, then AI Insights. Select an ad and inspect the actual results, the previous window and the targets from Settings. Enter a product, audience, CTA, aspect ratio and offer. Build local brief produces an English template that can be downloaded as text. The same tools work with CSV and Excel reports.

Creative Strategy shows spend by recommendation, linked ad evidence and performance by tag or format. Two groups must have the same objective, no shared ad IDs, at least three scored ads with medium or high confidence per group and at least five results each. Differences are exploratory. This screen does not establish statistical significance or causal effects.

## Activate OpenAI
1. Create an API project key in [OpenAI Platform](https://platform.openai.com/api-keys) with Responses API access and available API billing. Keep the key private.
2. In [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/hskonedcdmvmjwiyqjrt/functions/secrets) enter OPENAI_API_KEY and AI_ALLOWED_EMAIL. The latter must match the confirmed email of the workspace owner authorized to incur charges. Optional OPENAI_MODEL defaults to gpt-4.1-mini. A replacement must support image input and strict structured outputs.
3. Sign in to the app with that email, create or open a workspace you own, and choose AI Insights. Reload the screen after configuring secrets. Demo sessions cannot incur charges. Start with a non-confidential sample and inspect your results before relying on them.
4. Add copy or a transcript, then optionally select an authorized image or video. Review the previews and check the data-sharing box before clicking Generate AI analysis. Review the output, apply suggested tags if useful and download the brief before leaving the workspace.

## Data handling
The app sends selected aggregate metrics, previous-period metrics, targets, format, objective, creative copy, headline, CTA, tags, typed inputs and explicitly selected previews. The app does not automatically send the report file, internal notes or other ads. Remove sensitive content from all inputs. Images are resized locally. Videos contribute three JPEG frames around 4%, 45% and 88% of their duration. Audio and full video are excluded. Transcripts are manual. No automatic reading of Meta media is included.

The Supabase function validates the Supabase user and workspace owner, checks the allowed email, and caps calls at 20 attempts per owner per UTC day with 10 seconds between requests. Provider failures count toward this limit. The Responses request sets store to false. This does not guarantee zero retention. The app keeps plans in memory and stores only usage counters in the AI database table. Export plans before reloading or switching workspaces.

## Verification and deployment
The connected project has phase3.sql and the creative-analysis Edge Function deployed. For another project, deploy the earlier workspace migrations first, run phase3.sql once and deploy ai/index.ts with ai/model.mjs as creative-analysis. The function verifies the bearer token internally. No OpenAI key should be placed in the local app or browser. The previous Next API endpoint returns 410.

Run npm test. With the configured app on port 3040 and Chrome installed, run node studio-smoke.mjs from the project folder with a writable sibling work folder. This uses mocked responses and incurs no OpenAI charges. phase3-check.sql exercises the hosted owner and quota checks inside a rolled-back transaction. Live model behavior and billing require a real key and authorized generation.
