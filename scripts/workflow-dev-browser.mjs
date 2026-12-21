import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Serve the development build inside this browser only. The monitor remains
// untouched and all API requests go directly to its existing loopback origin.
const origin = "http://127.0.0.1:8765";
const base = "/psyche-monitoring/";
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const verify = process.argv.includes("--verify");
const screenshot = process.argv.includes("--screenshot");
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
    : { channel: "chrome" }),
  headless: verify || screenshot,
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.route("**/*", async route => {
  const url = new URL(route.request().url());
  if (["http://localhost:5678", "http://127.0.0.1:5678"].includes(url.origin)) return route.continue();
  if (url.origin !== origin) return route.abort();
  if (route.request().method() === "GET" && url.pathname.startsWith(base)) {
    const relative = url.pathname.slice(base.length) || "index.html";
    if (relative === "index.html" || /^assets\/[A-Za-z0-9_.-]+$/.test(relative)) {
      try {
        const body = await readFile(path.join(dist, relative));
        const contentType = relative.endsWith(".html") ? "text/html" : relative.endsWith(".js") ? "text/javascript" : relative.endsWith(".css") ? "text/css" : "application/octet-stream";
        return route.fulfill({ status: 200, contentType, body, headers: {
          "Content-Security-Policy": "default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          "Referrer-Policy": "no-referrer", "Cache-Control": "no-store",
        }});
      } catch { return route.abort(); }
    }
    return route.abort();
  }
  return route.continue();
});
const page = await context.newPage();
try {
  await page.goto(origin + base);
  await page.getByRole("button", { name: "Operations", exact: true }).click();
  await page.getByRole("table", { name: "Workflow control table" }).waitFor({ timeout: 30000 });
  if (screenshot) {
    process.stdout.write((await page.screenshot()).toString("base64"));
  } else if (verify) {
    const inventory = await page.evaluate(async () => {
      const session = await (await fetch("/api/session")).json();
      const state = await (await fetch("/api/direct/state", { headers: { Authorization: "Bearer " + session.token } })).json();
      return state.workflows.map(w => w.id);
    });
    const rows = page.getByRole("table", { name: "Workflow control table" }).locator("tbody tr:not(.control-group)");
    const rendered = await rows.count();
    if (rendered !== inventory.length) throw Error(`Inventory mismatch ${rendered}/${inventory.length}`);
    await page.getByRole("button", { name: "No Data", exact: true }).click();
    await page.getByRole("button", { name: "All", exact: true }).click();
    await rows.first().getByRole("button", { name: /./ }).first().click();
    await page.getByRole("dialog", { name: /Workflow inspector/ }).waitFor();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    console.log(`Verified ${rendered} of ${inventory.length} live workflows, filtering and inspector. No executions triggered.`);
  } else {
    console.log("Local development browser opened. Close the browser to stop the preview.");
    await new Promise(resolve => browser.on("disconnected", resolve));
  }
} finally { await browser.close(); }
