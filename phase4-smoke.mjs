import { chromium } from "playwright";
import { previewPlans } from "./operations/report.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1390, height: 900 } });
  p.setDefaultTimeout(7000);
  let errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  let hit = (x) =>
    p.getByRole("button", { name: x, exact: true }).first().click();
  const url = "http://127.0.0.1:3040";
  await p.goto(url);
  await hit("Explore demo");
  await hit("Reports");
  await p.getByLabel("Agency name").fill("North Coast");
  await p.getByLabel("Client name").fill("Test Client");
  await p.getByLabel("Report notes").fill("Check conversion delay");
  let frame = p.frameLocator('iframe[title="Branded report"]');
  await frame.getByText("Check conversion delay").waitFor();
  let dl = p.waitForEvent("download");
  await hit("HTML");
  assert.ok((await dl).suggestedFilename().endsWith("html"));
  await p.screenshot({ path: "../work/phase4.png" });
  await hit("Plans & Team");
  await p.getByText("Pro", { exact: true }).waitFor();
  await hit("Scheduled Reports");
  assert.ok(
    await p.getByRole("button", { name: "Create schedule" }).isDisabled(),
  );
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  console.log("Demo branding, download, plan preview and mobile passed");
  await p.setViewportSize({ width: 1390, height: 900 });
  let jobs = [],
    brand = null;
  await p.route("https://*.supabase.co/**", async (route) => {
    const r = route.request(),
      path = new URL(r.url()).pathname.split("/").pop();
    const send = (json) =>
      route.fulfill({
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "POST,GET,OPTIONS",
        },
        json,
      });
    if (r.method() === "OPTIONS") return send({});
    if (path === "token")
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
    if (path === "workspaces")
      return send([{ id: "w", owner_id: "a", name: "Test" }]);
    if (path === "read_report")
      return send([
        {
          id: "ad",
          day: "2026-02-01",
          spend: 123,
          currency: "USD",
          name: "test",
          objective: "Purchase",
        },
      ]);
    if (path === "report_brand")
      return send(brand ? [{ settings: brand }] : []);
    if (path === "save_report_brand") {
      brand = r.postDataJSON().b;
      return send(null);
    }
    if (path === "plan_usage")
      return send({
        plan: previewPlans[0],
        seats: 1,
        accounts: 0,
        schedules: jobs.length,
        import_rows: 1,
        ai: 0,
      });
    if (path === "plan_catalog") return send(previewPlans);
    if (path === "service_pulse")
      return send({
        worker_at: new Date().toISOString(),
        database_at: new Date().toISOString(),
        error_count: 0,
      });
    if (path === "report_schedules") return send(jobs);
    if (path === "operations") {
      const body = r.postDataJSON();
      if (body.action === "schedule")
        jobs = [
          {
            ...body,
            id: "j",
            next_at: new Date().toISOString(),
            enabled: true,
          },
        ];
      if (body.action === "pause") jobs[0].enabled = false;
      if (body.action === "resume") jobs[0].enabled = true;
      if (body.action === "remove") jobs = [];
      return send({ billing: false, email: false });
    }
    return send([]);
  });
  await p.reload();
  await p.getByLabel("Email", { exact: true }).fill("test@example.invalid");
  await p.getByLabel("Password", { exact: true }).fill("mock-password");
  await hit("Sign in");
  await hit("Open");
  await hit("Reports");
  await p.getByLabel("Agency name").fill("Acme");
  await hit("Save workspace branding");
  await p.getByText(/Workspace branding saved/).waitFor();
  assert.equal(brand.agency, "Acme");
  await hit("Scheduled Reports");
  await p.getByLabel("Frequency").selectOption("monthly");
  await hit("Create schedule");
  await hit("Pause");
  await hit("Resume");
  p.on("dialog", (d) => d.accept());
  await hit("Remove");
  await p.getByText("No schedules yet.").waitFor();
  await hit("Monitoring");
  await p.getByText("Healthy").first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Mock owner save, schedule, pause, resume, removal and monitoring passed",
  );
} finally {
  await browser.close();
}
