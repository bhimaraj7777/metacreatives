import { createClient } from "npm:@supabase/supabase-js@2.120.1";
import { fields, normalize, pages, verifyReadAccess, windowFor } from "./graph.mjs";
const env = (k: string) => Deno.env.get(k) || "";
const base = env("SUPABASE_URL"),
  callback = base + "/functions/v1/meta-ads";
const db = createClient(base, env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { autoRefreshToken: false, persistSession: false },
});
const app = env("META_APP_ID"),
  secret = env("META_APP_SECRET"),
  config = env("META_CONFIG_ID"),
  version = env("META_GRAPH_VERSION") || "v27.0";
const ready = !!(app && secret && /^v\d+\.0$/.test(version)),
  root = "https://graph.facebook.com/" + version + "/";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers });
const failure = (message: string, status = 400) =>
  json({ error: message }, status);
async function check(q: any) {
  const { data, error } = await q;
  if (error) throw Error("Database error");
  return data;
}
const table = (name: string) => db.from("meta_" + name);
const bytes = (v: string) => Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
const pack = (v: Uint8Array) => btoa(String.fromCharCode(...v));
const enc = new TextEncoder();
async function key() {
  const raw = await check(db.rpc("mcs_key"));
  if (!/^[a-f0-9]{64}$/.test(raw)) throw Error();
  return crypto.subtle.importKey(
    "raw",
    Uint8Array.from(raw.match(/../g), (x: string) => parseInt(x, 16)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}
async function seal(token: string, user: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return (
    pack(iv) +
    "." +
    pack(
      new Uint8Array(
        await crypto.subtle.encrypt(
          { name: "AES-GCM", iv, additionalData: enc.encode(user) },
          await key(),
          enc.encode(token),
        ),
      ),
    )
  );
}
async function access(user: string) {
  const c = await check(
    table("connections").select("*").eq("user_id", user).maybeSingle(),
  );
  if (!c || (c.expires && Date.parse(c.expires) <= Date.now()))
    throw Error("Reconnect Meta");
  const [iv, body] = c.cipher.split(".").map(bytes);
  const token = new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: enc.encode(user) },
      await key(),
      body,
    ),
  );
  await verifyReadAccess(root, token, secret);
  return { token, rev: c.revision };
}
async function exchange(params: Record<string, string>) {
  const res = await fetch(root + "oauth/access_token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: app,
      client_secret: secret,
      ...params,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw Error("OAuth exchange failed");
  return data;
}
async function oauth(req: Request) {
  if (!ready) return failure("Meta app credentials are not configured", 503);
  const q = new URL(req.url).searchParams,
    now = new Date().toISOString();
  if (q.has("start")) {
    const browser = crypto.randomUUID(),
      nonce = q.get("start");
    const session = await check(
      table("sessions")
        .update({ browser })
        .eq("nonce", nonce)
        .is("browser", null)
        .gt("expires", now)
        .select("nonce")
        .maybeSingle(),
    );
    if (!session) return failure("Expired request");
    const location =
      "https://www.facebook.com/" +
      version +
      "/dialog/oauth?" +
      new URLSearchParams({
        client_id: app,
        redirect_uri: callback,
        state: session.nonce,
        response_type: "code",
        ...(config ? { config_id: config } : { scope: "ads_read" }),
      });
    return new Response(null, {
      status: 302,
      headers: {
        Location: location,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "Set-Cookie":
          "__Host-mcs=" +
          browser +
          "; HttpOnly; Secure; SameSite=Lax; Max-Age=600; Path=/",
      },
    });
  }
  const browser = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)__Host-mcs=([a-f0-9-]+)/)?.[1];
  if (!browser || !q.get("state")) return failure("Restart from the workspace");
  const session = await check(
    table("sessions")
      .delete()
      .eq("nonce", q.get("state"))
      .eq("browser", browser)
      .gt("expires", now)
      .select("user_id")
      .maybeSingle(),
  );
  if (!session || !q.get("code"))
    return failure("Authorization cancelled or expired");
  let token = await exchange({ code: q.get("code")!, redirect_uri: callback });
  if (!token.expires_in || token.expires_in < 86400)
    token = await exchange({
      grant_type: "fb_exchange_token",
      fb_exchange_token: token.access_token,
    });
  await verifyReadAccess(root, token.access_token, secret);
  const user_id = session.user_id;
  const grant = crypto.randomUUID();
  await check(
    table("sessions").insert({
      user_id,
      nonce: grant,
      browser: crypto.randomUUID(),
      pending_cipher: await seal(token.access_token, user_id),
      token_expiry: token.expires_in
        ? new Date(Date.now() + 1000 * token.expires_in).toISOString()
        : null,
    }),
  );
  return new Response(
    "Paste this one-time confirmation code into your own Creative Score workspace within 10 minutes. Never share it.\n\n" +
      grant,
    {
      headers: {
        "Content-Type": "text/plain",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
        "Cache-Control": "no-store",
        "Set-Cookie":
          "__Host-mcs=; HttpOnly; Secure; SameSite=Lax; Max-Age=0; Path=/",
      },
    },
  );
}
async function sync(row: any, manual: boolean) {
  const args = { w: row.workspace_id, a: row.account, u: row.user_id };
  const job = await check(db.rpc("claim_meta", { ...args, manual }));
  if (!job) return "Already syncing";
  const finish = (params: any) =>
    check(db.rpc("finish_meta", { ...args, job, ...params }));
  try {
    const { token, rev } = await access(args.u);
    const range = windowFor(new Date(), row.zone, row.last_sync);
    const raw = await pages(
      root,
      args.a + "/insights",
      {
        fields,
        level: "ad",
        time_increment: "1",
        time_range: JSON.stringify(range),
      },
      token,
      secret,
    );
    const items = raw.map((r: any) => normalize(r, row.currency));
    if (
      !(await finish({
        rev,
        start_day: range.since,
        end_day: range.until,
        items,
        err: null,
      }))
    )
      return "Superseded";
    return "Synced " + items.length + " daily rows";
  } catch (e) {
    const err = [
      "Reconnect Meta",
      "Report too large",
      "Pagination incomplete",
      "Network error",
    ].includes(e.message)
      ? e.message
      : "Sync failed. Check permissions and account access.";
    await finish({ rev: null, start_day: null, end_day: null, items: [], err });
    return err;
  }
}
Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response(null, { headers });
    if (req.method === "GET") return await oauth(req);
    if (req.method !== "POST") return failure("Method not allowed", 405);
    const { action, ticket, workspace, account, hours, grant } =
      await req.json();
    if (action === "tick") {
      if (!ticket || !(await check(db.rpc("consume_tick", { t: ticket }))))
        return failure("Denied", 403);
      const now = new Date().toISOString();
      const due = await check(
        table("accounts")
          .select("*")
          .gt("hours", 0)
          .lte("next_run", now)
          .or("locked_until.is.null,locked_until.lt." + now)
          .order("next_run")
          .limit(3),
      );
      await Promise.allSettled(due.map((row: any) => sync(row, false)));
      return json({ processed: due.length });
    }
    const jwt = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return failure("Sign in", 401);
    const {
      data: { user },
      error,
    } = await db.auth.getUser(jwt);
    if (error || !user) return failure("Sign in", 401);
    if (!user.email_confirmed_at || !user.email)
      return failure("Confirm your email first", 403);
    const u = user.id;
    const owner = await check(
      db
        .from("workspaces")
        .select("id")
        .eq("id", workspace)
        .eq("owner_id", u)
        .maybeSingle(),
    );
    if (!owner) return failure("Owner access required", 403);
    const mine = () =>
      table("accounts")
        .select("*")
        .eq("workspace_id", workspace)
        .eq("user_id", u);
    if (action === "status") {
      const c = await check(
        table("connections").select("expires").eq("user_id", u).maybeSingle(),
      );
      return json({
        ready,
        connected: !!c,
        expires: c?.expires,
        accounts: await check(mine()),
      });
    }
    if (action === "disconnect") {
      await check(table("sessions").delete().eq("user_id", u));
      await check(table("connections").delete().eq("user_id", u));
      await check(
        table("accounts")
          .update({ hours: 0, next_run: null, lease: null, locked_until: null })
          .eq("user_id", u),
      );
      return json("Disconnected. Reports retained.");
    }
    if (!ready) return failure("Set Meta app credentials in Supabase", 503);
    if (action === "confirm") {
      const pending = await check(
        table("sessions")
          .delete()
          .eq("nonce", grant)
          .eq("user_id", u)
          .gt("expires", new Date().toISOString())
          .not("pending_cipher", "is", null)
          .select("pending_cipher,token_expiry")
          .maybeSingle(),
      );
      if (!pending) return failure("Invalid or expired confirmation code");
      await check(
        table("connections").upsert({
          user_id: u,
          cipher: pending.pending_cipher,
          expires: pending.token_expiry,
          revision: crypto.randomUUID(),
        }),
      );
      await check(
        table("accounts")
          .update({ next_run: new Date().toISOString() })
          .eq("user_id", u)
          .gt("hours", 0),
      );
      return json("Connected. Refresh accounts to select an ad account.");
    }
    if (action === "connect") {
      const s = await check(
        table("sessions").insert({ user_id: u }).select("nonce").single(),
      );
      return json(callback + "?start=" + s.nonce);
    }
    if (action === "accounts" || action === "select") {
      const { token } = await access(u);
      const available = await pages(
        root,
        "me/adaccounts",
        { fields: "id,name,currency,timezone_name,account_status" },
        token,
        secret,
      );
      if (action === "accounts") return json(available);
      const selected = available.find((r: any) => r.id === account);
      if (
        !selected ||
        !/^act_\d+$/.test(account) ||
        !selected.timezone_name ||
        !selected.currency
      )
        return failure("Account unavailable");
      await check(
        table("accounts").upsert(
          {
            workspace_id: workspace,
            user_id: u,
            account,
            name: selected.name || account,
            currency: selected.currency,
            zone: selected.timezone_name,
            hours: 0,
            next_run: null,
          },
          { ignoreDuplicates: true },
        ),
      );
    }
    const row = await check(mine().eq("account", account).maybeSingle());
    if (!row) return failure("Select an authorized account");
    const match = { workspace_id: workspace, user_id: u, account };
    if (action === "select" || action === "sync")
      return json(await sync(row, true));
    if (action === "schedule" && [0, 1, 6, 24].includes(hours)) {
      if (hours) await access(u);
      await check(
        table("accounts")
          .update({ hours, next_run: hours ? new Date().toISOString() : null })
          .match(match),
      );
      return json(hours ? "Automatic sync enabled" : "Automatic sync paused");
    }
    if (action === "remove") {
      await check(table("accounts").delete().match(match));
      return json("Account and workspace report removed");
    }
    return failure("Unknown action");
  } catch (e) {
    return failure(
      e.message === "Reconnect Meta"
        ? "Reconnect Meta"
        : "Request failed. Check Meta configuration and permissions.",
      400,
    );
  }
});
