import test from "node:test";
import assert from "node:assert/strict";
import { metrics, analyze, date, dedupe, demo } from "./engine.mjs";
const r = {
  objective: "Purchase",
  day: "2026-01-01",
  spend: 200,
  impressions: 2000,
  clicks: 40,
  purchases: 4,
  revenue: 800,
  reach: 1000,
};
const rows = Array.from({ length: 7 }, (_, i) => ({
  ...r,
  day: date(i, r.day),
}));
test("weighted totals", () =>
  assert.equal(metrics([r, { ...r, spend: 600 }]).ROAS, 2));
test("missing", () => assert.equal(metrics([{}, r]).CTR, undefined));
test("zero denominator", () =>
  assert.equal(metrics([{ ...r, purchases: 0 }]).CPA, undefined));
test("reach", () => assert.equal(metrics(rows).Frequency, undefined));
test("hold eligibility", () =>
  assert.equal(
    metrics([{ duration: 14, three: 20, fifteen: 5 }]).Hold,
    undefined,
  ));
test("low spend", () => assert.equal(analyze([r]).status, "Testing"));
test("weights", () =>
  assert.equal(
    Math.round(analyze(rows).parts.reduce((s, x) => s + x.weight, 0)),
    100,
  ));
test("fatigue", () =>
  assert.equal(
    analyze(
      rows.map((x) => ({ ...x, clicks: 20, revenue: 300 })),
      rows,
    ).fatigue,
    "Risk",
  ));
test("no outcome", () =>
  assert.equal(analyze([{ ...r, revenue: null }]).score, undefined));
test("duplicate", () => assert.equal(dedupe([...rows, ...rows]).length, 7));
test("calendar", () => assert.equal(date(-1, "2024-03-01"), "2024-02-29"));
test("demo", () => assert.equal(new Set(demo().map((r) => r.id)).size, 60));
