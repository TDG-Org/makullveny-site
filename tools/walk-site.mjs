/* WALK THE SITE AS EVERY VISITOR (2026-12-07, after the owner found the hero
   Download landing on the iPhone card and the Download button opening GitHub
   when the API read failed -- "you should be finding them, not me").

     node tools/walk-site.mjs                 every page, every visitor, every mode
     node tools/walk-site.mjs --pages index,support --visitors mac,iphone --modes on,nogithub,off
     node tools/walk-site.mjs --live          also GET each page from www.makullveny.com and compare to this checkout

   Serves this checkout on 127.0.0.1 and opens it in Playwright's WebKit (the
   app repo's node_modules/playwright-core: set MAK_APP to an app checkout,
   default ../Makullveny next to this repo's main checkout) as a Mac, a Windows
   PC, a Linux PC, an iPhone, an Android phone and an iPad; with scripts on,
   with api.github.com blocked, and with scripts off. On each page it presses
   EVERY link, button and summary and records where each one goes. Anything
   off this machine is never fetched: it is answered with an empty page and
   only its address is kept.

   FLAGS: GITHUB (lands on github.com where one of our pages or a direct file
   was meant), WRONGFILE (a download for another system), ANCHOR (an in-page
   link to an id that is not there, or whose target ends under the top bar),
   DEAD (404 for one of our files, or an href="#"), NEWTAB (target=_blank to
   one of our own pages), NOOP (a button that changes nothing), MOVE (hover or
   press moves a control > 2 px), OVERFLOW (the page scrolls sideways, or text
   is cut by its box) at 390, 768 and 1440 wide. Prints a table; exits 1 on
   any flag not in KNOWN (each with why). Writes build-output-free: nothing
   is written unless --out <dir> is given (report.json there). */
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { extname, join, resolve, dirname, normalize, sep } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const val = (n, f) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : f; };
function findApp() {
  const tries = [process.env.MAK_APP, resolve(root, "../Makullveny"), resolve(root, "../../../../Makullveny"), "/Users/nate/Developer/Makullveny"].filter(Boolean);
  return tries.find((p) => existsSync(join(p, "node_modules/playwright-core")));
}
const appRoot = findApp();
if (!appRoot) { console.error("No playwright-core: set MAK_APP to a Makullveny app checkout."); process.exit(2); }
const { webkit } = createRequire(join(appRoot, "package.json"))("playwright-core");

const PAGES = {
  index: "/", features: "/features/", themes: "/themes/", updates: "/updates/", support: "/support/", account: "/account/",
  privacy: "/privacy/", terms: "/terms/", guidelines: "/community-guidelines/", school: "/school/",
  room: "/room/?demo=1", i: "/i/#ABCD2345", t: "/t/", g: "/g/", open: "/open/", team: "/team/", profile: "/profile/", u: "/u/", read: "/read/", checkout: "/checkout/", auth: "/auth/", notfound: "/no-such-page/",
};
const MAC_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const VISITORS = {
  mac: { userAgent: MAC_UA, viewport: { width: 1440, height: 900 }, os: "mac" },
  windows: { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", viewport: { width: 1440, height: 900 }, os: "windows" },
  linux: { userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", viewport: { width: 1280, height: 800 }, os: "linux" },
  iphone: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, os: "iphone" },
  android: { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36", viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.6, os: "android" },
  // iPadOS 13+ Safari says "Macintosh" -- the site has to tell it apart by touch points
  ipad: { userAgent: MAC_UA, viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, os: "ipad" },
};
const MODES = ["on", "nogithub", "off"];

/* Looked at and kept, each with why: [flag, regex on "page|visitor|mode|label|href", why]. */
const KNOWN = [
  ["GITHUB", /"?Every build and its notes|releases$/, "the download card's \"Stuck?\" line: every build file is on the releases page by design (the notes are also at /updates/)"],
];

// ---------------------------------------------------------------- server
const types = { ".css": "text/css", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".woff2": "font/woff2", ".mp4": "video/mp4", ".webm": "video/webm", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".xml": "application/xml", ".ico": "image/x-icon" };
function localFile(urlPath) {
  const p = decodeURIComponent(urlPath.split("?")[0].split("#")[0]);
  const abs = normalize(join(root, p));
  if (!abs.startsWith(root)) return null;
  if (existsSync(abs) && statSync(abs).isFile()) return abs;
  if (existsSync(join(abs, "index.html"))) return join(abs, "index.html");
  return null;
}
const server = createServer((req, res) => {
  const f = localFile(req.url);
  if (!f) { // GitHub Pages serves 404.html for anything missing
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    createReadStream(join(root, "404.html")).pipe(res);
    return;
  }
  res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" });
  createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

// ---------------------------------------------------------------- in page
function controlsInPage() {
  const SEL = 'a[href], button, [role="button"], summary, input[type="submit"]';
  const vis = (x) => { if (!x.getClientRects().length) return false; for (let n = x; n; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === "none" || c.visibility === "hidden") return false; } const r = x.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  const out = [];
  document.querySelectorAll(SEL).forEach((x, i) => {
    if (!vis(x)) return;
    x.setAttribute("data-walk", String(i));
    const r = x.getBoundingClientRect();
    out.push({ id: String(i), tag: x.tagName.toLowerCase(), label: (x.getAttribute("aria-label") || x.textContent || x.value || "").trim().replace(/\s+/g, " ").slice(0, 50), href: x.getAttribute("href"), abs: x.href || null, target: x.getAttribute("target"), download: x.hasAttribute("download"), current: ["aria-current", "aria-pressed", "aria-selected"].some((a) => x.getAttribute(a) && x.getAttribute(a) !== "false") || /\b(is-active|is-on|is-current)\b/.test(x.className) || x.getAttribute("data-on") === "true", attrs: [...x.attributes].map((a) => a.name).join(" "), x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
  });
  return out;
}
function overflowInPage() {
  const found = [];
  const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) {
    // who sticks out
    let worst = null;
    for (const x of document.body.querySelectorAll("*")) { const r = x.getBoundingClientRect(); if (r.right > W + 1 && r.width > 0 && getComputedStyle(x).position !== "fixed") { if (!worst || r.right > worst.r) worst = { r: r.right, what: `${x.tagName.toLowerCase()}${x.id ? "#" + x.id : ""}${[...x.classList].slice(0, 2).map((c) => "." + c).join("")}` }; } }
    found.push({ flag: "OVERFLOW", what: `page scrolls sideways: ${document.documentElement.scrollWidth} > ${W}${worst ? ` (${worst.what} reaches ${Math.round(worst.r)})` : ""}` });
  }
  for (const x of document.body.querySelectorAll("h1,h2,h3,h4,p,a,button,span,li,strong,small,label")) {
    if (!x.getClientRects().length || !x.textContent.trim() || x.children.length > 3) continue;
    const c = getComputedStyle(x);
    if (c.visibility === "hidden" || c.display === "none") continue;
    const cut = (c.overflowX === "hidden" || c.overflow === "hidden" || c.textOverflow === "ellipsis") && x.scrollWidth > x.clientWidth + 2 && x.clientWidth > 0;
    const clampCut = c.webkitLineClamp && c.webkitLineClamp !== "none" && x.scrollHeight > x.clientHeight + 2;
    if (cut || clampCut) found.push({ flag: "OVERFLOW", what: `text cut: "${x.textContent.trim().slice(0, 40)}" (${x.tagName.toLowerCase()}${[...x.classList].slice(0, 2).map((k) => "." + k).join("")}) ${x.scrollWidth}>${x.clientWidth}` });
  }
  return found.slice(0, 12);
}

// ---------------------------------------------------------------- walk
const isOurs = (u) => { try { const x = new URL(u); return x.origin === ORIGIN || /(^|\.)makullveny\.com$/.test(x.hostname); } catch { return false; } };
const fileKind = (u) => (/\.dmg(\?|$)/i.test(u) ? "mac" : /\.exe(\?|$)/i.test(u) ? "windows" : /\.(AppImage|deb|rpm)(\?|$)/i.test(u) ? "linux" : /apps\.apple\.com/.test(u) ? "iphone" : null);

async function walk(browser, pageKey, visitorKey, mode) {
  const v = VISITORS[visitorKey];
  const ctx = await browser.newContext({ userAgent: v.userAgent, viewport: v.viewport, isMobile: v.isMobile, hasTouch: v.hasTouch, deviceScaleFactor: v.deviceScaleFactor || 1, javaScriptEnabled: mode !== "off" });
  if (visitorKey === "ipad") await ctx.addInitScript(() => { Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 }); });
  const outside = [];
  await ctx.route("**/*", (route) => {
    const u = route.request().url();
    if (u.startsWith(ORIGIN)) return route.continue();
    outside.push(u);
    if (mode === "nogithub" && /api\.github\.com/.test(u)) return route.abort("failed");
    if (/api\.github\.com\/repos\/[^/]+\/[^/]+\/releases/.test(u)) {
      // answer like GitHub does with the release download.js already knows
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(knownRelease()) });
    }
    if (route.request().resourceType() === "document") return route.fulfill({ status: 200, contentType: "text/html", body: "<title>outside</title>outside" });
    return route.fulfill({ status: 204, body: "" });
  });
  const page = await ctx.newPage();
  const rows = [];
  const flag = (f, c, what, why = null) => {
    const key = `${pageKey}|${visitorKey}|${mode}|${c?.label ?? ""}|${c?.href ?? ""}`;
    const k = KNOWN.find(([kf, re]) => kf === f && re.test(key));
    rows.push({ page: pageKey, visitor: visitorKey, mode, flag: f, label: c?.label ?? "", href: c?.href ?? "", what, known: why || (k ? k[2] : null) });
  };
  const open = async () => {
    const r = await page.goto(ORIGIN + PAGES[pageKey], { waitUntil: "load" }).catch((e) => ({ status: () => 0, err: e }));
    await page.waitForTimeout(mode === "off" ? 150 : 900);
    return r;
  };
  const resp = await open();
  if (resp.status() >= 400 && pageKey !== "notfound") flag("DEAD", { label: "(page)", href: PAGES[pageKey] }, `the page itself answers ${resp.status()}`);
  for (const f of await page.evaluate(overflowInPage)) flag(f.flag, { label: "(layout)" }, f.what);
  const controls = await page.evaluate(controlsInPage);
  const topbar = await page.evaluate(() => { const t = document.querySelector(".topbar, header"); if (!t) return 0; const c = getComputedStyle(t); return /sticky|fixed/.test(c.position) ? t.getBoundingClientRect().height : 0; });
  let n = 0;
  for (const c of controls) {
    n++;
    const where = `${c.label} -> ${c.href ?? "(button)"}`;
    // static judgements first
    if (c.href === "#" || c.href === "") flag("DEAD", c, 'href="#"');
    if (c.target === "_blank" && c.abs && isOurs(c.abs) && !/\.(dmg|exe|AppImage|deb)$/.test(c.abs)) flag("NEWTAB", c, `opens our own ${new URL(c.abs).pathname} in a new tab`);
    if (c.abs && c.abs.startsWith(ORIGIN) && c.tag === "a") {
      const u = new URL(c.abs);
      if (!localFile(u.pathname) && !/^\/(profile|u|i|t|g|team|open|room)\//.test(u.pathname)) flag("DEAD", c, `no such file: ${u.pathname}`);
      if (u.hash && u.hash.length > 1 && u.pathname === new URL(page.url()).pathname) {
        const ok = await page.evaluate((h) => !!document.getElementById(decodeURIComponent(h.slice(1))), u.hash);
        if (!ok && !/^#[A-Z0-9]{4,}$/.test(u.hash)) flag("ANCHOR", c, `no element ${u.hash}`);
      }
    }
    if (c.abs && /github\.com/.test(c.abs) && !/makullveny-releases\/releases\/download\//.test(c.abs)) flag("GITHUB", c, `links to ${c.abs}`);
    const kind = c.abs ? fileKind(c.abs) : null;
    if (kind && c.abs && /releases\/download/.test(c.abs) && /download|get|install/i.test(c.label) && v.os !== "ipad" && v.os !== "iphone" && v.os !== "android" && kind !== v.os && controlsNamedFor(c.label) === v.os) flag("WRONGFILE", c, `${kind} file for a ${v.os} visitor`);
    // press it (scripts on/nogithub only: with scripts off a press is just the href, judged above)
    if (mode === "off") continue;
    if (!/^(a|button|summary)$/.test(c.tag)) continue;
    // with the feed blocked only the download controls can behave differently
    if (mode === "nogithub" && !/download|app store|get |install|portable|#download/i.test(`${c.label} ${c.href || ""}`) && !/data-dl/.test(c.attrs || "")) continue;
    const before = page.url();
    const hidden = await page.evaluate((id) => { const x = document.querySelector(`[data-walk="${id}"]`); if (!x) return true; x.scrollIntoView({ block: "center", behavior: "instant" }); const r = x.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(top === x || x.contains(top)); }, c.id);
    if (hidden) continue;
    // hover / press movement (desktop visitors)
    const settle = () => page.evaluate(async () => { let last = -1; for (let i = 0; i < 40 && scrollY !== last; i++) { last = scrollY; await new Promise((r) => setTimeout(r, 60)); } return scrollY; });
    await settle();
    const pageBox = (id) => page.evaluate((i) => { const r = document.querySelector(`[data-walk="${i}"]`).getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, vx: r.left, vy: r.top, w: r.width, h: r.height }; }, id);
    // a scroll reveal (staggered, so it may not have STARTED yet) is not a
    // hover: wait until nothing on the control or above it is animating
    await page.evaluate(async (id) => {
      const x = document.querySelector(`[data-walk="${id}"]`);
      const busy = () => { for (let n = x; n; n = n.parentElement) if (n.getAnimations && n.getAnimations().some((a) => a.playState === "running" && a.effect?.getTiming?.().iterations !== Infinity)) return true; return false; };
      await new Promise((r) => setTimeout(r, 350));
      for (let i = 0; i < 30 && busy(); i++) await new Promise((r) => setTimeout(r, 100));
    }, c.id);
    let box = await pageBox(c.id);
    // and its box has come to rest
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(200);
      const again = await pageBox(c.id);
      const still = Math.abs(again.x - box.x) < 1 && Math.abs(again.y - box.y) < 1 && Math.abs(again.w - box.w) < 1;
      box = again;
      if (still) break;
    }
    if (!v.isMobile && mode === "on") {
      await page.mouse.move(box.vx + box.w / 2, box.vy + box.h / 2);
      await page.waitForTimeout(260);
      await settle();
      const hb = await pageBox(c.id);
      const d = Math.hypot(hb.x + hb.w / 2 - box.x - box.w / 2, hb.y + hb.h / 2 - box.y - box.h / 2);
      if (d > 2) {
        // the site's own hover is a lift or a nudge of a few px, kept on purpose
        const small = Math.abs(hb.x - box.x) <= 4 && Math.abs(hb.y - box.y) <= 4;
        const growth = Math.abs(hb.w - box.w) > 2 || Math.abs(hb.h - box.h) > 2;
        flag("MOVE", c, `hover moves it ${Math.round(hb.x - box.x)},${Math.round(hb.y - box.y)} px${growth ? ` and sizes ${Math.round(box.w)}x${Math.round(box.h)} -> ${Math.round(hb.w)}x${Math.round(hb.h)}` : ""}`, small && !growth ? "a designed hover lift or nudge of at most 4 px" : null);
      }
      await page.mouse.move(-10, -10);
    }
    // the press: listen for what happens
    const domBefore = await page.evaluate(() => document.body.innerHTML.length + "|" + [...document.querySelectorAll("[open],[aria-expanded='true'],.is-open,[data-open]")].length + "|" + scrollY + "|" + location.hash);
    let popup = null;
    const onPopup = (p) => { popup = p; };
    ctx.on("page", onPopup);
    let download = null;
    const onDownload = (d) => { download = d.url(); };
    page.on("download", onDownload);
    const navs = [];
    const onReq = (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) navs.push(r.url()); };
    page.on("request", onReq);
    await page.evaluate((id) => document.querySelector(`[data-walk="${id}"]`)?.click(), c.id).catch(() => {});
    await page.waitForTimeout(500);
    await page.evaluate(async () => { let last = -1; for (let i = 0; i < 40 && scrollY !== last; i++) { last = scrollY; await new Promise((r) => setTimeout(r, 80)); } }).catch(() => {});
    page.off("request", onReq); page.off("download", onDownload); ctx.off("page", onPopup);
    const landed = popup ? popup.url() : (navs[navs.length - 1] || (page.url() !== before ? page.url() : null));
    const went = download || landed;
    if (popup) { await popup.close().catch(() => {}); if (isOurs(landed || "") && !/\.(dmg|exe|AppImage)$/.test(landed || "")) flag("NEWTAB", c, `a new tab for our own ${landed}`); }
    if (went) {
      if (/github\.com/.test(went) && !/releases\/download\//.test(went)) flag("GITHUB", c, `the press lands on ${went}`);
      const k2 = fileKind(went);
      const expect = { mac: "mac", windows: "windows", linux: "linux", iphone: "iphone", ipad: "iphone", android: null }[v.os];
      if (k2 && /download/i.test(c.label + " " + (c.href || "")) && /^(Download|Get|Install)\b/i.test(c.label) && expect && k2 !== expect && !controlsNamedFor(c.label)) flag("WRONGFILE", c, `a ${k2} file/store for a ${v.os} visitor (${went})`);
      if (went.startsWith(ORIGIN)) {
        const u = new URL(went);
        if (u.pathname === new URL(before).pathname && u.hash) {
          // in-page jump: where did it land?
          const land = await page.evaluate(([h, bar]) => { const t = document.getElementById(decodeURIComponent(h.slice(1))); if (!t) return { missing: true }; const r = t.getBoundingClientRect(); return { top: Math.round(r.top), bar: Math.round(bar), atTop: scrollY < 2, atEnd: scrollY + innerHeight >= document.documentElement.scrollHeight - 2, id: t.id }; }, [u.hash, topbar]);
          if (land.missing && !/^#[A-Z0-9]{4,}$/.test(u.hash)) flag("ANCHOR", c, `lands on ${u.hash}: no such element`);
          else if (!land.missing && !land.atTop && ((land.top < land.bar - 2) || (land.top > v.viewport.height * 0.6 && !land.atEnd))) flag("ANCHOR", c, `${u.hash} ends at ${land.top}px (top bar ${land.bar}px)`);
        } else if (!localFile(u.pathname) && !/^\/(profile|u|i|t|g|team|open|room)\//.test(u.pathname)) flag("DEAD", c, `lands on a 404: ${u.pathname}`);
      }
      rows.push({ page: pageKey, visitor: visitorKey, mode, flag: "GO", label: c.label, href: c.href, what: went.replace(ORIGIN, "") });
      // back to where we were
      if (!download) { await open(); await page.evaluate(controlsInPage); }
    } else {
      const domAfter = await page.evaluate(() => document.body.innerHTML.length + "|" + [...document.querySelectorAll("[open],[aria-expanded='true'],.is-open,[data-open]")].length + "|" + scrollY + "|" + location.hash);
      if (domAfter === domBefore && c.tag !== "a") flag("NOOP", c, "pressed: nothing changed", c.current ? "already the chosen one (aria-current / pressed / selected)" : null);
      rows.push({ page: pageKey, visitor: visitorKey, mode, flag: "GO", label: c.label, href: c.href, what: domAfter === domBefore ? "(nothing)" : "(changed the page)" });
      // reset anything it opened
      await page.keyboard.press("Escape").catch(() => {});
      if (domAfter !== domBefore) { await open(); await page.evaluate(controlsInPage); }
    }
  }
  await ctx.close();
  return { rows, controls: n, outside: [...new Set(outside)] };
}

function knownRelease() {
  const src = readFileSync(join(root, "download.js"), "utf8");
  const m = src.match(/var KNOWN_RELEASE = (\{[\s\S]*?\n  \});/);
  return m ? Function(`return ${m[1]}`)() : { tag_name: "v0", assets: [] };
}
// a control that names a system ("Download for Windows") is meant for that system on any visitor
function controlsNamedFor(label) {
  return /windows/i.test(label) ? "windows" : /\bmac/i.test(label) ? "mac" : /linux/i.test(label) ? "linux" : /iphone|app store/i.test(label) ? "iphone" : null;
}

// ---------------------------------------------------------------- live
async function live(pages) {
  const out = [];
  for (const [k, p] of Object.entries(PAGES)) {
    if (!pages.includes(k) || k === "notfound" || /#|\?/.test(p)) continue;
    const local = localFile(p);
    const res = await fetch(`https://www.makullveny.com${p}`, { headers: { "user-agent": "site-walk (read-only check)" } }).catch((e) => ({ ok: false, status: 0, e }));
    const body = res.ok ? await res.text() : "";
    const mine = local ? readFileSync(local, "utf8") : "";
    out.push({ page: k, status: res.status, same: body === mine, liveBytes: body.length, mainBytes: mine.length });
  }
  for (const f of ["download.js", "site.js", "updates/updates-data.js"]) {
    const res = await fetch(`https://www.makullveny.com/${f}`).catch(() => ({ ok: false, status: 0 }));
    const body = res.ok ? await res.text() : "";
    out.push({ page: f, status: res.status, same: body === readFileSync(join(root, f), "utf8"), liveBytes: body.length, mainBytes: statSync(join(root, f)).size });
  }
  return out;
}

// ---------------------------------------------------------------- main
const pages = val("--pages", Object.keys(PAGES).join(",")).split(",");
const visitors = val("--visitors", Object.keys(VISITORS).join(",")).split(",");
const modes = val("--modes", MODES.join(",")).split(",");
const t0 = Date.now();
const browser = await webkit.launch();
const all = [];
let controls = 0;
const outside = new Set();
try {
  for (const p of pages) for (const v of visitors) for (const m of modes) {
    // the guest pages and legal pages do not change by system: one desktop + one phone visitor is enough
    if (!["index", "support", "features", "account", "i", "open", "room", "notfound"].includes(p) && !["mac", "iphone"].includes(v)) continue;
    // the GitHub feed is read by download.js, which only the front page loads
    if (m === "nogithub" && p !== "index") continue;
    const r = await walk(browser, p, v, m).catch((e) => ({ rows: [{ page: p, visitor: v, mode: m, flag: "ERROR", label: "", href: "", what: String(e.message).split("\n")[0] }], controls: 0, outside: [] }));
    all.push(...r.rows); controls += r.controls; r.outside.forEach((u) => outside.add(u.replace(/\?.*/, "")));
    const f = r.rows.filter((x) => x.flag !== "GO" && !x.known).length;
    console.log(`  ${p.padEnd(11)} ${v.padEnd(8)} ${m.padEnd(9)} ${String(r.controls).padStart(3)} controls ${f ? `${f} flag(s)` : "clean"}`);
  }
} finally { await browser.close(); }
// widths: the layout at 390, 768 and 1440 for every public page
const wb = await webkit.launch();
try {
  for (const p of pages) for (const w of [390, 768, 1440]) {
    const ctx = await wb.newContext({ viewport: { width: w, height: 900 }, userAgent: w < 500 ? VISITORS.iphone.userAgent : MAC_UA, isMobile: w < 500 });
    await ctx.route("**/*", (r) => (r.request().url().startsWith(ORIGIN) ? r.continue() : r.fulfill({ status: 204, body: "" })));
    const pg = await ctx.newPage();
    await pg.goto(ORIGIN + PAGES[p], { waitUntil: "load" }).catch(() => {});
    await pg.waitForTimeout(700);
    for (const f of await pg.evaluate(overflowInPage).catch(() => [])) {
      const key = `${p}|w${w}|on|(layout)|`;
      const k = KNOWN.find(([kf, re]) => kf === f.flag && re.test(key));
      all.push({ page: p, visitor: `w${w}`, mode: "on", flag: f.flag, label: "(layout)", href: "", what: f.what, known: k ? k[2] : null });
    }
    await ctx.close();
  }
} finally { await wb.close(); }
server.close();
const flags = all.filter((r) => r.flag !== "GO");
// dedupe the same finding across modes
const seen = new Map();
for (const r of flags) { const k = `${r.flag}|${r.page}|${r.label}|${r.what}`; if (!seen.has(k)) seen.set(k, { ...r, where: [] }); seen.get(k).where.push(`${r.visitor}/${r.mode}`); }
for (const r of seen.values()) console.log(`${r.known ? "known" : "FLAG "} ${r.flag.padEnd(9)} ${r.page.padEnd(11)} "${r.label}" ${r.href || ""} -- ${r.what} [${r.where.slice(0, 6).join(", ")}${r.where.length > 6 ? ` +${r.where.length - 6}` : ""}]${r.known ? ` (${r.known})` : ""}`);
if (argv.includes("--live")) {
  console.log("\nLive www.makullveny.com vs this checkout:");
  for (const l of await live(pages)) console.log(`  ${l.same ? "same     " : "DIFFERENT"} ${l.page.padEnd(24)} ${l.status} live ${l.liveBytes} B, here ${l.mainBytes} B`);
}
const out = val("--out", null);
if (out) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, "report.json"), JSON.stringify({ rows: all, outside: [...outside] }, null, 1)); }
const live_ = [...seen.values()].filter((r) => !r.known);
console.log(`\n${controls} controls pressed over ${pages.length} pages; ${live_.length} unexplained flag(s). Outside addresses touched (answered empty): ${[...outside].filter((u) => !/fonts\.(googleapis|gstatic)/.test(u)).slice(0, 12).join(" ")}. ${Math.round((Date.now() - t0) / 1000)}s.`);
process.exit(live_.length ? 1 : 0);
