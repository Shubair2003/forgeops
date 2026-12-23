// Takes the README screenshots (docs/images) in light and dark, from an EMPTY demo
// database so no personal data appears. Start a server on one first:
//
//   FORGEOPS_DATA_DIR=.e2e/shots npx next start -H 127.0.0.1 -p 3200
//   node scripts/screenshots.mjs
//
// Needs a production build (npm run build) and Google Chrome.
import { chromium } from "@playwright/test";

const base = process.env.SHOTS_URL ?? "http://127.0.0.1:3200";
const out = new URL("../docs/images/", import.meta.url).pathname;
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

// A believable starting point: the welcome step filled in and one skill under way.
await page.goto(base + "/setup");
if (await page.getByRole("button", { name: "Start learning" }).count()) {
  await page.getByLabel("Role you are working towards").fill("DevOps Engineer");
  await page.getByRole("button", { name: "Start learning" }).click();
  await page.waitForURL(/\/learning$/);
  await page.goto(base + "/learning/linux-filesystem-permissions");
  await page.getByRole("button", { name: "Start this skill" }).click();
  await page.getByRole("button", { name: /go to practice/ }).waitFor();
  await page.getByLabel(/Read: The Linux Command Line/).check();
  await page.waitForTimeout(600);
}

const shots = [
  ["command-centre", "/"],
  ["learning", "/learning"],
  ["skill", "/learning/linux-filesystem-permissions"],
  ["lab", "/labs/linux-users-permissions"],
];
for (const theme of ["dark", "light"]) {
  await ctx.addCookies([{ name: "theme", value: theme, url: base }]);
  for (const [name, path] of shots) {
    await page.goto(base + path);
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${out}${name}-${theme}.png` });
  }
  await page.goto(base + "/workbench/dockerfile");
  await page.getByRole("button", { name: "Load a sample with problems" }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}workbench-${theme}.png` });
}
await browser.close();
console.log(`Screenshots written to ${out}`);
