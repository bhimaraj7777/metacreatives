import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome", args: ["--disable-gpu"] });
try {
  let p = await b.newPage({ viewport: { width: 1366, height: 850 } });
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => console.error(e.message));
  await p.goto(process.env.TEST_URL || "http://127.0.0.1:3041", {
    timeout: 90000,
  });
  let click = (x) => p.getByText(x, { exact: true }).first().click();
  await p
    .locator(".kpis")
    .or(p.getByText("Explore demo", { exact: true }))
    .first()
    .waitFor();
  if (await p.getByText("Explore demo", { exact: true }).count())
    await click("Explore demo");
  await p.waitForSelector(".kpis");
  await p.waitForTimeout(800);
  await p.screenshot({ path: "../work/home.png" });
  await click("Creative Analytics");
  await p.locator(".grid .link").first().click();
  await click("Close");
  await click("Comparison");
  for (let i of [0, 1]) await p.locator("section button").nth(i).click();
  await p.waitForSelector("table");
  await click("Data Import");
  await p.locator("[type=file]").setInputFiles({
    name: "ads.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Ad ID,Day,Amount spent (INR),Purchases,Impressions,Purchase Conversion Value\nA,2026-01-02,100,4,1000,500",
    ),
  });
  await click("Import report");
  await p.getByText("₹100").first().waitFor();
  await click("View report");
  let download = p.waitForEvent("download");
  await click("Excel");
  console.log((await download).suggestedFilename());
  await p.pdf({ path: "../work/report.pdf" });
  await click("Data Import");
  const write = (await import("write-excel-file/node")).default;
  const w = write([
    ["Ad ID", "Day", "Amount spent (USD)"],
    ["B", "2026-01-03", 321],
  ]);
  await p
    .locator("[type=file]")
    .setInputFiles({
      name: "ads.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: await w.toBuffer(),
    });
  await p.locator("section select").nth(1).selectOption("USD");
  await click("Import report");
  await p.getByText("$321").first().waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  if (!(await p.getByText(/Exit demo/).count())) await p.reload();
  await p.waitForSelector(".kpis");
  console.log(
    "mobile width",
    await p.evaluate(() => document.body.scrollWidth),
  );
} finally {
  await b.close();
}
