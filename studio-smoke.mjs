import { chromium } from "playwright";
import assert from "node:assert/strict";
import { buildRequest } from "./ai/model.mjs";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1400, height: 890 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.goto(process.env.TEST_URL || "http://127.0.0.1:3041");
  await click("Explore demo");
  await click("AI Insights");
  await page.getByText("Measured performance").waitFor();
  await page.getByLabel("Product or service").fill("Dog harness");
  await page.getByLabel("Creative tags").fill("UGC, Demo");
  await click("Build local brief");
  let dl = page.waitForEvent("download");
  await click("Download brief");
  assert.equal((await dl).suggestedFilename(), "creative-brief.txt");
  await page.screenshot({ path: "../work/studio.png" });
  await click("Compare patterns & budgets");
  await page.getByText("Patterns by tag and format").waitFor();
  assert.equal(
    await page.getByLabel("Product or service").inputValue(),
    "Dog harness",
  );
  await page.setViewportSize({ width: 390, height: 850 });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
  assert.deepEqual(errors, []);
  console.log("Local brief, download, strategy and mobile passed");
  const p = await browser.newPage();
  p.setDefaultTimeout(10000);
  let called = 0;
  await p.route("https://*.supabase.co/**", async (route) => {
    const q = route.request(),
      path = new URL(q.url()).pathname;
    const send = (json) =>
      route.fulfill({
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "POST,GET,OPTIONS",
        },
        json,
      });
    if (q.method() === "OPTIONS") return send({});
    if (path.endsWith("/token"))
      return send({
        access_token: "mock",
        refresh_token: "mock",
        expires_in: 3600,
        token_type: "bearer",
        user: {
          id: "a",
          email: "test@example.invalid",
          app_metadata: {},
          user_metadata: {},
        },
      });
    if (path.endsWith("/workspaces"))
      return send([{ id: "w", owner_id: "a", name: "Test" }]);
    if (path.endsWith("/read_report"))
      return send([
        {
          id: "a",
          day: "2026-02-01",
          spend: 123,
          currency: "USD",
          name: "test",
          objective: "Purchase",
        },
      ]);
    if (path.endsWith("/creative-analysis")) {
      let body = q.postDataJSON();
      if (body.action === "status") return send({ ready: true });
      called++;
      assert.equal(body.images.length, 1);
      assert.equal(body.consent, true);
      let shape = buildRequest({}, [], "x").text.format.schema.properties;
      return send({
        model: "mock",
        plan: Object.fromEntries(
          Object.entries(shape).map(([k, v]) => [
            k,
            v.minItems ? Array(v.minItems).fill("item") : "text",
          ]),
        ),
      });
    }
    return send({});
  });
  await p.goto(process.env.TEST_URL || "http://127.0.0.1:3041");
  await p.getByLabel("Email", { exact: true }).fill("test@example.invalid");
  await p.getByLabel("Password", { exact: true }).fill("mock-password");
  let hit = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await hit("Sign in");
  await hit("Open");
  await hit("AI Insights");
  await p
    .getByLabel("Optional image or video")
    .setInputFiles("../work/studio.png");
  await p.getByAltText("Sample 1").waitFor();
  assert.equal(called, 0);
  await p.getByRole("checkbox").check();
  await hit("Generate AI analysis");
  await p.getByText("AI hypotheses · mock").waitFor();
  await hit("Apply suggested tags");
  assert.equal(await p.getByLabel("Creative tags").inputValue(), "item");
  assert.equal(called, 1);
  await p
    .getByLabel("Optional image or video")
    .setInputFiles("studio-sample.webm");
  await p.getByAltText("Sample 3").waitFor();
  assert.equal(await p.getByRole("checkbox").isChecked(), false);
  assert.equal(called, 1);
  console.log("Three video previews and consent reset passed");
  console.log(
    "Mock AI access, media consent, structured rendering and tagging passed",
  );
} finally {
  await browser.close();
}
