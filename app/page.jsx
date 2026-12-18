"use client";
import { useEffect, useState as state } from "react";
import {
  LayoutDashboard,
  Images,
  Trophy,
  Columns2,
  Activity,
  Video,
  Sparkles,
  Bookmark,
  FileText,
  Upload,
  Settings,
  Moon,
  PanelLeft,
  ChartNoAxesCombined,
  Search,
  ArrowUpRight,
  CalendarDays,
  Lightbulb,
  Layers,
} from "lucide-react";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  demo,
  date,
  brands,
  metrics,
  analyze,
  groups,
  targets,
  formulas,
  fields,
} from "../engine.mjs";
import { Business, Reports } from "./business";
import { defaults, cleanBrand } from "../operations/report.mjs";
import { db as cloudClient } from "./cloud";
import { CalendarClock, CreditCard, HeartPulse } from "lucide-react";
import Studio from "./studio";
import { review } from "../strategy.mjs";
import UploadForm, { save } from "./io";
const pages = [
  "Overview",
  "Creative Analytics",
  "Leaderboard",
  "Comparison",
  "Creative Fatigue",
  "Video Analytics",
  "Creative Strategy",
  "Creative Library",
  "Reports",
  "Data Import",
  "Settings",
  "Inspiration",
  "AI Insights",
  "Scheduled Reports",
  "Plans & Team",
  "Monitoring",
];
const icons = [
  LayoutDashboard,
  Images,
  Trophy,
  Columns2,
  Activity,
  Video,
  Sparkles,
  Bookmark,
  FileText,
  Upload,
  Settings,
  Lightbulb,
  Sparkles,
  CalendarClock,
  CreditCard,
  HeartPulse,
];
const sample = demo(),
  colors = ["#5046e5", "#10b59b", "#ee9234", "#9864ec"];
const num = (v) =>
  typeof v === "number"
    ? v.toLocaleString("en-IN", { maximumFractionDigits: 2 })
    : (v ?? "—");
const columns = [
  "score",
  "status",
  "spend",
  "results",
  "ROAS",
  "CPA",
  "CTR",
  "confidence",
  "fatigue",
  "Frequency",
  "CPL",
  "ChatCost",
  "CPC",
  "CVR",
  "CPM",
  "Hook",
  "Hold",
  "Completion",
  "revenue",
  "impressions",
  "clicks",
];
function pick(value, change, items, label) {
  return (
    <select
      aria-label={label || value}
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      {items.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
}
function trend(data, keys, mini = false, color = colors[0]) {
  return (
    <ResponsiveContainer width="100%" height={mini ? 38 : 250}>
      <AreaChart data={data}>
        <defs>
          <linearGradient id={"g" + keys[0] + mini} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".2" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {!mini && (
          <>
            <CartesianGrid
              vertical={false}
              strokeDasharray="4 4"
              stroke="#dce1ed"
            />
            <XAxis
              dataKey="day"
              tickFormatter={(x) => x.slice(5)}
              minTickGap={24}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              width={50}
              tickFormatter={(x) => (x >= 1000 ? num(x / 1000) + "k" : num(x))}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip formatter={num} contentStyle={{ color: "#162039" }} />
          </>
        )}
        {keys.map((k, i) => (
          <Area
            isAnimationActive={false}
            key={k}
            type="monotone"
            dataKey={k}
            strokeWidth={2.4}
            stroke={i ? colors[1] : color}
            fill={i ? "transparent" : "url(#g" + keys[0] + mini + ")"}
            dot={data.length === 1}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}
function series(rows) {
  return Object.entries(groups(rows, "day"))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, r]) => ({ day, ...metrics(r) }));
}
import Gate from "./workspace";
export default function App() {
  return <Gate Dashboard={Dashboard} />;
}
function Dashboard({ workspace }) {
  let [selectedAd, SelectAd] = state(""),
    [plans, Plans] = state({}),
    [db, D] = state(null),
    [page, P] = state(0),
    [account, A] = state(brands[0]),
    [days, L] = state("Last 14 days"),
    [end, E] = state(date()),
    [start, B] = state(date(-13)),
    [query, Q] = state(""),
    [filter, F] = state({}),
    [view, V] = state("Gallery"),
    [sort, S] = state("score"),
    [asc, H] = state(false),
    [selected, T] = state([]),
    [detail, I] = state(null),
    [small, U] = state(false),
    [chart, C] = state("Revenue & spend"),
    [brand, setBrand] = state({ ...defaults });
  useEffect(() => {
    if (workspace?.id)
      cloudClient
        .from("report_brand")
        .select("settings")
        .eq("workspace_id", workspace.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.settings) setBrand(cleanBrand(data.settings));
        });
  }, [workspace?.id]);
  useEffect(() => {
    if (workspace?.rows?.length) {
      D({
        rows: workspace.rows,
        currency: workspace.rows[0].currency,
        batch: workspace.id + (workspace.source?.account || ""),
      });
      change("Imported", workspace.rows);
    } else if (workspace) {
      D({});
      if (workspace.id) P(9);
    } else D(JSON.parse(localStorage.mcs || "{}"));
    U(innerWidth < 850);
  }, []);
  if (!db) return <p>Loading workspace…</p>;
  function update(p) {
    let next = { ...db, ...p };
    try {
      if (!workspace) localStorage.mcs = JSON.stringify(next);
      D(next);
    } catch {
      alert("Browser storage full. Use a smaller report.");
      return false;
    }
    return true;
  }
  function go(i) {
    P(i);
    I(null);
    F({});
    Q("");
    if (innerWidth < 850) U(true);
    window.scrollTo(0, 0);
  }
  function change(x, rows = db.rows) {
    A(x);
    T([]);
    S("score");
    H(false);
    E(
      x === "Imported"
        ? rows
            .map((r) => r.day)
            .sort()
            .at(-1)
        : date(),
    );
    L(x === "Imported" ? "All dates" : "Last 14 days");
    go(0);
  }
  let real = account === "Imported",
    all = real ? db.rows : sample.filter((x) => x.brand === account),
    currency = real ? db.currency : "INR",
    money = (x) =>
      x == null
        ? "—"
        : new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency,
            maximumFractionDigits: 0,
          }).format(x);
  let from =
      days === "Custom"
        ? start
        : days === "All dates"
          ? all.map((x) => x.day).sort()[0]
          : date(1 - Number(days.split(" ")[1]), end),
    prev = date(
      -1 - Math.round((Date.parse(end) - Date.parse(from)) / 86400000),
      from,
    );
  let current = all.filter((x) => x.day >= from && x.day <= end),
    old = all.filter((x) => x.day >= prev && x.day < from),
    before = groups(old, "id"),
    tot = metrics(current),
    past = metrics(old),
    daily = series(current),
    prefix = real ? db.batch : account,
    t = db[prefix + "targets"] || targets;
  let list = Object.entries(groups(current, "id")).map(([id, rows]) => {
    let {
      name,
      campaign,
      set,
      format,
      objective,
      copy,
      headline,
      cta,
      duration,
    } = rows[0];
    const analysis = analyze(rows, before[id], t);
    return {
      id,
      name,
      campaign,
      set,
      format,
      objective,
      copy,
      headline,
      cta,
      duration,
      ...analysis,
      status: review({ ...analysis, objective }, t).status,
      ...db[prefix + ":" + id],
    };
  });
  const commit = async (rows, currency) => {
    if (workspace?.save) {
      if (
        !confirm(
          "Replace the shared report in " +
            workspace.name +
            " with " +
            rows.length +
            " rows?",
        )
      )
        return;
      try {
        await workspace.save(rows, currency);
      } catch (e) {
        alert(e.message);
        return;
      }
    }
    if (
      update({
        rows,
        currency,
        batch: Date.now(),
        history: [
          new Date().toLocaleString() +
            " · " +
            rows.length +
            " rows · " +
            currency,
          ...(db.history || []),
        ],
      })
    )
      change("Imported", rows);
  };
  function edit(r, p) {
    update({ [prefix + ":" + r.id]: { ...db[prefix + ":" + r.id], ...p } });
  }
  let visible = list
    .filter(
      (r) =>
        (page !== 7 || r.saved) &&
        (page !== 5 ||
          r.format === "Video" ||
          r.starts != null ||
          r.three != null) &&
        [r.name, r.id, r.tags, r.campaign]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        Object.entries(filter).every(([k, v]) => !v || r[k] === v),
    )
    .sort((a, b) =>
      a[sort] == null
        ? 1
        : b[sort] == null
          ? -1
          : (asc ? 1 : -1) *
            (typeof a[sort] === "string"
              ? a[sort].localeCompare(b[sort])
              : a[sort] - b[sort]),
    );
  let focused = list.find((x) => x.id === detail),
    compare = list.filter((x) => selected.includes(x.id));
  function toggle(id) {
    T(
      selected.length === 5 && !selected.includes(id)
        ? (alert("Select up to five creatives"), selected)
        : selected.includes(id)
          ? selected.filter((x) => x !== id)
          : [...selected, id].slice(0, 5),
    );
  }
  function thumb(r) {
    return r.src ? (
      r.src.startsWith("data:video") ? (
        <video controls src={r.src} />
      ) : (
        <img alt={r.name} src={r.src} />
      )
    ) : real ? (
      <div className="poster">No preview</div>
    ) : (
      <div
        className="poster"
        style={{
          background: ["#ffe4ae", "#d9e8ff", "#ffd5cf", "#dbeed7", "#eadfff"][
            +r.id.split("-")[1] % 5
          ],
        }}
      >
        <span>{["🐶", "🍝", "🏡", "🧴"][brands.indexOf(account)]}</span>
        <strong>{r.name.split(" •")[0]}</strong>
      </div>
    );
  }
  function badge(r) {
    return (
      <em
        className={
          r.status === "Scale review"
            ? "good"
            : ["Refresh", "Pause review"].includes(r.status)
              ? "bad"
              : ""
        }
      >
        {r.status}
      </em>
    );
  }
  let cols =
    page === 5
      ? [
          "Hook",
          "Hold",
          "Completion",
          "ThruCost",
          "duration",
          "starts",
          "three",
          "quarter",
          "half",
          "p75",
          "p95",
          "end",
          "thru",
          "results",
          "ROAS",
        ]
      : page === 4
        ? ["fatigue", "flags", ...columns.filter((x) => x != "fatigue")]
        : columns;
  function table(rows) {
    return (
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Creative</th>
              {cols.map((k) => (
                <th
                  key={k}
                  onClick={() => {
                    H(sort === k ? !asc : false);
                    S(k);
                  }}
                >
                  {k} {sort === k ? (asc ? "↑" : "↓") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td>
                  <div className="row">
                    {page === 2 ? (
                      i + 1
                    ) : (
                      <input
                        type="checkbox"
                        aria-label={"Compare " + r.name}
                        checked={selected.includes(r.id)}
                        onChange={() => toggle(r.id)}
                      />
                    )}
                    <div className="tiny">{thumb(r)}</div>
                    <button className="link" onClick={() => I(r.id)}>
                      {r.name}
                    </button>
                  </div>
                </td>
                {cols.map((k) => (
                  <td key={k}>
                    {k === "status"
                      ? badge(r)
                      : k === "spend"
                        ? money(r[k])
                        : k === "flags"
                          ? r.flags.join(", ")
                          : num(r[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  let actions = Object.entries(groups(list, "status")),
    keys = chart === "Revenue & spend" ? ["revenue", "spend"] : [chart],
    overview = page === 0 || page === 8;
  let kpis = [
    "spend",
    ...("revenue" in tot ? ["revenue", "ROAS"] : ["impressions", "clicks"]),
    "CTR",
  ];
  function exportRows() {
    return visible.map((r) =>
      Object.fromEntries(
        [
          "id",
          "name",
          "objective",
          "campaign",
          "format",
          ...columns,
          ...fields,
          "currency",
          "from",
          "end",
        ].map((k) => [k, { currency, from, end }[k] ?? r[k] ?? ""]),
      ),
    );
  }
  return (
    <div className={(db.dark ? "dark " : "") + (small ? "small" : "")}>
      <aside>
        <h2>
          <ChartNoAxesCombined /> Creative Score
        </h2>
        <small>META ADS ANALYTICS</small>
        {[0, 1, 2, 3, 4, 5, 12, 6, 7, 11, 8, 13, 9, 14, 15, 10].map((i) => {
          const x = pages[i];
          let Icon = icons[i];
          return (
            <div key={x}>
              {[0, 12, 8, 9].includes(i) && (
                <small>
                  {
                    {
                      0: "Workspace",
                      12: "Intelligence",
                      8: "Reporting",
                      9: "Management",
                    }[i]
                  }
                </small>
              )}
              <button
                className={page === i ? "active" : ""}
                onClick={() => go(i)}
              >
                <Icon size={17} />
                {x}
                {i === 3 && selected.length > 0 ? " · " + selected.length : ""}
              </button>
            </div>
          );
        })}
      </aside>
      <main>
        <header>
          {workspace && (
            <button onClick={workspace.leave}>
              {workspace.name} · {workspace.role || "Exit demo"}
            </button>
          )}
          <button aria-label="Menu" onClick={() => U(!small)}>
            <PanelLeft size={17} />
          </button>
          {pick(
            account,
            (x) => change(x),
            workspace?.source
              ? ["Imported"]
              : [...brands, ...(db.rows ? ["Imported"] : [])],
            "Account",
          )}
          <em>
            {real
              ? workspace?.id
                ? workspace.source
                  ? "Meta · " +
                    workspace.source.name +
                    " · " +
                    workspace.source.currency
                  : "Workspace report"
                : "Local import"
              : "Demo Data"}
          </em>
          <div className="grow" />
          <Search size={16} />
          <input
            placeholder="Search creatives"
            value={query}
            onChange={(e) => {
              Q(e.target.value);
              P(1);
            }}
          />
          <button aria-label="Theme" onClick={() => update({ dark: !db.dark })}>
            <Moon size={17} />
          </button>
        </header>
        <article className={page === 8 ? "reportPage" : ""}>
          <div className="row tools">
            <div className="grow">
              <h1>{pages[page]}</h1>
              <p>
                {page === 0
                  ? "Know what works. Scale what wins."
                  : account + " · " + currency}
              </p>
            </div>
            <CalendarDays size={17} />
            {pick(
              days,
              (x) => {
                if (x === "Custom") B(from);
                L(x);
              },
              [1, 3, 7, 14, 30, 90]
                .map((n) => "Last " + n + " days")
                .concat("All dates", "Custom"),
            )}
            <button className="primary" onClick={() => go(page === 8 ? 9 : 8)}>
              {page === 8 ? "Import" : "View report"} <ArrowUpRight size={16} />
            </button>
          </div>
          {days === "Custom" && (
            <div>
              <input
                type="date"
                value={start}
                onChange={(e) => e.target.value && B(e.target.value)}
              />
              <input
                type="date"
                value={end}
                onChange={(e) => e.target.value && E(e.target.value)}
              />
            </div>
          )}
          {page === 9 ? (
            workspace?.source ? (
              <section>
                Meta reports refresh from the API. Open your workspace without a
                Meta account to upload a file.
              </section>
            ) : workspace?.id &&
              ["Analyst", "Client Viewer"].includes(workspace.role) ? (
              <section>
                Read-only access. Ask a workspace editor to import a report.
              </section>
            ) : (
              <UploadForm history={db.history || []} commit={commit} />
            )
          ) : page === 10 ? (
            <section>
              {workspace?.id && (
                <button onClick={workspace.leave}>
                  Manage Meta Ads in Workspaces
                </button>
              )}
              <h2>Performance targets · {currency}</h2>
              <p>
                Positive values only. Rates in percent. Minimum is evaluation
                spend.
              </p>
              <div className="grid">
                {Object.keys(t).map((k) => (
                  <label key={k}>
                    {k}{" "}
                    <input
                      type="number"
                      defaultValue={t[k]}
                      onBlur={(e) =>
                        +e.target.value > 0
                          ? update({
                              [prefix + "targets"]: {
                                ...t,
                                [k]: +e.target.value,
                              },
                            })
                          : (e.target.value = t[k])
                      }
                    />
                  </label>
                ))}
              </div>
              {workspace ? (
                <p>
                  Shared reports, saved branding and schedules use Supabase.
                  Demo data, notes, tags and preferences stay in memory for this
                  session.
                </p>
              ) : (
                <>
                  <p>
                    Local browser storage only. Meta sync, team access and
                    scheduled delivery require configuration.
                  </p>
                  <button
                    onClick={() => {
                      if (confirm("Erase all local reports and preferences?")) {
                        localStorage.removeItem("mcs");
                        location.reload();
                      }
                    }}
                  >
                    Clear local workspace
                  </button>
                </>
              )}
            </section>
          ) : page === 11 ? (
            <section>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  let f = new FormData(e.target);
                  if (/^https:\/\//.test(f.get("url")))
                    update({
                      links: [...(db.links || []), Object.fromEntries(f)],
                    });
                  e.target.reset();
                }}
              >
                <input required type="url" name="url" placeholder="https://…" />
                <input name="note" required placeholder="Board / notes" />
                <button>Save reference</button>
              </form>
              {db.links?.map((x, i) => (
                <p key={i}>
                  <a href={x.url}>{x.note}</a>
                </p>
              ))}
            </section>
          ) : page >= 13 ? (
            <Business
              key={page}
              page={page}
              workspace={workspace}
              real={real}
            />
          ) : !list.length ? (
            <section>No delivery in this period. Select another range.</section>
          ) : (
            <>
              {page === 8 && (
                <Reports
                  workspace={workspace}
                  rows={all}
                  brand={brand}
                  setBrand={setBrand}
                  from={from}
                  end={end}
                  currency={currency}
                  t={t}
                  demo={!real}
                  exportRows={exportRows}
                />
              )}
              {overview && (
                <>
                  <div className="kpis">
                    {kpis.map((k, i) => {
                      let delta =
                        old.length &&
                        new Set(old.map((x) => x.day)).size ===
                          new Set(current.map((x) => x.day)).size &&
                        past[k] > 0 &&
                        tot[k] != null
                          ? (tot[k] / past[k] - 1) * 100
                          : null;
                      return (
                        <section
                          key={k}
                          title={
                            "Previous " +
                            num(past[k]) +
                            " · " +
                            ((formulas[k] &&
                              formulas[k][0] +
                                " / " +
                                formulas[k][1] +
                                " × " +
                                (formulas[k][2] || 1)) ||
                              "Sum")
                          }
                        >
                          <b>
                            {{
                              spend: "Ad spend",
                              revenue: "Revenue",
                              CTR: "Link CTR",
                              ROAS: "Blended ROAS",
                            }[k] || k}
                          </b>
                          <h1>
                            {i === 0 || k === "revenue"
                              ? money(tot[k])
                              : num(tot[k]) +
                                (tot[k] != null
                                  ? k === "CTR"
                                    ? "%"
                                    : k === "ROAS"
                                      ? "×"
                                      : ""
                                  : "")}
                          </h1>
                          <div className="row">
                            <em
                              className={
                                delta == null ? "" : delta >= 0 ? "good" : "bad"
                              }
                            >
                              {delta == null
                                ? "No baseline"
                                : (delta >= 0 ? "↗ " : "↘ ") +
                                  num(Math.abs(delta)) +
                                  "%"}
                            </em>
                            <div className="grow">
                              {trend(daily, [k], true, colors[i])}
                            </div>
                          </div>
                        </section>
                      );
                    })}
                  </div>
                  <div className="split">
                    <section>
                      <div className="row">
                        <h2 className="grow">Performance</h2>
                        {pick(chart, C, [
                          "Revenue & spend",
                          "ROAS",
                          "CPA",
                          "CTR",
                          "CPL",
                          "Hook",
                          "CPM",
                        ])}
                      </div>
                      <p>
                        {from} — {end}　{" "}
                        {keys.map((x, i) => (
                          <b style={{ color: colors[i] }} key={x}>
                            {" "}
                            ● {x}{" "}
                          </b>
                        ))}
                      </p>
                      {trend(daily, keys)}
                    </section>
                    <section>
                      <h2>Today's action plan</h2>
                      <p>{list.length} creatives reviewed</p>
                      {actions.map(([key, rs], i) => (
                        <button
                          className="action"
                          key={key}
                          onClick={() => {
                            go(1);
                            F({ status: key });
                          }}
                        >
                          <strong style={{ color: colors[i % 4] }}>
                            {rs.length}
                          </strong>
                          {key}
                          <span className="grow" />
                          <ArrowUpRight size={16} />
                        </button>
                      ))}
                    </section>
                  </div>
                </>
              )}
              {page === 3 ? (
                <section>
                  <h2>Select 2–5 creatives</h2>
                  <div className="row">
                    {list.map((r) => (
                      <button
                        key={r.id}
                        disabled={
                          selected.length >= 5 && !selected.includes(r.id)
                        }
                        className={selected.includes(r.id) ? "active" : ""}
                        onClick={() => toggle(r.id)}
                      >
                        {r.name}
                      </button>
                    ))}
                  </div>
                  {compare.length >= 2 && (
                    <>
                      <p>
                        Differences in spend, audiences and objectives may
                        affect results. Observational only.
                      </p>
                      <div className="scroll">
                        <table>
                          <tbody>
                            <tr>
                              <th>Metric</th>
                              {compare.map((r) => (
                                <th key={r.id}>
                                  {thumb(r)}
                                  {r.name}
                                </th>
                              ))}
                            </tr>
                            {columns.map((k) => (
                              <tr key={k}>
                                <td>{k}</td>
                                {compare.map((r) => (
                                  <td
                                    key={r.id}
                                    className={
                                      r[k] ===
                                        ([
                                          "CPA",
                                          "CPC",
                                          "CPL",
                                          "CPM",
                                          "ChatCost",
                                        ].includes(k)
                                          ? Math.min
                                          : Math.max)(
                                          ...compare
                                            .map((x) => x[k])
                                            .filter(Number.isFinite),
                                        ) && !["spend", "Frequency"].includes(k)
                                        ? "good"
                                        : ""
                                    }
                                  >
                                    {num(r[k])}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>
              ) : page === 6 || page === 12 ? (
                <Studio
                  key={JSON.stringify([prefix, from, end, selectedAd])}
                  strategy={page === 6}
                  initial={selectedAd}
                  choose={SelectAd}
                  list={list}
                  inspect={I}
                  edit={edit}
                  workspace={workspace}
                  prior={Object.fromEntries(
                    Object.entries(before).map(([id, rows]) => [
                      id,
                      metrics(rows),
                    ]),
                  )}
                  from={from}
                  end={end}
                  currency={currency}
                  money={money}
                  t={t}
                  thumb={thumb}
                  cache={plans}
                  store={(key, value) =>
                    Plans((last) => ({
                      ...last,
                      [JSON.stringify([prefix, key])]: value,
                    }))
                  }
                  scope={prefix}
                  switchPage={go}
                />
              ) : (
                <section>
                  <div className="row">
                    <h2 className="grow">
                      {overview
                        ? "Creative performance"
                        : visible.length + " creatives"}
                    </h2>
                    {page === 0 ? (
                      <button className="link" onClick={() => go(1)}>
                        View all →
                      </button>
                    ) : (
                      <>
                        {[1, 7].includes(page) &&
                          pick(view, V, ["Gallery", "Table", "Compact"])}
                        {["campaign", "format", "status"].map((k) => (
                          <span key={k}>
                            {pick(
                              filter[k] || "All " + k,
                              (x) =>
                                F({
                                  ...filter,
                                  [k]: x === "All " + k ? "" : x,
                                }),
                              [
                                "All " + k,
                                ...new Set(
                                  list.map((r) => r[k]).filter(Boolean),
                                ),
                              ],
                            )}
                          </span>
                        ))}
                        {pick(
                          sort,
                          (x) => {
                            S(x);
                            H(["CPA", "CPL", "CPC"].includes(x));
                          },
                          columns,
                          "Sort",
                        )}
                        <button onClick={() => go(3)}>
                          Compare ({selected.length})
                        </button>
                      </>
                    )}
                  </div>
                  {!visible.length ? (
                    <p>No matching creatives.</p>
                  ) : [1, 7].includes(page) && view !== "Table" ? (
                    <div className={view === "Gallery" ? "grid" : ""}>
                      {visible.map((r) => (
                        <section
                          key={r.id}
                          className={view === "Compact" ? "row" : ""}
                        >
                          <div className={view === "Compact" ? "tiny" : ""}>
                            {thumb(r)}
                          </div>
                          <h3>
                            <button className="link" onClick={() => I(r.id)}>
                              {r.name}
                            </button>
                          </h3>
                          {badge(r)} <b>{num(r.score)}/100</b>
                          <p>
                            {r.campaign} · {r.format} · {money(r.spend)} ·{" "}
                            {num(r.results)} results
                          </p>
                          <p>
                            CTR {num(r.CTR)}%　ROAS {num(r.ROAS)}　CPA{" "}
                            {num(r.CPA)}
                          </p>
                          <button onClick={() => toggle(r.id)}>
                            {selected.includes(r.id) ? "Remove" : "Compare"}
                          </button>
                          <button onClick={() => edit(r, { saved: !r.saved })}>
                            {r.saved ? "Saved ✓" : "Save"}
                          </button>
                        </section>
                      ))}
                    </div>
                  ) : (
                    table(
                      page === 0
                        ? visible.slice(0, 5)
                        : page === 2
                          ? visible.filter((r) => r.confidence !== "Low")
                          : visible,
                    )
                  )}
                </section>
              )}
            </>
          )}
          {focused && (
            <dialog open>
              <button style={{ float: "right" }} onClick={() => I(null)}>
                Close
              </button>
              <h2>{focused.name}</h2>
              {thumb(focused)}
              <p>
                {focused.headline} {focused.copy} {focused.cta}
              </p>
              <input
                type="file"
                accept="image/*,video/*"
                onChange={(e) => {
                  let f = e.target.files[0],
                    reader = new FileReader();
                  if (!f) return;
                  reader.onload = () => edit(focused, { src: reader.result });
                  reader.readAsDataURL(f);
                }}
              />
              <h3>
                Score {num(focused.score)}　{badge(focused)}
              </h3>
              <p>
                Internal score, independent of Meta. Available weights
                normalised to 100%.
              </p>
              <div className="callout">
                <b>{review(focused, t).status}</b>
                <p>{review(focused, t).advice}</p>
                <button
                  onClick={() => {
                    SelectAd(focused.id);
                    go(12);
                  }}
                >
                  <Sparkles size={16} />
                  Analyse creative
                </button>
              </div>
              {focused.parts.map((x) => (
                <div key={x.k}>
                  {x.k} · {num(x.s)} points × {num(x.weight)}% · target {t[x.k]}
                </div>
              ))}
              <p>
                Fatigue · {focused.fatigue} {focused.flags.join(", ")}. Check
                budget, audience, tracking and conversion delay before acting.
              </p>
              {trend(series(current.filter((r) => r.id === detail)), ["CTR"])}
              <input
                placeholder="Tags"
                value={focused.tags || ""}
                onChange={(e) => edit(focused, { tags: e.target.value })}
              />
              <textarea
                placeholder="Notes"
                value={focused.notes || ""}
                onChange={(e) => edit(focused, { notes: e.target.value })}
              />
              {["starts", "quarter", "half", "p75", "p95", "end"].map((k) =>
                focused[k] != null && focused.starts > 0 ? (
                  <p key={k}>
                    {k} <progress value={focused[k]} max={focused.starts} />{" "}
                    {focused[k]}
                  </p>
                ) : null,
              )}
              {[...fields, ...Object.keys(formulas)].map((k) => (
                <p key={k}>
                  {k}　{num(focused[k])}　
                  {formulas[k] &&
                    formulas[k][0] +
                      " / " +
                      formulas[k][1] +
                      " × " +
                      (formulas[k][2] || 1)}
                </p>
              ))}
            </dialog>
          )}
        </article>
      </main>
    </div>
  );
}
