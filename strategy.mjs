import { metrics, weights } from "./engine.mjs";
const goal = {
  Purchase: "ROAS",
  Lead: "CPL",
  WhatsApp: "ChatCost",
  Video: "Hook",
  Traffic: "ViewCost",
  Awareness: "CPM",
};
const action = {
  Purchase: "Shop now",
  Lead: "Request details",
  WhatsApp: "Start a conversation",
  Video: "Watch more",
  Traffic: "Learn more",
  Awareness: "Discover more",
};
export const formatValue = (k, v) =>
  v == null
    ? "—"
    : Number(v.toFixed(2)) +
      (k === "ROAS"
        ? "×"
        : /CTR|Rate|Hook|CVR|Completion|Hold|Engagement/.test(k)
          ? "%"
          : "");
export function review(r, t) {
  const primary = goal[r.objective];
  const checks = Object.keys(weights[r.objective] || {})
    .filter((k) => Number.isFinite(r[k]) && t[k] > 0)
    .map((k) => {
      const v = r[k],
        target = t[k],
        lower = /Cost|^CP/.test(k);
      return {
        k,
        v,
        target,
        ratio:
          k === "Frequency"
            ? Math.min(v / target, target / v)
            : lower
              ? target / v
              : v / target,
      };
    })
    .sort((a, b) => a.ratio - b.ratio);
  const weak = checks.filter((x) => x.ratio < 1),
    strong = checks.filter((x) => x.ratio >= 1);
  let status = r.status;
  if (r.results === 0 && status !== "Insufficient data" && status !== "Testing")
    status = "Check conversion tracking";
  if (
    status === "Scale review" &&
    (!primary || r[primary] == null || weak.some((x) => x.k === primary))
  )
    status = "Optimise";
  let change = "Opening shot",
    hypothesis =
      "Showing the product in use immediately may increase qualified attention.",
    instruction =
      "Replace the introduction with the end result in the first two seconds.";
  if (weak[0]?.k === "Hold" || weak[0]?.k === "Completion") {
    change = "Pacing";
    hypothesis = "The key benefit may appear too late.";
    instruction = "Move the proof shot ahead of the explanation.";
  } else if (
    [
      "CPA",
      "CPL",
      "ROAS",
      "CVR",
      "LeadRate",
      "ChatCost",
      "ChatRate",
      "ViewRate",
      "ViewCost",
    ].includes(weak[0]?.k) ||
    r.results === 0
  ) {
    change = "Offer clarity";
    hypothesis = "Visitors may expect a different next step after clicking.";
    instruction =
      "Match the final frame to the landing page and state exactly what happens after the click.";
  }
  if (r.flags?.length >= 2) {
    change = "Opening shot";
    instruction =
      "Keep the offer fixed and film a fresh opening. Check budget, placement and attribution changes first.";
    hypothesis = "Repeated exposure may have reduced attention.";
  }
  const advice = {
    "Insufficient data":
      "Verify the objective, spend, impressions and outcome columns before ranking this ad.",
    Testing:
      "Keep the current test running until there is enough delivery and outcome data.",
    Refresh: "Review the flagged trends and prepare a replacement variant.",
    Maintain: "Keep this version as a control for the next test.",
    Optimise: "Test one change before increasing spend.",
    "Scale review":
      "Review budget headroom and conversion delay before increasing spend.",
    "Pause review":
      "Review tracking and recent delivery before deciding whether to pause.",
    "Check conversion tracking":
      "Confirm the reported zero and allow for conversion delay before making a budget decision.",
  }[status];
  return {
    status,
    primary,
    checks,
    weak,
    strong,
    change,
    hypothesis,
    instruction,
    advice,
  };
}
export function evidence(r, t, prior, period, currency) {
  const keys = [
    "spend",
    "impressions",
    "clicks",
    "results",
    "revenue",
    "purchases",
    "leads",
    "chats",
    "CTR",
    "CPA",
    "ROAS",
    "CPL",
    "ChatCost",
    "CPM",
    "CPC",
    "Hook",
    "Hold",
    "Completion",
    "CVR",
    "ViewRate",
    "ViewCost",
    "Frequency",
    "Engagement",
    "score",
  ];
  const values = (x) =>
    Object.fromEntries(
      keys
        .filter((k) => Number.isFinite(x?.[k]))
        .map((k) => [k, Number(x[k].toFixed(4))]),
    );
  return {
    period,
    currency,
    format: r.format,
    objective: r.objective,
    confidence: r.confidence,
    flags: r.flags,
    current: values(r),
    previous: values(prior),
    targets: Object.fromEntries(
      Object.keys(weights[r.objective] || {}).map((k) => [k, t[k]]),
    ),
  };
}
export function patterns(list) {
  const groups = new Map();
  for (const r of list)
    for (const tag of new Set(
      [r.format, ...(r.tags || "").split(",")]
        .map((x) => x?.trim().toLowerCase())
        .filter(Boolean),
    )) {
      const id = JSON.stringify([tag, r.objective]);
      if (!groups.has(id))
        groups.set(id, { tag, objective: r.objective, rows: [] });
      groups.get(id).rows.push(r);
    }
  return [...groups.values()]
    .map(({ tag, objective, rows }) => {
      const m = metrics(rows),
        primary = goal[objective];
      return {
        tag,
        objective,
        count: rows.length,
        spend: m.spend,
        results:
          objective !== "Awareness" &&
          rows.every((r) => Number.isFinite(r.results))
            ? rows.reduce((s, r) => s + r.results, 0)
            : undefined,
        primary,
        value: m[primary],
        ids: rows.map((r) => r.id),
      };
    })
    .sort((a, b) => (b.spend || 0) - (a.spend || 0));
}
export function opportunity(groups, list, objective) {
  const eligible = new Set(
    list
      .filter((x) => x.confidence !== "Low" && x.score != null)
      .map((x) => x.id),
  );
  const candidates = groups.filter(
    (g) =>
      g.objective === objective &&
      g.count >= 3 &&
      g.results >= 5 &&
      Number.isFinite(g.value) &&
      g.ids.every((id) => eligible.has(id)),
  );
  const direction = ["CPL", "ChatCost", "ViewCost", "CPM"].includes(
    goal[objective],
  )
    ? 1
    : -1;
  candidates.sort((a, b) => direction * (a.value - b.value));
  for (const a of candidates) {
    const b = candidates.findLast(
      (x) =>
        direction * (a.value - x.value) < 0 &&
        !x.ids.some((id) => a.ids.includes(id)),
    );
    if (b) return { a, b };
  }
}
export function brief(r, t, context) {
  const { change, hypothesis, instruction, primary } = review(r, t);
  const product = context.product || "the product",
    audience = context.audience || "the current audience",
    cta = context.cta || r.cta || action[r.objective] || "Learn more";
  const first =
    change === "Offer clarity"
      ? "What happens after you click?"
      : change === "Pacing"
        ? "Here’s the result first."
        : "What does " + product + " look like in use?";
  return {
    audience,
    concepts: [
      change + " · demonstrate " + product + " for " + audience,
      "Answer one frequently asked question about " + product,
      "Show a real customer use case with permission",
    ],
    hooks: [
      first,
      "Before choosing " + product + ", check this.",
      "Here’s one detail worth seeing.",
      "How would you use " + product + "?",
      "Watch the process from start to finish.",
    ],
    copy: [
      "See how " + product + " works, step by step. " + cta + ".",
      "Considering " +
        product +
        "? Take a closer look at the details before deciding.",
      "Explore " + product + " in a real routine. See what comes next.",
    ],
    headlines: [
      "See " + product + " in action",
      "How it works",
      "Take a closer look",
    ],
    cta,
    script: [
      "0–3 s · " + first,
      "3–10 s · Show one supported benefit of " +
        product +
        " in a real setting.",
      "10–15 s · Show the next step and a single CTA.",
    ],
    direction:
      instruction +
      (context.message ? " Show the supplied message in the middle shot." : ""),
    overlays: [first, context.message || "See how it works", cta],
    ratio: context.ratio,
    experiment:
      hypothesis +
      " Compare the current ad with one variant changing only " +
      change.toLowerCase() +
      ". Hold audience, placement, spend and offer constant. Check attribution delay before deciding.",
    success: primary
      ? "Compare " +
        primary +
        " with the control and target " +
        formatValue(primary, t[primary]) +
        ". Monitor CTR and result volume."
      : "Choose a measurable objective before launch.",
  };
}
