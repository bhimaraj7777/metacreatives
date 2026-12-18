import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    "-H",
    "127.0.0.1",
    "-p",
    "3034",
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      MCS_TEST_BUILD: "1",
      NEXT_PUBLIC_SUPABASE_URL: "https://isolation.invalid",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    },
    stdio: "inherit",
  },
);
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const p = await browser.newPage();
  p.on("pageerror", (e) => console.log(e.message));
  p.setDefaultTimeout(12000);
  let uid = "a",
    rows = [],
    name = "";
  let linked = [];
  let resent;
  await p.route("https://isolation.invalid/**", async (route) => {
    let req = route.request(),
      path = new URL(req.url()).pathname,
      body = req.postDataJSON?.bind(req);
    let headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,DELETE,PATCH,OPTIONS",
    };
    let send = (json) => route.fulfill({ headers, json });
    if (req.method() === "OPTIONS") return send({});
    if (path.endsWith("/resend")) {
      resent = body();
      return send({});
    }
    if (path.endsWith("/token")) {
      let { email } = body();
      uid = email[0];
      return send({
        access_token: "mock-token-" + uid,
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "refresh",
        user: {
          id: uid,
          email,
          app_metadata: {},
          user_metadata: {},
          aud: "authenticated",
        },
      });
    }
    if (path.endsWith("/logout")) return send({});
    if (path.endsWith("/meta-ads")) {
      let { action, hours } = body();
      if (action === "status")
        return send({ ready: true, connected: true, accounts: linked });
      if (action === "accounts")
        return send([{ id: "act_1", name: "Shop", currency: "USD" }]);
      if (action === "select")
        linked = [
          {
            account: "act_1",
            name: "Shop",
            currency: "USD",
            hours: 0,
            last_sync: new Date().toISOString(),
          },
        ];
      if (action === "schedule") linked[0].hours = hours;
      return send("OK");
    }
    if (path.endsWith("/meta_report"))
      return send([
        {
          id: "a",
          name: "MetaAd",
          currency: "USD",
          day: "2026-02-02",
          spend: 44,
          objective: "Purchase",
        },
      ]);
    if (path.endsWith("/workspaces")) {
      if (req.method() === "POST") name = body().name;
      return send(
        uid === "a" && name ? [{ id: "first", owner_id: uid, name }] : [],
      );
    }
    if (path.endsWith("/read_report")) return send(rows);
    if (path.endsWith("/replace_report")) {
      rows = body().payload.map((x) => ({ ...x, currency: body().unit }));
      return send(null);
    }
    return route.fulfill({ headers, status: 404, json: { message: path } });
  });
  for (let i = 0; i < 50; i++) {
    try {
      await p.goto("http://127.0.0.1:3034/#error=access_denied&error_code=otp_expired", { timeout: 60000 });
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  let click = (name) => p.getByRole("button", { name, exact: true }).click();
  async function login(email) {
    await p.getByLabel("Email", { exact: true }).fill(email);
    await p.getByLabel("Password", { exact: true }).fill("mock-password");
    await click("Sign in");
    await p.getByText(email, { exact: true }).waitFor();
  }
  p.on("dialog", (d) => d.accept());
  await p.getByText(/invalid or expired/).waitFor();
  assert.equal(new URL(p.url()).hash, "");
  await p.getByLabel("Email", { exact: true }).fill("a@example.org");
  await click("Resend confirmation email");
  await p.getByText(/check your inbox/).waitFor();
  assert.equal(resent.type, "signup");
  assert.equal(resent.email, "a@example.org");
  assert.equal(await p.getByText("Continue with Google").count(), 0);
  await login("a@example.org");
  await p.getByPlaceholder("Workspace name").fill("Private A");
  await click("Create workspace");
  await click("Meta Ads");
  await click("Refresh accounts");
  await click("Add & sync");
  await p.getByLabel("Sync frequency for Shop").selectOption("6");
  await click("View report");
  assert.equal(linked[0].hours, 6);
  await p.getByText("MetaAd", { exact: true }).first().waitFor();
  await click("Private A · Owner");
  await click("Open");
  await p.locator("[type=file]").setInputFiles({
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("id,day,spend,name\nA,2026-02-02,321,PrivateAd"),
  });
  await click("Import report");
  await p.getByText("PrivateAd", { exact: true }).first().waitFor();
  assert.equal(rows.length, 1);
  await click("Private A · Owner");
  await click("Sign out");
  await login("b@example.org");
  await p
    .getByRole("button", { name: "Refresh" })
    .waitFor({ state: "visible" });
  assert.equal(await p.getByText("Private A").count(), 0);
  assert.equal(
    await p.evaluate(() => JSON.stringify(localStorage).includes("PrivateAd")),
    false,
  );
  await click("Sign out");
  await login("a@example.org");
  await click("Open");
  await p.getByText("PrivateAd", { exact: true }).first().waitFor();
  console.log("Mock auth browser flow passed");
} finally {
  await browser?.close();
  server.kill();
}
