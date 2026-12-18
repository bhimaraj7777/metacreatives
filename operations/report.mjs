import { metrics, analyze, groups, date, targets } from "../engine.mjs";
import { review } from "../strategy.mjs";
export const free = {
  code: "Free",
  seats: 3,
  accounts: 1,
  schedules: 1,
  import_rows: 5000,
  email: false,
};
export const previewPlans = [
  free,
  {
    code: "Pro",
    seats: 10,
    accounts: 5,
    schedules: 5,
    import_rows: 30000,
    email: true,
  },
  {
    code: "Agency",
    seats: 40,
    accounts: 25,
    schedules: 25,
    import_rows: 100000,
    email: true,
  },
];
export const limits = {
  seats: "Team seats",
  accounts: "Meta accounts",
  schedules: "Schedules",
  import_rows: "Imported rows",
};
export const defaults = {
  agency: "",
  client: "",
  title: "Creative performance report",
  color: "#4f46e5",
  notes: "",
  logo: "",
  clientLogo: "",
};
export function cleanBrand(raw = {}) {
  const safe = { ...defaults };
  for (const k of ["agency", "client", "title", "notes"])
    safe[k] = String(raw[k] ?? defaults[k])
      .trim()
      .slice(0, k === "notes" ? 1600 : 110);
  if (!safe.title) safe.title = defaults.title;
  if (/^#[a-f0-9]{6}$/i.test(raw.color)) safe.color = raw.color;
  for (const k of ["logo", "clientLogo"])
    if (
      typeof raw[k] === "string" &&
      raw[k].length < 130000 &&
      /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(raw[k])
    )
      safe[k] = raw[k];
  return safe;
}
export function summary(
  rows,
  brand,
  from,
  end,
  currency,
  config = targets,
  demo = false,
) {
  const current = rows.filter((x) => x.day >= from && x.day <= end);
  if (!current.length) return null;
  const start = date(
    -1 - Math.round((Date.parse(end) - Date.parse(from)) / 86400000),
    from,
  );
  const prior = groups(
    rows.filter((x) => x.day >= start && x.day < from),
    "id",
  );
  const ads = Object.entries(groups(current, "id"))
    .map(([id, items]) => {
      const result = analyze(items, prior[id] || [], config);
      const { status, advice } = review(
        { ...result, objective: items[0].objective },
        config,
      );
      return {
        name: String(items[0].name || id).slice(0, 100),
        spend: result.spend,
        score: result.score,
        objective: items[0].objective,
        results: result.results,
        roas: result.ROAS,
        status,
        advice,
        confidence: result.confidence,
      };
    })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const total = metrics(current);
  const breakdown = Object.entries(groups(ads, "status")).map(
    ([status, items]) => ({
      status,
      count: items.length,
      spend: metrics(items).spend,
      advice: items[0].advice,
    }),
  );
  return {
    brand: cleanBrand(brand),
    from,
    end,
    currency,
    demo,
    days: new Set(current.map((x) => x.day)).size,
    count: ads.length,
    totals: {
      Spend: total.spend,
      Revenue: total.revenue,
      ROAS: total.ROAS,
      "Link CTR": total.CTR,
      Purchases: total.purchases,
      Leads: total.leads,
      Conversations: total.chats,
      Impressions: total.impressions,
    },
    breakdown,
    ads: ads.slice(0, 50),
    truncated: ads.length > 50,
  };
}
export function reportWindow(cadence, scheduled) {
  const end = date(-1, scheduled);
  if (cadence === "monthly") return [end.slice(0, 7) + "-01", end];
  return [date(cadence === "weekly" ? -6 : 0, end), end];
}
export const escapeHtml = (s) =>
  String(s ?? "—").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function renderReport(s, email = false) {
  let b = cleanBrand(s.brand),
    e = escapeHtml;
  const num = (v) =>
    v == null
      ? "—"
      : Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const cash = (v) => (v == null ? "—" : e(s.currency) + " " + num(v));
  const logo = (k) =>
    b[k] && !email
      ? '<img alt="" style="max-height:50px;max-width:145px;margin-right:18px" src="' +
        b[k] +
        '">'
      : "";
  const h = (t) =>
    '<h2 style="font-size:17px;margin:22px 0 8px">' + t + "</h2>";
  function table(headers, rows) {
    return (
      '<table width="100%" style="border-collapse:collapse;font-size:13px;text-align:left"><thead><tr>' +
      headers
        .map((x) => '<th style="padding:8px;background:#f1f5f9">' + x + "</th>")
        .join("") +
      "</tr></thead><tbody>" +
      rows
        .map(
          (row) =>
            '<tr style="break-inside:avoid">' +
            row
              .map(
                (x) =>
                  '<td style="padding:8px;border-bottom:1px solid #e2e8f0;overflow-wrap:anywhere">' +
                  e(x) +
                  "</td>",
              )
              .join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table>"
    );
  }
  return (
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' +
    e(b.title) +
    '</title></head><body style="margin:auto;max-width:940px;background:white;color:#162139;font:14px/1.5 Arial,sans-serif;padding:20px;overflow-wrap:anywhere"><div style="border-top:6px solid ' +
    b.color +
    ';padding-top:18px">' +
    logo("logo") +
    logo("clientLogo") +
    '<div style="font-weight:bold">' +
    e([b.agency, b.client].filter(Boolean).join(" · ")) +
    '</div><h1 style="font-size:25px;margin:8px 0">' +
    e(b.title) +
    "</h1>" +
    e(s.from) +
    " – " +
    e(s.end) +
    " · " +
    s.days +
    " days with data · " +
    s.count +
    " ads · " +
    e(s.currency) +
    (s.demo ? " · DEMO DATA" : "") +
    "</div>" +
    h("Account performance") +
    table(
      ["Metric", "Total"],
      Object.entries(s.totals)
        .filter(([, v]) => v != null)
        .map(([k, v]) => [
          k,
          ["Spend", "Revenue"].includes(k)
            ? s.currency + " " + num(v)
            : num(v) + (k === "ROAS" ? "×" : k === "Link CTR" ? "%" : ""),
        ]),
    ) +
    h("Budget and recommended actions") +
    table(
      ["Review", "Ads", "Spend", "Suggested next step"],
      s.breakdown.map((x) => [
        x.status,
        x.count,
        x.spend == null ? "—" : s.currency + " " + num(x.spend),
        x.advice,
      ]),
    ) +
    h("Creative performance") +
    table(
      ["Creative", "Goal", "Score", "Spend", "Results", "Action"],
      s.ads.map((x) => [
        x.name,
        x.objective,
        x.score,
        x.spend == null ? "—" : s.currency + " " + num(x.spend),
        x.results,
        x.status,
      ]),
    ) +
    (s.truncated
      ? "<p>Showing the first 50 creatives by score. Account totals include all creatives.</p>"
      : "") +
    "<p>Scores are internal estimates. Review confidence, conversion delay and tracking before changing budgets.</p>" +
    (b.notes
      ? h("Notes") + '<p style="white-space:pre-line">' + e(b.notes) + "</p>"
      : "") +
    "</body></html>"
  );
}
export function health(pulse, now = Date.now()) {
  const fresh = (x, ms) => !!x && now - Date.parse(x) < ms;
  return {
    database: fresh(pulse?.database_at, 15 * 60000),
    worker: fresh(pulse?.worker_at, 45 * 60000),
  };
}
export function nextDelivery(cadence, hour, now = new Date()) {
  const d = new Date(now);
  d.setUTCHours(hour, 0, 0, 0);
  if (cadence === "weekly")
    d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7));
  if (cadence === "monthly") d.setUTCDate(1);
  if (d <= now) {
    if (cadence === "monthly") d.setUTCMonth(d.getUTCMonth() + 1);
    else d.setUTCDate(d.getUTCDate() + (cadence === "weekly" ? 7 : 1));
  }
  return d.toISOString();
}
