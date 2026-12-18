import { createClient } from "npm:@supabase/supabase-js@2.120.1";
import { buildRequest, extract } from "./model.mjs";
const env = (k: string) => Deno.env.get(k) || "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { autoRefreshToken: false, persistSession: false },
});
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Cache-Control": "no-store",
};
const reply = (v: unknown, status = 200) =>
  Response.json(v, { headers, status });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  try {
    const jwt = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return reply({ error: "Sign in first" }, 401);
    const {
      data: { user },
      error,
    } = await db.auth.getUser(jwt);
    if (error || !user?.email_confirmed_at || !user.email)
      return reply({ error: "Confirm your sign-in email first." }, 401);
    if (Number(req.headers.get("content-length")) > 3000000)
      return reply({ error: "Media too large" }, 413);
    const { workspace, action, input, images, consent } = await req.json();
    const { data: own } = await db
      .from("workspaces")
      .select("id")
      .eq("id", workspace)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (!own)
      return reply(
        { error: "Only workspace owners can generate AI plans." },
        403,
      );
    const key = env("OPENAI_API_KEY"),
      allowed = env("AI_ALLOWED_EMAIL").trim().toLowerCase();
    const ready = !!key && allowed === user.email.toLowerCase();
    if (action === "status") return reply({ ready });
    if (!ready)
      return reply(
        {
          error:
            "Configure OPENAI_API_KEY and AI_ALLOWED_EMAIL in Supabase Edge Function Secrets.",
        },
        403,
      );
    if (action !== "generate" || consent !== true)
      return reply({ error: "Confirm data sharing." }, 400);
    let payload;
    try {
      payload = buildRequest(
        input,
        images,
        env("OPENAI_MODEL") || "gpt-4.1-mini",
      );
    } catch {
      return reply({ error: "Shorten the brief or reduce media size." }, 400);
    }
    const slot = await db.rpc("reserve_analysis", { w: workspace, u: user.id });
    if (slot.error) return reply({ error: "Usage check unavailable." }, 503);
    if (!slot.data)
      return reply(
        {
          error:
            "Wait 10 seconds between requests. Limit of 20 attempts per UTC day.",
        },
        429,
      );
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(75000),
    });
    if (!res.ok)
      return reply(
        {
          error:
            res.status === 429
              ? "Check OpenAI billing, quota or rate limits."
              : res.status === 401
                ? "Check the OpenAI API key."
                : "OpenAI could not process this request. Check model access and inputs.",
        },
        502,
      );
    return reply({ plan: extract(await res.json()), model: payload.model });
  } catch {
    return reply(
      {
        error:
          "Analysis unavailable. Your local recommendations remain available.",
      },
      502,
    );
  }
});
