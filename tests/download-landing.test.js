/*
  "Download" lands ON the reader's own download button (2026-12-18): the bar's
  link, the hero, and ../#download from a deeper page, a room or an invite.
  download.js landingTarget / landOnDownload / wireLanding, against a small
  fake page, plus the real index.html carrying every selector they use.
*/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const download = require("../download.js");

const ROOT = path.join(__dirname, "..");

function node(name, attrs) {
  const own = Object.assign({}, attrs || {});
  return {
    name,
    tagName: own.tag || "A",
    calls: [],
    open: false,
    hasAttribute(key) { return Object.prototype.hasOwnProperty.call(own, key); },
    getAttribute(key) { return own[key] === undefined ? null : own[key]; },
    setAttribute(key, value) { own[key] = String(value); },
    scrollIntoView(options) { this.calls.push(["scroll", options]); },
    focus(options) { this.calls.push(["focus", options]); }
  };
}

function fakePage(picked) {
  const parts = {
    card: node("iphone card", { tag: "DETAILS" }),
    store: node("App Store button"),
    win: node("Windows button"),
    mac: node("macOS button"),
    lin: node("Linux button"),
    android: node("Android note", { tag: "P" }),
    tablet: node("tablet note", { tag: "P" })
  };
  const map = {
    "[data-dl-iphone]": parts.card,
    ".dl-iphone-go": parts.store,
    '.dl-trail[data-plat="win"] [data-dl-get]': parts.win,
    '.dl-trail[data-plat="mac"] [data-dl-get]': parts.mac,
    '.dl-trail[data-plat="lin"] [data-dl-get]': parts.lin,
    '[data-dl-mobile="android"]': parts.android,
    '[data-dl-mobile="tablet"]': parts.tablet,
    "input[data-dl-plat]:checked": picked ? node("radio", { "data-dl-plat": picked, tag: "INPUT" }) : null
  };
  const listeners = {};
  const doc = {
    readyState: "interactive",
    documentElement: { style: { scrollBehavior: "" } },
    querySelector(sel) { return map[sel] || null; },
    addEventListener(name, fn) { (listeners[name] = listeners[name] || []).push(fn); }
  };
  return { doc, parts, listeners };
}

function fakeWindow(hash, reduce) {
  const listeners = {};
  const frames = [];
  const win = {
    location: { hash: hash || "" },
    pushed: [],
    history: { pushState(state, title, url) { win.pushed.push(url); win.location.hash = url; } },
    matchMedia(query) { return { matches: Boolean(reduce) && /reduce/.test(query) }; },
    requestAnimationFrame(fn) { frames.push(fn); },
    later: [],
    setTimeout(fn) { win.later.push(fn); },
    addEventListener(name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    frames,
    listeners
  };
  return win;
}

function click(href, extra) {
  const link = { getAttribute(key) { return key === "href" ? href : null; } };
  const event = Object.assign({
    button: 0,
    defaultPrevented: false,
    target: { closest(sel) { return sel === "a[href]" ? link : null; } },
    preventDefault() { this.defaultPrevented = true; }
  }, extra || {});
  return event;
}

test("each reader's own button: the App Store on an iPhone (card opened), the computer's own Download, a note on Android or a tablet", function () {
  let page = fakePage();
  assert.equal(download.landingTarget(page.doc, "iphone"), page.parts.store);
  assert.equal(page.parts.card.open, true, "the iPhone card opens so its button can be seen");
  assert.equal(download.landingTarget(fakePage().doc, "macos").name, "macOS button");
  assert.equal(download.landingTarget(fakePage().doc, "windows").name, "Windows button");
  assert.equal(download.landingTarget(fakePage().doc, "linux").name, "Linux button");
  assert.equal(download.landingTarget(fakePage("lin").doc, "macos").name, "Linux button", "the trail the reader picked since wins");
  assert.equal(download.landingTarget(fakePage().doc, "android").name, "Android note");
  assert.equal(download.landingTarget(fakePage().doc, "tablet").name, "tablet note");
  assert.equal(download.landingTarget(fakePage().doc, "unknown"), null, "an unknown system keeps the plain jump to the section");
});

test("landing scrolls the button to the middle and focuses it; reduced motion jumps instead of gliding", function () {
  let page = fakePage();
  download.landOnDownload(page.doc, fakeWindow(""), "macos", false);
  assert.deepEqual(page.parts.mac.calls, [
    ["scroll", { block: "center", behavior: "smooth" }],
    ["focus", { preventScroll: true }]
  ]);
  page = fakePage();
  download.landOnDownload(page.doc, fakeWindow("", true), "iphone", false);
  assert.deepEqual(page.parts.store.calls[0], ["scroll", { block: "center", behavior: "auto" }]);
  assert.equal(page.doc.documentElement.style.scrollBehavior, "", "the page's own smooth scrolling is put back");
  page = fakePage();
  download.landOnDownload(page.doc, fakeWindow(""), "android", false);
  assert.equal(page.parts.android.getAttribute("tabindex"), "-1", "a note can take focus too");
  assert.equal(page.parts.android.calls[1][0], "focus");
});

test("a click on any Download link lands on the button and leaves #download in the address; a new-tab click is left alone", function () {
  const page = fakePage();
  const win = fakeWindow("");
  download.wireLanding(page.doc, win, "windows");
  const onClick = page.listeners.click[0];
  const plain = click("#download");
  onClick(plain);
  assert.equal(plain.defaultPrevented, true);
  assert.deepEqual(win.pushed, ["#download"]);
  assert.equal(page.parts.win.calls[0][0], "scroll");
  const hero = click("#download-computer");
  onClick(hero);
  assert.equal(hero.defaultPrevented, true, "the hero's computer link lands too");
  const tab = click("#download", { metaKey: true });
  onClick(tab);
  assert.equal(tab.defaultPrevented, false);
  const other = click("#features");
  onClick(other);
  assert.equal(other.defaultPrevented, false);
  // An unknown system: the browser's own jump, untouched.
  const lost = fakePage();
  download.wireLanding(lost.doc, fakeWindow(""), "unknown");
  const plainLost = click("#download");
  lost.listeners.click[0](plainLost);
  assert.equal(plainLost.defaultPrevented, false);
});

test("arriving with #download from a deeper page lands on the button at once, unless the reader moved first", function () {
  let page = fakePage();
  let win = fakeWindow("#download");
  download.wireLanding(page.doc, win, "macos");
  assert.equal(win.frames.length, 1);
  win.frames[0]();
  assert.deepEqual(page.parts.mac.calls[0], ["scroll", { block: "center", behavior: "auto" }]);
  win.listeners.load[0]();
  assert.equal(win.later.length, 1, "once more a moment after: Safari jumps to #download after load");
  win.later[0]();
  assert.equal(page.parts.mac.calls.filter((c) => c[0] === "scroll").length, 3);

  page = fakePage();
  win = fakeWindow("#download");
  download.wireLanding(page.doc, win, "macos");
  win.listeners.wheel[0]();
  win.frames[0]();
  assert.equal(page.parts.mac.calls.length, 0, "a reader who scrolled is not pulled back");

  page = fakePage();
  win = fakeWindow("#pricing");
  download.wireLanding(page.doc, win, "macos");
  assert.equal(win.frames.length, 0, "any other address is left alone");
});

test("the real home page has every place the landing looks for, and the deep pages' Download goes to ../#download", function () {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.match(html, /<script src="\.\/download\.js"/);
  assert.match(html, /class="btn btn-primary btn-sm" href="#download">Download<\/a>/, "the bar's Download");
  assert.match(html, /data-dl-iphone/);
  assert.match(html, /class="btn btn-primary dl-iphone-go"/);
  ["win", "mac", "lin"].forEach(function (key) {
    const start = html.indexOf('<div class="dl-trail" data-plat="' + key + '">');
    assert.ok(start > 0, key + " trail");
    const next = html.indexOf('<div class="dl-trail"', start + 10);
    const trail = html.slice(start, next > 0 ? next : undefined);
    assert.match(trail, /data-dl-get/, key + " trail has its Download button");
    assert.match(html, new RegExp('data-dl-plat="' + key + '"'), key + " radio");
  });
  ["android", "tablet"].forEach(function (key) {
    assert.match(html, new RegExp('data-dl-mobile="' + key + '"'), key + " note");
  });
  ["features", "themes", "updates"].forEach(function (dir) {
    const page = fs.readFileSync(path.join(ROOT, dir, "index.html"), "utf8");
    assert.match(page, /href="\.\.\/#download"/, dir + " points home to the download");
  });
});
