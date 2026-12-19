import { createClient } from "npm:@supabase/supabase-js@2.120.1";
import {
  summary,
  renderReport,
  reportWindow,
  nextDelivery,
  health,
} from "./report.mjs";
import {
  signed,
  entitlement,
  billingReady,
  validRecipient,
} from "./billing.mjs";
const env = (k: string) => Deno.env.get(k) || "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Cache-Control": "no-store",
};
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers });
const fail = (error: string, status = 400) => json({ error }, status);
const check = async (q: any) => {
  let { error, data } = await q;
  if (error) throw Error("Database error");
  return data;
};
const prices: Record<string, string> = {
  Pro: env("STRIPE_PRICE_PRO"),
  Agency: env("STRIPE_PRICE_AGENCY"),
};
const mailReady = !!(env("RESEND_API_KEY") && env("REPORT_FROM"));
const subscription = (w: string) =>
  check(
    db.from("subscriptions").select("*").eq("workspace_id", w).maybeSingle(),
  );
const recurring = (s: any) =>
  s?.subscription && !["canceled", "incomplete_expired"].includes(s.state);
const paid = (s: any) =>
  s &&
  ["active", "trialing"].includes(s.state) &&
  ["Pro", "Agency"].includes(s.tier);
async function stripe(
  path: string,
  body?: Record<string, string>,
  key?: string,
) {
  const res = await fetch("https://api.stripe.com/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + env("STRIPE_SECRET_KEY"),
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: body ? new URLSearchParams(body) : undefined,
    signal: AbortSignal.timeout(14000),
  });
  if (!res.ok) throw Error("Stripe unavailable");
  return res.json();
}
async function webhook(req: Request) {
  const raw = await req.text();
  if (
    !(await signed(
      raw,
      req.headers.get("stripe-signature"),
      env("STRIPE_WEBHOOK_SECRET"),
    ))
  )
    return fail("Invalid signature", 401);
  const evt = JSON.parse(raw);
  if (
    ![
      "customer.subscription.created",
      "customer.subscription.updated",
      "customer.subscription.deleted",
    ].includes(evt.type)
  )
    return json({ ignored: true });
  const id = evt.data.object.id;
  if (!/^sub_[A-Za-z0-9]+$/.test(id)) return fail("Invalid subscription");
  const sub = await stripe("subscriptions/" + id);
  const existing = await check(
    db
      .from("subscriptions")
      .select("*")
      .eq("customer", sub.customer)
      .maybeSingle(),
  );
  if (!existing || sub.metadata?.workspace !== existing.workspace_id)
    return json({ ignored: true });
  if (
    existing.subscription !== id &&
    (recurring(existing) ||
      ["canceled", "incomplete_expired"].includes(sub.status))
  )
    return json({ ignored: true });
  const next = entitlement(sub, prices);
  await check(
    db
      .from("subscriptions")
      .update({ ...next, updated_at: new Date().toISOString() })
      .eq("workspace_id", existing.workspace_id)
      .eq("customer", sub.customer),
  );
  return json({ received: true });
}
async function run(row: any) {
  const w = row.workspace_id;
  let result = "Generation failed",
    snapshot = null;
  try {
    const [from, end] = reportWindow(row.cadence, row.next_at);
    const data = await check(
      row.source === "local"
        ? db.rpc("read_report", { w })
        : db.rpc("meta_report", { w, a: row.source }),
    );
    const brand = await check(
      db
        .from("report_brand")
        .select("settings")
        .eq("workspace_id", w)
        .maybeSingle(),
    );
    const relevant = data.filter((r: any) => r.day >= from && r.day <= end);
    if (!relevant.length) result = "No data";
    else if (
      new Set(relevant.map((r: any) => r.currency)).size !== 1 ||
      !relevant[0].currency
    )
      result = "Currency error";
    else {
      snapshot = summary(
        data,
        brand?.settings,
        from,
        end,
        relevant[0].currency,
      );
      result = "Archived";
      if (row.recipient) {
        if (!paid(await subscription(w))) result = "Email paused · plan";
        else if (!mailReady) result = "Email paused · setup";
        else {
          result = "Email failed";
          const current = await check(
            db
              .from("report_schedules")
              .select("id")
              .eq("id", row.id)
              .eq("lease", row.lease)
              .eq("workspace_id", w)
              .eq("recipient", row.recipient)
              .eq("enabled", true)
              .maybeSingle(),
          );
          if (!current) return;
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + env("RESEND_API_KEY"),
              "Content-Type": "application/json",
              "Idempotency-Key": row.id + "-" + Date.parse(row.next_at),
            },
            body: JSON.stringify({
              from: env("REPORT_FROM"),
              to: [row.recipient],
              subject:
                snapshot.brand.title.replace(/[\r\n]/g, " ") + " · " + end,
              html: renderReport(snapshot, true),
            }),
            signal: AbortSignal.timeout(12000),
          });
          if (res.ok) result = "Email accepted";
        }
      }
    }
  } catch {
    console.error("Scheduled report processing error", row.id);
  }
  await check(
    db.rpc("finish_report", {
      job: row.id,
      token: row.lease,
      result,
      report: snapshot,
    }),
  );
  return result;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  try {
    if (req.method === "GET") {
      const pulse = await check(
        db
          .from("service_pulse")
          .select("database_at,worker_at,error_count")
          .eq("id", 1)
          .single(),
      );
      const state = health(pulse);
      return json(
        { ...state, workerErrors: pulse.error_count },
        state.database && state.worker && !pulse.error_count ? 200 : 503,
      );
    }
    if (req.method !== "POST") return fail("POST required", 405);
    if (new URL(req.url).searchParams.has("stripe")) return await webhook(req);
    const {
      action,
      ticket,
      workspace: w,
      source,
      cadence,
      recipient,
      hour,
      id,
      tier,
    } = await req.json();
    if (action === "tick") {
      if (!ticket || !(await check(db.rpc("start_report_tick", { t: ticket }))))
        return fail("Denied", 403);
      const jobs = await check(db.rpc("claim_reports"));
      const results = await Promise.allSettled(jobs.map(run));
      const failures = results.filter(
        (x) => x.status === "rejected" || /failed|error/i.test(x.value || ""),
      ).length;
      await check(
        db.from("service_pulse").update({ error_count: failures }).eq("id", 1),
      );
      return json({ processed: jobs.length, failures });
    }
    const jwt = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return fail("Sign in", 401);
    const {
      data: { user },
      error,
    } = await db.auth.getUser(jwt);
    if (error || !user?.email_confirmed_at || !user.email)
      return fail("Confirm your email", 401);
    const owner = await check(
      db
        .from("workspaces")
        .select("id")
        .eq("id", w)
        .eq("owner_id", user.id)
        .maybeSingle(),
    );
    if (!owner) return fail("Owner required", 403);
    const s = await subscription(w);
    if (action === "status")
      return json({
        billing: billingReady(env),
        email: mailReady,
        state: s?.state || "free",
        recurring: !!recurring(s),
      });
    if (action === "schedule") {
      if (
        !["weekly", "monthly", "daily"].includes(cadence) ||
        !Number.isInteger(hour) ||
        hour < 0 ||
        hour > 23
      )
        return fail("Choose a cadence and UTC hour");
      if (recipient && (!validRecipient(recipient) || !mailReady || !paid(s)))
        return fail("Check recipient, subscription and email settings");
      if (
        source !== "local" &&
        !(await check(
          db
            .from("meta_accounts")
            .select("account")
            .eq("workspace_id", w)
            .eq("account", source)
            .maybeSingle(),
        ))
      )
        return fail("Account unavailable");
      const { error } = await db.from("report_schedules").insert({
        workspace_id: w,
        source,
        cadence,
        next_at: nextDelivery(cadence, hour),
        recipient: recipient || null,
      });
      if (error)
        return fail("Unable to schedule. Check plan limits and recipient.");
      return json({ ok: true });
    }
    if (["pause", "resume", "remove"].includes(action)) {
      let patch: any = { enabled: action === "resume" };
      if (action === "resume") {
        const job = await check(
          db
            .from("report_schedules")
            .select("cadence,next_at,recipient,enabled")
            .eq("workspace_id", w)
            .eq("id", id)
            .maybeSingle(),
        );
        if (!job || job.enabled) return fail("Schedule is not paused");
        if (job.recipient && (!paid(s) || !mailReady))
          return fail("Email configuration and a paid plan are required");
        patch.next_at = nextDelivery(
          job.cadence,
          new Date(job.next_at).getUTCHours(),
        );
      }
      let q =
        action === "remove"
          ? db.from("report_schedules").delete()
          : db.from("report_schedules").update(patch);
      const changed = await check(
        q
          .eq("id", id)
          .eq("workspace_id", w)
          .or(
            "locked_until.is.null,locked_until.lt." + new Date().toISOString(),
          )
          .select("id"),
      );
      return changed.length
        ? json({ ok: true })
        : fail("Schedule unavailable or currently running");
    }
    if (!billingReady(env)) return fail("Stripe configuration required", 503);
    const origin = env("APP_URL").replace(/\/$/, "");
    if (action === "portal" && s?.customer) {
      const session = await stripe("billing_portal/sessions", {
        customer: s.customer,
        return_url: origin,
      });
      return json({ url: session.url });
    }
    if (
      action === "checkout" &&
      ["Pro", "Agency"].includes(tier) &&
      !recurring(s)
    ) {
      let customer = s?.customer;
      if (!customer) {
        const c = await stripe(
          "customers",
          { email: user.email, "metadata[workspace]": w },
          "mcs-customer-" + w,
        );
        customer = c.id;
        await check(
          db
            .from("subscriptions")
            .upsert({ workspace_id: w, customer }, { ignoreDuplicates: true }),
        );
      }
      if (!(await check(db.rpc("checkout_guard", { w }))))
        return fail(
          "Checkout already in progress. Wait 45 seconds before retrying.",
          409,
        );
      const query = new URLSearchParams({ customer, limit: "10" });
      const subscriptions = await stripe(
        "subscriptions?" + query + "&status=all",
      );
      if (
        subscriptions.data.some(
          (item: any) =>
            !["canceled", "incomplete_expired"].includes(item.status),
        )
      )
        return fail(
          "An existing subscription is pending or active. Use the billing portal.",
          409,
        );
      const open = await stripe("checkout/sessions?" + query + "&status=open");
      for (const previous of open.data) {
        if (previous.metadata?.workspace !== w) continue;
        if (previous.metadata?.tier === tier)
          return json({ url: previous.url });
        await stripe("checkout/sessions/" + previous.id + "/expire", {});
      }
      const session = await stripe(
        "checkout/sessions",
        {
          mode: "subscription",
          customer,
          "metadata[workspace]": w,
          "metadata[tier]": tier,
          "line_items[0][price]": prices[tier],
          "line_items[0][quantity]": "1",
          "subscription_data[metadata][workspace]": w,
          success_url: origin + "/?billing=success",
          cancel_url: origin + "/?billing=cancel",
        },
        "mcs-checkout-" + w + "-" + tier + "-" + crypto.randomUUID(),
      );
      return json({ url: session.url });
    }
    return fail("Invalid operation");
  } catch {
    console.error("Operations request failed");
    return fail("Service unavailable. Check configuration and retry.", 503);
  }
});
