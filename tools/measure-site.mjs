// What a page weighs, whether it moves smoothly, and what it looks like.
//
//   node tools/measure-site.mjs home,themes --view=d,m --out=/tmp/shots [--base=http://localhost:4173] [--full]
//
// For each page and view (d = 1440x900, m = 390x844, t = 820x1180): the KB
// before any scrolling and after a full scroll, layout shift, the largest
// paint, frame times while scrolling on a CPU slowed four times, anything
// wider than the screen, animations running, and console errors. A picture of
// the first screen is always saved; --full saves the whole page too. The
// browser is borrowed from the app's node_modules (MAK_APP). It gives up after
// 55 seconds, so ask for a few pages at a time and run several side by side.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const APP = process.env.MAK_APP || join(homedir(), "Developer/Makullveny");
const { chromium } = createRequire(join(APP, "package.json"))("playwright-core");
const flag = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || "").split("=").slice(1).join("=") || d;
const OUT = flag("out", "/tmp/makullveny-shots");
const BASE = flag("base", "http://localhost:4173");
const FULL = process.argv.includes("--full");
const PAGES = {
  home: "/", features: "/features/", themes: "/themes/", updates: "/updates/", account: "/account/",
  support: "/support/", privacy: "/privacy/", terms: "/terms/", community: "/community-guidelines/",
  guide: "/guide/?demo=1", room: "/room/?demo=1", roomin: "/room/?demo=1&view=room", roomend: "/room/?demo=1&view=end",
  read: "/read/", u: "/u/", profile: "/profile/", g: "/g/", t: "/t/#ABC234", i: "/i/#ABC234", team: "/team/",
  school: "/school/", auth: "/auth/", open: "/open/", checkout: "/checkout/", pay: "/pay/", nf: "/nope"
};
const VIEWS = { d: [1440, 900, 1], m: [390, 844, 2], t: [820, 1180, 1] };
const wanted = (process.argv[2] || "home").split(",");
mkdirSync(OUT, { recursive: true });
setTimeout(() => { console.log("DEADLINE"); process.exit(1); }, 55000);

const cap = (p, ms, v) => Promise.race([p, new Promise((r) => setTimeout(() => r(v), ms))]);
const browser = await chromium.launch();
for (const name of wanted) for (const view of flag("view", "d,m").split(",")) {
  const [width, height, deviceScaleFactor] = VIEWS[view];
  const phone = view !== "d";
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  const errors = new Set(), sizes = {}, urls = {};
  const note = (t) => { if (!/frame-ancestors/.test(t)) errors.add(t.slice(0, 160)); };
  page.on("console", (m) => m.type() === "error" && note(m.text()));
  page.on("pageerror", (e) => note("ERR " + e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  cdp.on("Network.responseReceived", (e) => { urls[e.requestId] = e.response.url; });
  cdp.on("Network.loadingFinished", (e) => { sizes[urls[e.requestId]] = e.encodedDataLength; });
  const kb = () => Math.round(Object.values(sizes).reduce((a, b) => a + b, 0) / 1024);
  await page.addInitScript(() => {
    window.__cls = 0; window.__lcp = null;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => { const e = l.getEntries().at(-1); window.__lcp = Math.round(e.startTime) + "ms " + (e.element?.tagName || "") + "." + (e.element?.className || "") + " " + (e.url || "").split("/").pop(); }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  await page.goto(BASE + (PAGES[name] || name), { waitUntil: "load", timeout: 12000 }).catch((e) => note("GOTO " + e.message));
  await page.waitForTimeout(1200);
  const first = kb();
  await page.screenshot({ path: `${OUT}/${name}-${view}-fold.png`, scale: "css" }).catch(() => {});
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const run = await cap(page.evaluate(async () => {
    const d = []; let last = performance.now(), on = true;
    (function f() { const t = performance.now(); d.push(t - last); last = t; if (on) requestAnimationFrame(f); })();
    const H = document.documentElement.scrollHeight, t0 = performance.now(), dur = Math.min(3500, Math.max(900, H / 2));
    await new Promise((done) => (function s() { const k = Math.min(1, (performance.now() - t0) / dur); scrollTo({ top: k * (H - innerHeight), behavior: "instant" }); k < 1 ? requestAnimationFrame(s) : done(); })());
    on = false; d.shift(); d.sort((a, b) => a - b);
    const hidden = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/hidden|clip|auto|scroll/.test(getComputedStyle(p).overflowX) && p !== document.body && p.getBoundingClientRect().right <= innerWidth + 1) return true; return false; };
    const wide = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && getComputedStyle(e).visibility !== "hidden" && !e.closest("[aria-hidden=true],.lamp,.ov") && !hidden(e); }).slice(0, 5).map((e) => e.tagName + "." + String(e.className).slice(0, 30));
    return { height: H, median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), slow: d.filter((x) => x > 34).length + "/" + d.length, shift: +window.__cls.toFixed(3), lcp: window.__lcp, moving: document.getAnimations().filter((a) => a.playState === "running").length, nodes: document.querySelectorAll("*").length, wide };
  }), 9000, { timedOut: true });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await page.waitForTimeout(700);
  if (FULL) await page.screenshot({ path: `${OUT}/${name}-${view}-full.jpg`, type: "jpeg", quality: 72, fullPage: true, scale: "css", timeout: 9000 }).catch(() => note("full picture failed"));
  const heavy = Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([u, s]) => u.split("/").slice(-2).join("/").slice(0, 50) + " " + Math.round(s / 1024));
  console.log(JSON.stringify({ page: `${name}-${view}`, firstKB: first, allKB: kb(), requests: Object.keys(sizes).length, ...run, errors: [...errors], heavy }));
  await cap(ctx.close(), 2000);
}
await cap(browser.close(), 2000);
process.exit(0);
