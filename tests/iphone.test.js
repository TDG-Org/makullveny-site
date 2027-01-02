"use strict";
// THE iPHONE APP ON THE SITE (2026-11-28). The iPhone app went live on the App
// Store on 2026-11-19 (2.331.0, built from the app's commit 0ee1dc0cb). This
// pins what the site says about it: one App Store address everywhere, the
// site's own button (no Apple badge artwork, nothing fetched from Apple),
// Safari's banner on the pages a student lands on, download.js telling an
// iPhone, an Android phone and a tablet apart without calling any phone the
// wrong place to be, the iPhone pictures with their alt text, and the
// release list keeping the iPhone's version apart from the desktop's.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const download = require("../download.js");

const ROOT = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const STORE = "https://apps.apple.com/app/id6822058954";

const LANDING = [
  "index.html", "features/index.html", "themes/index.html", "updates/index.html",
  "account/index.html", "404.html", "support/index.html", "profile/index.html",
  "u/index.html", "read/index.html", "g/index.html", "t/index.html",
  "team/index.html", "school/index.html", "room/index.html", "i/index.html", "class/index.html"
];

const UA = {
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  ipad: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  ipadDesktop: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36",
  androidTablet: "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
  linux: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36"
};

test("every page a student lands on carries Safari's App Store banner for the one app id", () => {
  for (const page of LANDING) {
    const html = read(page);
    const metas = html.match(/<meta name="apple-itunes-app"[^>]*>/g) || [];
    assert.equal(metas.length, 1, `${page} should have exactly one apple-itunes-app meta`);
    assert.equal(metas[0], '<meta name="apple-itunes-app" content="app-id=6822058954">', page);
  }
});

test("every App Store link on the site is the one address, and opens in a new tab", () => {
  const files = [...LANDING, "download.js", "updates/updates-data.js", "site.webmanifest", "design/Main.dc.html", "design/NewsPage.dc.html"];
  for (const file of files) {
    const text = read(file);
    for (const url of text.match(/https:\/\/apps\.apple\.com[^"'\s)<]*/g) || []) {
      assert.equal(url, STORE, `${file}: ${url}`);
    }
  }
  assert.equal(download.APP_STORE_URL, STORE);
  const index = read("index.html");
  const anchors = index.match(new RegExp(`<a [^>]*href="${STORE.replace(/[.]/g, "\\.")}"[^>]*>`, "g")) || [];
  assert.ok(anchors.length >= 3, "the hero, the iPhone section and the download section each offer it");
  for (const a of anchors) {
    assert.match(a, /target="_blank"/);
    assert.match(a, /rel="noreferrer"/);
  }
});

test("the App Store button is the site's own: its words, no Apple badge or logo, nothing fetched from Apple", () => {
  const index = read("index.html");
  assert.ok((index.match(/Download on the App Store/g) || []).length >= 3);
  // Nothing from Apple's own servers on the page: no badge image, no script.
  assert.doesNotMatch(index, /tools\.applemarketingtools\.com|linkmaker\.itunes|developer\.apple\.com\/app-store\/marketing/);
  assert.doesNotMatch(index, /<img[^>]*(app-?store|badge)[^>]*>/i);
  // The Apple logo path the macOS chip uses never appears inside an App Store button.
  const appleLogo = "M15.8 12.6c0-2.2";
  const buttons = index.match(/<a [^>]*apps\.apple\.com[^>]*>[\s\S]*?<\/a>/g) || [];
  assert.ok(buttons.length >= 3);
  for (const b of buttons) assert.ok(!b.includes(appleLogo), "no Apple logo on an App Store button");
});

test("download.js tells an iPhone, an Android phone and a tablet apart, and leaves computers as they were", () => {
  const nav = (userAgent, extra) => Object.assign({ userAgent, maxTouchPoints: 0 }, extra);
  assert.equal(download.detectPlatform(nav(UA.iphone, { maxTouchPoints: 5 })), "iphone");
  assert.equal(download.detectPlatform(nav(UA.ipad, { maxTouchPoints: 5 })), "iphone");
  assert.equal(download.detectPlatform(nav(UA.ipadDesktop, { maxTouchPoints: 5 })), "iphone");
  assert.equal(download.detectPlatform(nav(UA.android, { maxTouchPoints: 5 })), "android");
  assert.equal(download.detectPlatform(nav(UA.androidTablet, { maxTouchPoints: 5 })), "tablet");
  assert.equal(download.detectPlatform(nav(UA.windows)), "windows");
  assert.equal(download.detectPlatform(nav(UA.mac)), "macos");
  assert.equal(download.detectPlatform(nav(UA.linux)), "linux");
  // Client hints win when a browser gives them.
  assert.equal(download.detectPlatform({ userAgentData: { platform: "Android", mobile: true } }), "android");
  assert.equal(download.detectPlatform({ userAgentData: { platform: "Android", mobile: false } }), "tablet");
  assert.equal(download.detectPlatform({ userAgentData: { platform: "Windows", mobile: false } }), "windows");
});

// A tiny stand-in DOM: enough for labelHero and openTrailFor.
function fakeDoc() {
  const nodes = {};
  const make = (key, attrs = {}) => {
    const node = {
      key, hidden: key.startsWith("note") || false, textContent: "", attrs: { ...attrs },
      setAttribute(name, value) { this.attrs[name] = value; },
      getAttribute(name) { return this.attrs[name]; }
    };
    nodes[key] = node;
    return node;
  };
  make("label"); make("hero", { href: "#download" }); make("second");
  make("note-iphone"); make("note-android"); make("note-tablet");
  const map = {
    "[data-dl-hero-label]": "label", "[data-dl-hero]": "hero", "[data-dl-hero-appstore]": "second",
    '[data-dl-mobile="iphone"]': "note-iphone", '[data-dl-mobile="android"]': "note-android",
    '[data-dl-mobile="tablet"]': "note-tablet"
  };
  const doc = {
    nodes,
    attrs: {},
    setAttribute(name, value) { this.attrs[name] = value; },
    querySelector(sel) { return map[sel] ? nodes[map[sel]] : null; }
  };
  return doc;
}

test("on an iPhone the hero's big button is the App Store button, and the second one steps aside", () => {
  const doc = fakeDoc();
  download.labelHero(doc, "iphone");
  assert.equal(doc.nodes.label.textContent, "Download on the App Store");
  assert.equal(doc.nodes.hero.attrs.href, STORE);
  assert.equal(doc.nodes.second.hidden, true);
});

test("on a computer the hero lands on the computer's own steps; an Android phone or a tablet keeps the section's top; the App Store button stays", () => {
  for (const family of ["windows", "macos", "linux", "android", "tablet", "unknown"]) {
    const doc = fakeDoc();
    download.labelHero(doc, family);
    const computer = ["windows", "macos", "linux"].includes(family);
    assert.equal(doc.nodes.hero.attrs.href, computer ? "#download-computer" : "#download", family);
    assert.equal(doc.nodes.second.hidden, false, family);
  }
  // The place it lands is the system picker, below the iPhone card.
  const page = read("index.html");
  const dl = page.slice(page.indexOf('id="download"'));
  assert.match(dl, /<div class="dl-plat" id="download-computer">/);
  assert.ok(dl.indexOf("data-dl-iphone") < dl.indexOf('id="download-computer"'));
});

test("the iPhone row has nothing to open: its App Store button is always there (owner, 2027-01-02)", () => {
  const page = read("index.html");
  const at = page.indexOf("data-dl-iphone");
  const row = page.slice(page.lastIndexOf("<", at), page.indexOf('data-dl-mobile="iphone"', at));
  assert.match(row, /^<div /);
  assert.doesNotMatch(row, /<details|<summary/);
  assert.match(row, /dl-iphone-go" href="https:\/\/apps\.apple\.com\/app\/id6822058954"/);
  // The help for Mac copies from before October 2026 lives on the News page now.
  assert.doesNotMatch(page, /before October 2026/);
  assert.match(read("updates/index.html"), /<details[^>]* id="older-mac">/);
});
test("each phone or tablet sees only its own note, and a computer sees none", () => {
  for (const family of ["iphone", "android", "tablet"]) {
    const doc = fakeDoc();
    download.openTrailFor(doc, family);
    assert.equal(doc.attrs["data-dl-family"], family);
    for (const other of ["iphone", "android", "tablet"]) {
      assert.equal(doc.nodes[`note-${other}`].hidden, other !== family, `${family} -> ${other}`);
    }
  }
});

test("the download section says nothing false about phones", () => {
  const index = read("index.html");
  // The old line that called every phone the wrong place to be is gone.
  assert.doesNotMatch(index, /desktop software/i);
  assert.doesNotMatch(index, /does not run on a phone/i);
  // Android: there is no app, and the page says exactly that, never "coming soon".
  assert.doesNotMatch(index, /android[^<]{0,80}(coming|soon|on the way|play store)/i);
  assert.match(index, /There is no Android app\./);
  // iPad and iOS 16.4 since 2.875.8 (Apple's own "minimum OS version"): the old
  // "iOS 15" is gone from every page that is not history.
  assert.match(index, /iPhone and iPad on iOS 16\.4 or newer/);
  for (const page of LANDING.concat("i/index.html")) assert.doesNotMatch(read(page), /iOS 15/, page);
  // The iPhone card comes before the Windows warning and the platform picker.
  const dl = index.slice(index.indexOf('id="download"'));
  assert.ok(dl.indexOf('class="dl-iphone') < dl.indexOf('class="dl-why'));
  assert.ok(dl.indexOf('class="dl-iphone') < dl.indexOf('class="dl-plat"'));
  // Every phone note is hidden until download.js shows the right one.
  const notes = index.match(/<p class="dl-mobile" data-dl-mobile="[a-z]+"[^>]*>/g) || [];
  assert.equal(notes.length, 3);
  for (const n of notes) assert.match(n, / hidden>$/);
});

test("the iPhone section shows real iPhone captures, each with its size and true alt text", () => {
  const index = read("index.html");
  // 2026-12-19: the short front page keeps the six captures in a compact
  // section (each screen's words moved to features/#iphone).
  const start = index.indexOf('<section class="iphone iphone-lite" id="iphone">');
  const section = index.slice(start, index.indexOf("</section>", start));
  assert.ok(section.length > 1000, "the section is on the front page");
  const imgs = section.match(/<img [^>]*>/g) || [];
  assert.equal(imgs.length, 6);
  for (const img of imgs) {
    const src = /src="\.\/(assets\/site\/phone-[a-z]+\.webp)"/.exec(img);
    assert.ok(src, img);
    const file = path.join(ROOT, src[1]);
    assert.ok(fs.existsSync(file), src[1]);
    assert.ok(fs.statSync(file).size < 150 * 1024, `${src[1]} is compressed`);
    assert.match(img, /width="660" height="1434"/);
    assert.match(img, /loading="lazy"/);
    const alt = /alt="([^"]*)"/.exec(img)[1];
    assert.ok(alt.length > 60, `${src[1]} has real alt text`);
  }
  // Drawn in CSS, not device artwork: no phone frame image anywhere.
  assert.doesNotMatch(section, /(frame|device|bezel|mockup)\.(png|webp|jpg|svg)/i);
  // The nav and the footer reach it.
  assert.match(index, /<a href="#iphone">iPhone<\/a>/);
});

test("the release list keeps the iPhone's releases apart from the desktop's version", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read("updates/updates-data.js"), sandbox);
  const all = sandbox.window.MAKULLVENY_UPDATES;
  const first = all.find((e) => e.platform === "iphone");
  assert.equal(first.version, "2.875.8");
  assert.equal(first.date, "2027-01-01");
  assert.equal(first.platform, "iphone");
  assert.ok(first.highlights.length >= 3);
  assert.ok(first.links.some((l) => l.href === STORE));
  // Newest first, by date.
  for (let i = 1; i < all.length; i += 1) assert.ok(all[i - 1].date >= all[i].date, `${all[i - 1].version} before ${all[i].version}`);
  // The newest desktop release is 2.875.8 (2026-12-31), and only the iPhone entries carry a platform.
  const desktop = all.filter((e) => e.platform !== "iphone");
  assert.equal(desktop[0].version, "2.875.8");
  assert.equal(JSON.stringify(all.filter((e) => e.platform).map((e) => e.platform)), JSON.stringify(["iphone", "iphone"]));
  // The pages print the desktop version as the latest one, never the iPhone's.
  assert.match(read("site.js"), /platform !== "iphone"/);
  assert.match(read("updates/updates.js"), /platform !== "iphone"/);
});

test("on an iPhone the hidden second App Store button really disappears (.btn would outrank [hidden])", () => {
  const index = read("index.html");
  assert.match(index, /\.btn\[hidden\] \{ display:none; \}/);
  assert.match(index, /<a class="btn btn-ghost btn-store" [^>]*data-dl-hero-appstore/);
});

test("every built page reads with scripts blocked: the lightbox overlay ships hidden", () => {
  for (const page of ["index.html", "features/index.html", "themes/index.html", "updates/index.html"]) {
    const html = read(page);
    const boxes = html.match(/<div class="lightbox"[^>]*>/g) || [];
    assert.ok(boxes.length <= 1, page);
    for (const box of boxes) assert.match(box, /\bhidden\b/, `${page}: ${box}`);
  }
});

// The hero's real buttons, read out of index.html, with download.js run over
// them for a given user agent: which ones a visitor sees, and where they go.
function heroFor(userAgent) {
  const index = read("index.html");
  const start = index.indexOf('<div class="cta-row');
  const row = index.slice(start, index.indexOf("</div>", start));
  const anchors = (row.match(/<a [\s\S]*?<\/a>/g) || []).map((markup) => {
    const open = /<a ([^>]*)>/.exec(markup)[1];
    const attrs = {};
    for (const m of open.matchAll(/([a-z-]+)(?:="([^"]*)")?/g)) attrs[m[1]] = m[2] === undefined ? "" : m[2];
    const label = { textContent: markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() };
    return {
      attrs, label, hidden: "hidden" in attrs,
      setAttribute(name, value) { this.attrs[name] = String(value); },
      getAttribute(name) { return this.attrs[name]; }
    };
  });
  const doc = {
    querySelector(sel) {
      if (sel === "[data-dl-hero-label]") { const a = anchors.find((x) => "data-dl-hero" in x.attrs); return a ? a.label : null; }
      const key = /^\[([a-z-]+)\]$/.exec(sel);
      return key ? anchors.find((x) => key[1] in x.attrs) || null : null;
    }
  };
  download.labelHero(doc, download.detectPlatform({ userAgent, maxTouchPoints: /iPhone|Android/.test(userAgent) ? 5 : 0 }));
  return anchors.filter((a) => !a.hidden).map((a) => ({ text: a.label.textContent, href: a.attrs.href }));
}

test("on an iPhone the hero shows ONE App Store button (the primary one) and Make a free account", () => {
  const seen = heroFor(UA.iphone);
  assert.deepEqual(seen.map((a) => a.text), ["Download on the App Store", "Make a free account"]);
  assert.equal(seen.filter((a) => a.href === STORE).length, 1);
  assert.equal(seen[0].href, STORE);
});

test("on Android and on a computer the hero is as before: its download button, the App Store button, the account", () => {
  for (const [ua, label] of [[UA.android, "Get it for your computer"], [UA.mac, "Download for macOS"], [UA.windows, "Download for Windows"], [UA.linux, "Download for Linux"]]) {
    const seen = heroFor(ua);
    assert.deepEqual(seen.map((a) => a.text), [label, "Download on the App Store", "Make a free account"], ua);
    assert.equal(seen[0].href, ua === UA.android ? "#download" : "#download-computer");
  }
});

test("the top bar's Download reaches the download section, whose first button is the App Store", () => {
  const index = read("index.html");
  assert.match(index, /<a class="btn btn-primary btn-sm" href="#download">Download<\/a>/);
  const dl = index.slice(index.indexOf('<section class="download" id="download">'));
  const firstLink = /<a [^>]*href="([^"]+)"/.exec(dl)[1];
  assert.equal(firstLink, STORE);
});
