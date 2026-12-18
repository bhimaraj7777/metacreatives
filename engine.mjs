export const date = (offset = 0, base = new Date()) =>
  new Date(+new Date(base) + offset * 86400000).toISOString().slice(0, 10);
export const brands = [
  "Paw & Co.",
  "Juniper Dining",
  "Vista Homes",
  "Dew Skin",
];
export function demo() {
  return brands
    .flatMap((brand, b) =>
      Array.from({ length: 15 }, (_, i) =>
        Array.from({ length: i === 14 ? 2 : 90 }, (_, d) => {
          let j = i === 14 ? 1 - d : 89 - d,
            t =
              1 +
              0.22 * Math.sin(d * 0.46 + i * 0.25) +
              0.09 * Math.cos(d * 2 + i) +
              d * 0.005,
            spend = Math.round((90 + i * 12) * t),
            impressions = spend * 6,
            fade = i === 3 || i === 7 ? (j < 7 ? 0.34 : 1) : 1,
            clicks = Math.round(
              impressions * (i === 8 ? 0.009 : 0.033 - i * 0.0013) * fade,
            ),
            n =
              i === 13
                ? 0
                : Math.round(
                    clicks *
                      (i === 8 ? 0.14 : 0.064 - i * 0.004) *
                      fade *
                      (0.85 + 0.28 * Math.sin(d * 0.6 + i)),
                  ),
            video = i % 3 !== 1;
          return {
            id: b + "-" + i,
            name:
              [
                "Morning routine",
                "The perfect gift",
                "Customer story",
                "Weekend edit",
                "Product spotlight",
                "First impressions",
                "Behind the scenes",
                "Summer collection",
                "Meet the founder",
                "Unboxing",
                "Limited release",
                "A closer look",
                "Everyday essentials",
                "Flash sale",
                "New arrivals",
              ][i] +
              " • " +
              ["Paws", "Juniper", "Vista", "Dew"][b],
            brand,
            day: date(-j),
            campaign: ["Discovery", "Retargeting", "Prospecting"][i % 3],
            set: "Audience " + (i % 6),
            objective: ["Purchase", "WhatsApp", "Lead", "Purchase"][b],
            format: video ? "Video" : i % 2 ? "Image" : "Carousel",
            spend,
            impressions,
            reach: Math.round(impressions / (fade < 1 ? 3 : 1.6)),
            clicks,
            views: Math.round(clicks * 0.88),
            ...(b === 1
              ? { chats: n }
              : b === 2
                ? { leads: n }
                : {
                    purchases: n,
                    revenue:
                      n * (340 + Math.round(120 * Math.cos(d * 0.5 + i))),
                  }),
            ...(video
              ? {
                  duration: 24,
                  starts: spend * 5,
                  three: Math.round(spend * (i === 12 ? 4 : 2) * fade),
                  quarter: Math.round(spend * 1.6 * fade),
                  half: Math.round(spend * fade),
                  fifteen: Math.round(spend * 0.8 * fade),
                  thru: Math.round(spend * 0.8 * fade),
                  end: Math.round(spend * 0.4 * fade),
                }
              : {}),
          };
        }),
      ),
    )
    .flat();
}
export const formulas = {
  ROAS: ["revenue", "spend"],
  CPA: ["spend", "purchases"],
  CPL: ["spend", "leads"],
  ChatCost: ["spend", "chats"],
  CTR: ["clicks", "impressions", 100],
  CPM: ["spend", "impressions", 1000],
  CPC: ["spend", "clicks"],
  Frequency: ["impressions", "reach"],
  CVR: ["purchases", "clicks", 100],
  LPConversion: ["conversions", "views", 100],
  ViewRate: ["views", "clicks", 100],
  AOV: ["revenue", "purchases"],
  Hook: ["three", "impressions", 100],
  Hold: ["fifteen", "three", 100],
  Completion: ["end", "starts", 100],
  ThruCost: ["spend", "thru"],
  Engagement: ["engagements", "impressions", 100],
  LeadRate: ["leads", "clicks", 100],
  ChatRate: ["chats", "clicks", 100],
  Quality: ["qualified", "leads", 100],
  QualifiedChat: ["qualified", "chats", 100],
  ViewCost: ["spend", "views"],
  ReachCost: ["spend", "reach", 1000],
};
export const weights = {
  Purchase: {
    ROAS: 30,
    CPA: 25,
    CVR: 15,
    CTR: 10,
    ViewRate: 10,
    Stability: 10,
  },
  Lead: { CPL: 35, Quality: 25, LeadRate: 15, CTR: 10, CPC: 5, Stability: 10 },
  WhatsApp: {
    ChatCost: 35,
    ChatRate: 20,
    QualifiedChat: 20,
    CTR: 10,
    CPC: 5,
    Stability: 10,
  },
  Traffic: { ViewCost: 30, ViewRate: 25, CTR: 20, CPC: 15, Stability: 10 },
  Video: { Hook: 25, Hold: 25, Completion: 20, ThruCost: 20, Engagement: 10 },
  Awareness: {
    ReachCost: 30,
    CPM: 25,
    reach: 20,
    Frequency: 15,
    Stability: 10,
  },
};
export const targets = {
  minimum: 500,
  ROAS: 3,
  CPA: 150,
  CPL: 120,
  ChatCost: 100,
  CVR: 4,
  CTR: 2,
  ViewRate: 80,
  CPC: 9,
  LeadRate: 4,
  ChatRate: 4,
  Quality: 50,
  QualifiedChat: 50,
  ViewCost: 10,
  Hook: 30,
  Hold: 35,
  Completion: 10,
  ThruCost: 2,
  Engagement: 3,
  ReachCost: 300,
  CPM: 180,
  reach: 5000,
  Frequency: 2,
  Stability: 85,
};
export const fields =
  "spend impressions clicks views purchases revenue leads chats conversions qualified engagements reach starts three fifteen thru quarter half p75 p95 end".split(
    " ",
  );
export function metrics(rows) {
  let a = {};
  for (let k of fields)
    if (
      rows.length &&
      rows.every((r) => Number.isFinite(r[k])) &&
      (k != "reach" || rows.length === 1)
    )
      a[k] = rows.reduce((s, r) => s + r[k], 0);
  for (let [k, [x, y, m = 1]] of Object.entries(formulas))
    if (
      a[x] != null &&
      a[y] > 0 &&
      (k != "Hold" || rows.every((r) => r.duration >= 15))
    )
      a[k] = (a[x] / a[y]) * m;
  return a;
}
export function analyze(rows, prior = [], t = targets) {
  let r = rows[0],
    a = metrics(rows),
    p = metrics(prior),
    w = weights[r.objective],
    results =
      a[
        {
          Purchase: "purchases",
          Lead: "leads",
          WhatsApp: "chats",
          Traffic: "views",
          Video: "three",
          Awareness: "reach",
        }[r.objective]
      ];
  let flags = [],
    parts = [],
    score,
    total = 0,
    n = 0,
    days = new Set(rows.map((x) => x.day)).size;
  let enough =
    days === new Set(prior.map((x) => x.day)).size &&
    days >= 3 &&
    new Set(prior.map((x) => x.day)).size >= 3 &&
    a.impressions >= 1000 &&
    p.impressions >= 1000 &&
    a.spend >= t.minimum &&
    p.spend >= t.minimum;
  if (enough)
    for (let [k, v] of Object.entries({
      CTR: -0.2,
      CPA: 0.25,
      ROAS: -0.2,
      Hook: -0.15,
      CVR: -0.2,
      CPM: 0.25,
    }))
      if (p[k] > 0 && (a[k] / p[k] - 1) / v >= 0.99999) flags.push(k);
  if (p.CTR > 0 && a.CTR != null)
    a.Stability = Math.max(0, 100 - 100 * Math.abs(a.CTR / p.CTR - 1));
  if (
    w &&
    results != null &&
    a.spend > 0 &&
    (r.objective != "Purchase" || a.revenue != null) &&
    a.impressions > 0
  ) {
    for (let [k, weight] of Object.entries(w)) {
      let lower = /Cost|^CP/.test(k),
        v = a[k],
        zero = lower && a[formulas[k][1]] === 0;
      if (v == null && !zero) continue;
      let s = zero
        ? 0
        : Math.min(
            100,
            85 *
              (k === "Frequency"
                ? Math.min(t[k] / v, v / t[k])
                : lower
                  ? t[k] / v
                  : v / t[k]),
          );
      if (Number.isFinite(s)) {
        parts.push({ k, s, weight });
        total += s * weight;
        n += weight;
      }
    }
    if (n) score = Math.round(total / n);
  }
  let mature =
    a.spend >= t.minimum && days >= 3 && a.impressions >= 1000 && score != null;
  let fatigue = !enough
    ? "Insufficient data"
    : flags.length >= 3
      ? "High risk"
      : flags.length >= 2
        ? "Risk"
        : flags.length
          ? "Watch"
          : "Healthy";
  let status =
    score == null
      ? "Insufficient data"
      : !mature
        ? "Testing"
        : flags.length >= 2
          ? "Refresh"
          : results < 5 && results > 0
            ? "Testing"
            : score >= 85 && results >= 5
              ? "Scale review"
              : score >= 70
                ? "Maintain"
                : score >= 40
                  ? "Optimise"
                  : "Pause review";
  return {
    ...a,
    results,
    score,
    parts: parts.map((x) => ({ ...x, weight: (x.weight * 100) / n })),
    status,
    fatigue,
    flags,
    confidence: !mature
      ? "Low"
      : days >= 7 && results >= 15 && n >= 90
        ? "High"
        : "Medium",
  };
}
export function groups(rows, key) {
  return Object.groupBy(rows, (x) => x[key]);
}
export function dedupe(rows) {
  return [
    ...new Map(rows.map((r) => [JSON.stringify([r.id, r.day]), r])).values(),
  ];
}
