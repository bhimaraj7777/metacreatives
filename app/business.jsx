import { useState, useEffect, useRef } from "react";
import {
  CalendarClock,
  Download,
  Printer,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { db } from "./cloud";
import { save } from "./io";
import {
  cleanBrand,
  defaults,
  free,
  previewPlans,
  limits,
  summary,
  renderReport,
  reportWindow,
  health,
  nextDelivery,
} from "../operations/report.mjs";
const when = (x) => (x ? new Date(x).toLocaleString() : "—");
async function read(q) {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}
async function operations(w, action, params = {}) {
  const { data, error } = await db.functions.invoke("operations", {
    body: { workspace: w, action, ...params },
  });
  if (error) {
    let extra = await error.context?.json?.().catch(() => null);
    throw Error(
      extra?.error || "Operations unavailable. Check your connection.",
    );
  }
  return data;
}
export function ReportView({ value }) {
  const preview = useRef(null);
  if (!value) return <p>No data in this reporting period.</p>;
  const html = renderReport(value);
  function download() {
    const a = document.createElement("a");
    a.download = "report-" + value.end + ".html";
    a.href = URL.createObjectURL(
      new Blob([html], { type: "text/html;charset=utf-8" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <section className="reportView">
      <div className="row">
        <h2 className="grow">Report preview</h2>
        <button onClick={() => preview.current.contentWindow.print()}>
          <Printer size={16} />
          Print / PDF
        </button>
        <button onClick={download}>
          <Download size={16} />
          HTML
        </button>
      </div>
      <iframe
        title="Branded report"
        ref={preview}
        sandbox="allow-same-origin allow-modals"
        srcDoc={html}
      />
    </section>
  );
}
export function Reports({
  workspace,
  brand,
  setBrand,
  rows,
  from,
  end,
  currency,
  t,
  demo,
  exportRows,
}) {
  const [msg, M] = useState("");
  const canEdit = !workspace?.id || ["Owner", "Admin"].includes(workspace.role);
  const change = (k, x) => {
    setBrand((prev) => ({ ...prev, [k]: x }));
    M("");
  };
  async function image(k, f) {
    if (!f) return;
    if (!["image/png", "image/jpeg"].includes(f.type) || f.size > 3000000)
      return M("Select a PNG or JPEG under 3 MB.");
    try {
      const bitmap = await createImageBitmap(f),
        canvas = document.createElement("canvas"),
        scale = Math.min(1, 300 / bitmap.width, 110 / bitmap.height);
      canvas.width = bitmap.width * scale;
      canvas.height = bitmap.height * scale;
      canvas
        .getContext("2d")
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const data = canvas.toDataURL("image/png");
      if (data.length > 129999) throw Error();
      change(k, data);
    } catch {
      M("Try a smaller logo.");
    }
  }
  async function persist() {
    try {
      await read(
        db.rpc("save_report_brand", { w: workspace.id, b: cleanBrand(brand) }),
      );
      M("Workspace branding saved for future reports.");
    } catch (e) {
      M(e.message);
    }
  }
  return (
    <div className="business">
      <section>
        <div className="row">
          <h2 className="grow">Report branding</h2>
          <button onClick={() => save(exportRows(), true)}>Excel</button>
          <button onClick={() => save(exportRows())}>CSV</button>
        </div>
        <p>
          Branding applies to HTML and PDF. CSV and Excel contain the underlying
          metrics.
        </p>
        {canEdit ? (
          <>
            <div className="brandfields">
              {Object.entries({
                title: "Report title",
                agency: "Agency name",
                client: "Client name",
                color: "Accent color",
              }).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input
                    type={k === "color" ? "color" : "text"}
                    maxLength={110}
                    value={brand[k]}
                    onChange={(e) => change(k, e.target.value)}
                  />
                </label>
              ))}
              {["logo", "clientLogo"].map((k) => (
                <label key={k}>
                  {k === "logo" ? "Agency" : "Client"} logo
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => image(k, e.target.files[0])}
                  />
                  {brand[k] && (
                    <button onClick={() => change(k, "")}>Remove logo</button>
                  )}
                </label>
              ))}
            </div>
            <label>
              Report notes
              <textarea
                rows={3}
                value={brand.notes}
                maxLength={1600}
                onChange={(e) => change("notes", e.target.value)}
              />
            </label>
            {workspace?.id ? (
              <button className="primary" onClick={persist}>
                Save workspace branding
              </button>
            ) : (
              <p>Preview only. Sign in to save shared branding.</p>
            )}
            <button onClick={() => setBrand({ ...defaults })}>
              Reset preview
            </button>
          </>
        ) : (
          <p>Owners and admins can change branding.</p>
        )}
        <p role="status">{msg}</p>
      </section>
      <ReportView value={summary(rows, brand, from, end, currency, t, demo)} />
    </div>
  );
}
const roleText = {
  Owner: "Billing, team membership, all report controls, Meta accounts and AI",
  Admin: "Import data and manage workspace branding",
  "Performance Marketer": "Import data and analyse performance",
  Analyst: "Read performance and export reports",
  "Client Viewer": "Read shared data and reports",
};
export function Business({ workspace: w, page, real }) {
  const id = w?.id,
    owner = w?.role === "Owner",
    source = w?.source?.account || "local";
  const [state, S] = useState(null),
    [busy, B] = useState(false),
    [msg, M] = useState(""),
    [cadence, C] = useState("weekly"),
    [hour, H] = useState(6),
    [email, E] = useState(""),
    [archive, A] = useState(null);
  async function load() {
    if (!id) {
      S({
        plans: previewPlans,
        usage: { plan: free },
        runs: [],
        accounts: [],
        jobs: [],
        settings: {},
      });
      return;
    }
    const [usage, plans, runs, jobs, pulse, accounts, settings] =
      await Promise.all([
        read(db.rpc("plan_usage", { w: id })),
        read(db.from("plan_catalog").select("*").order("seats")),
        read(
          db
            .from("report_runs")
            .select("id,status,source,created_at,scheduled_at")
            .eq("workspace_id", id)
            .order("created_at", { ascending: false })
            .limit(30),
        ),
        owner
          ? read(
              db
                .from("report_schedules")
                .select("*")
                .eq("workspace_id", id)
                .order("next_at"),
            )
          : [],
        read(db.from("service_pulse").select("*").eq("id", 1).single()),
        read(
          db
            .from("meta_accounts")
            .select("account,name,last_sync,problem,hours,next_run")
            .eq("workspace_id", id),
        ),
        owner
          ? operations(id, "status").catch(() => ({ unavailable: true }))
          : {},
      ]);
    S({ usage, plans, runs, jobs, pulse, accounts, settings });
  }
  async function run(fn) {
    B(true);
    M("");
    try {
      await fn();
      await load();
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    run(async () => {});
    if (id && page === 15) {
      const timer = setInterval(() => load().catch((e) => M(e.message)), 60000);
      return () => clearInterval(timer);
    }
  }, [page, id]);
  if (!state)
    return (
      <section>
        {msg || "Checking workspace…"}
        {msg && <button onClick={() => run(async () => {})}>Retry</button>}
      </section>
    );
  const { usage, plans, runs, jobs, pulse, accounts, settings } = state;
  const plan = usage.plan;
  const first = nextDelivery(cadence, hour),
    period = reportWindow(cadence, first);
  const command = (action, params = {}) =>
    run(async () => {
      const result = await operations(id, action, params);
      if (result.url) {
        const dest = new URL(result.url);
        if (
          dest.protocol !== "https:" ||
          !["checkout.stripe.com", "billing.stripe.com"].includes(dest.hostname)
        )
          throw Error("Unrecognized payment destination");
        location.assign(result.url);
      } else {
        E("");
        M("Saved.");
      }
    });
  const archiveView = (r) =>
    run(async () => {
      let rec = await read(
        db
          .from("report_runs")
          .select("snapshot")
          .eq("id", r.id)
          .eq("workspace_id", id)
          .single(),
      );
      A(rec.snapshot);
      if (!rec.snapshot) M("This run had no report data.");
    });
  const flags = health(pulse);
  return (
    <div className="business">
      <section>
        <div className="row">
          <b className="grow">
            {id ? w.name + " · " + w.role : "Demo preview"}
          </b>
          <button onClick={() => run(async () => {})} disabled={busy}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
        {!id && (
          <p>
            Sign in and open a workspace to use shared schedules, live usage and
            monitoring.
          </p>
        )}
        {settings.unavailable && (
          <p>Billing and delivery service unavailable.</p>
        )}
        <div role="status">{busy ? "Refreshing…" : msg}</div>
      </section>
      {page === 13 && (
        <>
          <section>
            <h2>Schedule a report</h2>
            <p>
              Use the previous complete day, Monday–Sunday week or calendar
              month. Schedules follow UTC. Reports use saved workspace branding
              and default targets.
            </p>
            {!owner && id ? (
              <p>
                Only the owner can manage delivery. Recent reports are available
                below.
              </p>
            ) : (
              <>
                <p>
                  <b>Source · {w?.source?.name || "Workspace import"}</b>{" "}
                  {!real &&
                    " · Select a real report first. Demo data is excluded."}
                </p>
                <div className="brandfields">
                  <label>
                    Frequency
                    <select value={cadence} onChange={(e) => C(e.target.value)}>
                      {["daily", "weekly", "monthly"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Hour in UTC
                    <select value={hour} onChange={(e) => H(+e.target.value)}>
                      {Array.from({ length: 24 }, (_, n) => (
                        <option value={n} key={n}>
                          {String(n).padStart(2, "0")}:00
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Optional email recipient
                    <input
                      value={email}
                      type="email"
                      disabled={!plan.email || !settings.email}
                      onChange={(e) => E(e.target.value)}
                      placeholder="Archive only"
                    />
                  </label>
                </div>
                <p>
                  First run · {when(first)} local time
                  <br />
                  Data window · {period.join(" – ")}
                </p>
                <p>
                  {!settings.email
                    ? "Email delivery requires Resend configuration."
                    : !plan.email
                      ? "Email delivery requires Pro or Agency."
                      : "Email includes a text-branded summary without embedded logos."}{" "}
                  Archives stay in the workspace for 90 days.
                </p>
                <button
                  className="primary"
                  disabled={
                    !owner || !real || busy || jobs.length >= plan.schedules
                  }
                  onClick={() => {
                    if (
                      email &&
                      !confirm(
                        "Send this workspace’s " +
                          cadence +
                          " performance report to " +
                          email +
                          " on a recurring basis?",
                      )
                    )
                      return;
                    command("schedule", {
                      cadence,
                      hour,
                      source,
                      recipient: email.trim(),
                    });
                  }}
                >
                  <CalendarClock size={16} />
                  Create schedule
                </button>
              </>
            )}
          </section>
          {owner && (
            <section>
              <h2>
                Schedules · {jobs.length} / {plan.schedules}
              </h2>
              {!jobs.length && <p>No schedules yet.</p>}
              {jobs.map((j) => (
                <div className="job" key={j.id}>
                  <b>
                    {j.cadence} · {j.source} · {j.recipient || "Archive only"}
                  </b>
                  <p>
                    {j.enabled ? "Next run " + when(j.next_at) : "Paused"} ·{" "}
                    {j.last_status || "No runs yet"}
                  </p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      command(j.enabled ? "pause" : "resume", { id: j.id })
                    }
                  >
                    {j.enabled ? "Pause" : "Resume"}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      confirm(
                        "Remove this schedule? Archived reports will remain.",
                      ) && command("remove", { id: j.id })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
            </section>
          )}
          <section>
            <h2>Recent reports</h2>
            {!runs.length && <p>Completed runs will appear here.</p>}
            {runs.map((r) => (
              <div key={r.id} className="row job">
                <b className="grow">
                  {when(r.created_at)} · {r.source}
                </b>
                {r.status}
                <button onClick={() => archiveView(r)}>Preview</button>
              </div>
            ))}
          </section>
          {archive && <ReportView value={archive} />}
        </>
      )}
      {page === 14 && (
        <>
          <section>
            <div className="row">
              <h2 className="grow">{plan.code} · workspace usage</h2>
              {settings.recurring && settings.billing && (
                <button onClick={() => command("portal")}>
                  Manage subscription
                </button>
              )}
            </div>
            <p>
              Seats include the owner and pending invitations. Each workspace is
              billed separately.
            </p>
            <div className="usage">
              {Object.entries(limits).map(([key, label]) => (
                <div key={key}>
                  <b>{label}</b>
                  <h3>
                    {usage[key] ?? "—"} / {plan[key].toLocaleString()}
                  </h3>
                  <progress max={plan[key]} value={usage[key] || 0} />
                </div>
              ))}
            </div>
            {owner && (
              <p>
                AI requests · {usage.ai} / 20 per owner today, resets at
                midnight UTC.
              </p>
            )}
          </section>
          <div className="tiers">
            {plans.map((p) => (
              <section
                key={p.code}
                className={p.code === plan.code ? "currentPlan" : ""}
              >
                <h2>{p.code}</h2>
                {Object.entries(limits).map(([k, v]) => (
                  <p key={k}>
                    {p[k].toLocaleString()} {v.toLowerCase()}
                  </p>
                ))}
                <p>
                  {p.email ? "Scheduled email and archive" : "In-app archive"}
                </p>
                {p.code === plan.code ? (
                  <em>Current plan</em>
                ) : p.code !== "Free" &&
                  owner &&
                  settings.billing &&
                  !settings.recurring ? (
                  <button
                    disabled={busy}
                    className="primary"
                    onClick={() => command("checkout", { tier: p.code })}
                  >
                    View price in Stripe
                  </button>
                ) : null}
              </section>
            ))}
          </div>
          <section>
            <h2>Billing</h2>
            <p>
              {!owner
                ? "Only the workspace owner can manage a subscription."
                : settings.billing
                  ? "Stripe displays price and renewal terms before checkout. Use the customer portal to change or cancel a paid plan."
                  : "Checkout is disabled until Stripe and recurring prices are configured."}
            </p>
            <h2>Team permissions</h2>
            {Object.entries(roleText).map(([role, text]) => (
              <p key={role}>
                <b>{role}</b> · {text}
              </p>
            ))}
            {owner && (
              <button onClick={w.leave}>
                Return to Workspaces to manage members
              </button>
            )}
          </section>
        </>
      )}
      {page === 15 && (
        <>
          <section>
            <h2>
              <ShieldCheck size={17} /> Service health
            </h2>
            <p>Refreshes every minute while open. All times are local.</p>
            {["database", "worker"].map((k) => (
              <div className="row job" key={k}>
                <b className="grow">
                  {k === "database" ? "Database scheduler" : "Report worker"}
                </b>
                {when(pulse?.[k + "_at"])}
                <em className={!id ? "" : flags[k] ? "good" : "bad"}>
                  {!id ? "Unavailable" : flags[k] ? "Healthy" : "Delayed"}
                </em>
              </div>
            ))}
            <p>Last batch failures · {pulse?.error_count ?? "—"}</p>
          </section>
          <section>
            <h2>Meta account status</h2>
            {!accounts.length && <p>No linked accounts.</p>}
            {accounts.map((a) => (
              <p key={a.account}>
                {a.name} · {a.problem || "Last sync " + when(a.last_sync)} ·{" "}
                {a.hours ? "Next due " + when(a.next_run) : "Manual"}
              </p>
            ))}
          </section>
          <section>
            <h2>Report activity</h2>
            {!runs.length && <p>No runs yet.</p>}
            {runs.map((r) => (
              <p key={r.id}>
                {when(r.created_at)} · {r.source} · {r.status}
              </p>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
