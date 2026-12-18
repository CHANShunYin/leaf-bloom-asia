import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
const siteDir = path.resolve("site");
const mode = process.argv[2] || "all";
const browser = await chromium.launch({ headless: true, executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
const page = await browser.newPage();
page.on("console", (m) => console.log("CONSOLE", m.type(), m.text()));
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.route("**/*", async (route) => {
  const url = route.request().url();
  if (!url.startsWith("http://127.0.0.1:8765/")) return route.abort();
  const pathname = decodeURIComponent(new URL(url).pathname).replace(/^\/+/, "") || "index.html";
  const file = path.resolve(siteDir, pathname);
  let body = await fs.readFile(file);
  if (pathname === "index.html") {
    let html = body.toString("utf8");
    if (mode === "no-app") html = html.replace(/<script src="app\.js[^>]*><\/script>/, "");
    if (mode === "no-docs") html = html.replace(/<script src="project-docs\.js[^>]*><\/script>/, "");
    if (mode === "no-asia") html = html.replace(/<script src="asia-map\.js[^>]*><\/script>/, "");
    body = Buffer.from(html);
  }
  const ext = path.extname(file).slice(1);
  const type = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml" }[ext] || "application/octet-stream";
  return route.fulfill({ status: 200, contentType: type, body });
});
console.log("goto mode", mode, Date.now());
await page.goto(`http://127.0.0.1:8765/index.html?mode=${mode}`, { timeout: 15000, waitUntil: "domcontentloaded" });
console.log("loaded", Date.now(), await page.title());
await browser.close();
