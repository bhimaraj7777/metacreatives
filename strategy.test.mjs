import assert from "node:assert/strict";
import test from "node:test";
import { targets } from "./engine.mjs";
import { review, patterns, brief, evidence, opportunity } from "./strategy.mjs";
test("pattern screening blocks overlapping and immature groups", () => {
  const list = Array.from({ length: 6 }, (_, id) => ({
    id,
    confidence: "High",
    score: 75,
  }));
  const a = {
    objective: "Purchase",
    value: 2,
    ids: [0, 1, 2],
    count: 3,
    results: 8,
  };
  const b = { ...a, ids: [3, 4, 5], value: 4 };
  assert.equal(opportunity([a, b], list, "Purchase").a.value, 4);
  assert.equal(
    opportunity([a, { ...b, ids: [2, 3, 4] }], list, "Purchase"),
    undefined,
  );
  list[0].confidence = "Low";
  assert.equal(opportunity([a, b], list, "Purchase"), undefined);
});
import { buildRequest, extract, sections } from "./ai/model.mjs";
const ad = {
  id: "a",
  objective: "Purchase",
  status: "Scale review",
  results: 5,
  ROAS: 2,
  spend: 100,
  revenue: 200,
  tags: "UGC, ugc",
  name: "private",
  notes: "private",
  src: "private",
};
test("below-target ROAS prevents a scale recommendation", () =>
  assert.equal(review(ad, targets).status, "Optimise"));
test("zero results trigger tracking review", () =>
  assert.equal(
    review({ ...ad, results: 0 }, targets).status,
    "Check conversion tracking",
  ));
test("preserve testing status for small samples", () =>
  assert.equal(
    review({ ...ad, status: "Testing", results: 0 }, targets).status,
    "Testing",
  ));
test("tag groups use weighted ratios and distinct ads per objective", () => {
  let groups = patterns([
    ad,
    { ...ad, id: "b", spend: 300, revenue: 300 },
    { ...ad, id: "c", objective: "Lead" },
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].count, 2);
  assert.equal(groups[0].value, 1.25);
  assert.equal(groups[0].results, 10);
});
test("local brief uses custom audience and offer", () => {
  let b = brief(ad, targets, {
    product: "Soap",
    audience: "Parents",
    message: "Launch week",
    ratio: "4:5",
  });
  assert.equal(b.audience, "Parents");
  assert.equal(b.overlays[1], "Launch week");
  assert.equal(b.hooks.length, 5);
  assert.equal(b.concepts.length, 3);
});
test("evidence excludes unrelated private fields", () =>
  assert.ok(
    !JSON.stringify(evidence(ad, targets, ad, {}, "USD")).includes("private"),
  ));
test("inline images only, max three", () => {
  assert.throws(() => buildRequest({}, ["https://example.com"], "test"));
  assert.throws(() =>
    buildRequest({}, Array(4).fill("data:image/jpeg;base64,QQ=="), "test"),
  );
  const req = buildRequest({}, ["data:image/jpeg;base64,QQ=="], "test");
  assert.equal(req.input[0].content.length, 2);
  assert.equal(req.store, false);
  assert.equal(req.text.format.strict, true);
});
test("reject incomplete or malformed AI output", () => {
  assert.throws(() => extract({ status: "incomplete" }));
  assert.throws(() =>
    extract({
      status: "completed",
      output: [{ content: [{ type: "output_text", text: "{}" }] }],
    }),
  );
  let shape = buildRequest({}, [], "x").text.format.schema.properties;
  let data = Object.fromEntries(
    Object.keys(sections).map((k) => [
      k,
      shape[k].minItems ? Array(shape[k].minItems).fill("item") : "text",
    ]),
  );
  assert.deepEqual(
    extract({
      status: "completed",
      output: [
        { content: [{ type: "output_text", text: JSON.stringify(data) }] },
      ],
    }),
    data,
  );
});
