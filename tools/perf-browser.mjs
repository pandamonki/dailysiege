#!/usr/bin/env node
// Browser performance & mobile layout regression check (Playwright).
// Guards against canvas resize/green-flash storms (v1.42.8), uncapped DPR (v1.42.6), and mobile HUD overlaps (v1.42.3).
// Requires `npm run build` first. Usage: node tools/perf-browser.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST = path.join(ROOT, "dist");
if (!fs.existsSync(DIST)) {
  console.error("dist/ not found — run `npm run build` first.");
  process.exit(1);
}

const MIME = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const fp = path.join(DIST, urlPath === "/" ? "index.html" : urlPath);
  if (!fp.startsWith(DIST) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(fp)] || "application/octet-stream" });
  fs.createReadStream(fp).pipe(res);
});

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/`;

const executablePath = process.env.PW_EXECUTABLE || undefined;
const browser = await chromium.launch({ headless: true, executablePath });
let failed = false;

async function checkViewport(label, viewport, deviceScaleFactor = 2) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);

  // Enter local practice board directly to measure idle planning + HUD geometry
  const metrics = await page.evaluate(async () => {
    if (typeof enterPractice === "function") {
      try {
        PRACTICE_PICKED = true;
        sheet = null;
        if (typeof render === "function") render();
      } catch { /* ignore practice init errors */ }
    }
    const cv = document.getElementById("cv");
    let widthWrites = 0;
    if (cv) {
      const desc = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "width");
      Object.defineProperty(cv, "width", {
        get() { return desc.get.call(this); },
        set(v) { widthWrites++; desc.set.call(this, v); },
        configurable: true,
      });
    }
    // Sample rAF frame intervals for ~700ms while idle
    const deltas = [];
    let prev = performance.now();
    await new Promise(resolve => {
      const start = prev;
      function tick(now) {
        deltas.push(now - prev);
        prev = now;
        if (now - start >= 700) resolve();
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
    const dprVal = typeof dpr !== "undefined" ? dpr : window.devicePixelRatio;
    const cmds = document.getElementById("commands")?.getBoundingClientRect();
    const tray = document.getElementById("tray")?.getBoundingClientRect();
    const overlap = !!(cmds && tray && tray.height > 0 && cmds.height > 0 && tray.bottom > cmds.top + 2 && tray.top < cmds.bottom - 2);
    return { widthWrites, dprVal, samples: deltas.length, maxDelta: Math.max(0, ...deltas), overlap };
  });

  const ok = errors.length === 0 && metrics.widthWrites <= 2 && metrics.dprVal <= 2 && !metrics.overlap;
  console.log(`[${label}] ${ok ? "PASS" : "FAIL"} | dpr=${metrics.dprVal} | idleCanvasResizes=${metrics.widthWrites} | overlap=${metrics.overlap} | errors=${errors.length}`);
  if (!ok) {
    failed = true;
    if (errors.length) console.error("  errors:", errors);
  }
  await ctx.close();
}

try {
  await checkViewport("desktop 1280x800", { width: 1280, height: 800 }, 2);
  await checkViewport("mobile 375x667 @3x", { width: 375, height: 667 }, 3);
} finally {
  await browser.close();
  server.close();
}

if (failed) process.exit(1);
