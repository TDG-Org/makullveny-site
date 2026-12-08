// WHERE THE FILE WENT (owner, 2026-12-07: "show a cool animated arrow pointing
// in the top right where the downloading is showing ... we use to have
// something like that but im not sure where it went").
//
// It went nowhere: only the Windows dialog raised it, and a Mac or Linux press
// has skipped that dialog since 2026-10-30. These pin the pointer to EVERY
// press that starts a file, and its motion to rules that rest visible.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");
const site = read("site.js");

// the body of one named function in site.js, braces balanced
function body(name) {
  const start = site.indexOf("function " + name + "(");
  assert.ok(start >= 0, name + " exists in site.js");
  let depth = 0;
  for (let i = site.indexOf("{", start); i < site.length; i += 1) {
    if (site[i] === "{") depth += 1;
    if (site[i] === "}") { depth -= 1; if (depth === 0) return site.slice(start, i + 1); }
  }
  throw new Error("unbalanced " + name);
}

test("a press that starts a file raises the pointer without the Windows dialog", () => {
  const press = site.slice(site.lastIndexOf('closest("[data-dl-get]")'));
  assert.match(press, /if \(!onPhone && startsFile\(hit\)\) pointAtDownload\(\);/,
    "the Mac / Linux button (no dialog) points at the download");
  assert.match(press, /closest\("\[data-dl-alt\]"\)[\s\S]{0,120}startsFile\(alt\)\) pointAtDownload\(\)/,
    "so does a Portable build link");
  assert.ok(press.indexOf("openGuide(plat, stops)") < press.indexOf("startsFile(hit)"),
    "Windows still opens its dialog first, which raises the pointer itself");
});

test("only a real file counts: never the releases page, never a new tab", () => {
  const fn = new Function("link", body("startsFile").replace(/^function startsFile\(link\) \{/, "").replace(/\}$/, ""));
  const link = (href, target) => ({
    getAttribute: (n) => (n === "href" ? href : null),
    hasAttribute: (n) => n === "target" && Boolean(target),
  });
  const base = "https://github.com/TDG-Org/makullveny-releases/releases";
  assert.equal(fn(link(base + "/download/v2.328.4/Makullveny-2.328.4-arm64.dmg")), true);
  assert.equal(fn(link(base + "/download/v2.328.4/Makullveny-Setup-2.328.4.exe")), true);
  assert.equal(fn(link(base + "/download/v2.328.4/Makullveny-2.328.4.AppImage")), true);
  assert.equal(fn(link(base + "/latest", "_blank")), false, "the releases page opens a tab: nothing downloads here");
  assert.equal(fn(link(base + "/latest")), false);
  assert.equal(fn(link("#download-computer")), false, "the hero button only scrolls");
  assert.equal(fn(link("https://apps.apple.com/app/id6822058954")), false);
  assert.equal(fn(null), false);
});

test("the lone pointer leaves by itself, on Escape, and never fights the dialog", () => {
  assert.match(body("pointAtDownload"), /whereTimer = setTimeout\(dropPointer, WHERE_MS\)/);
  const ms = Number((site.match(/var WHERE_MS = (\d+);/) || [])[1]);
  assert.ok(ms >= 8000 && ms <= 20000, "long enough to look up, short enough not to linger: " + ms);
  assert.match(site, /e\.key === "Escape"\) dropPointer\(\)/);
  assert.match(body("dropPointer"), /if \(whereAlone\) showWhere\(false\)/,
    "it only puts away a pointer it raised: the dialog's own pointer stays");
  assert.match(body("openGuide"), /dropPointer\(\);[\s\S]*setStage\(false\)/,
    "opening the Windows dialog cancels the lone pointer's timer first");
});

for (const page of ["index.html", "design/Main.dc.html"]) {
  test(page + ": the arrow draws, lands and pings, and rests visible", () => {
    const html = read(page);
    const svg = (html.match(/<svg class="dl-where-arrow"[\s\S]*?<\/svg>/) || [""])[0];
    assert.match(svg, /class="dl-where-line" pathLength="1"/);
    assert.match(svg, /class="dl-where-head" pathLength="1"/);
    assert.match(svg, /class="dl-where-ping"/);
    // at rest the stroke is fully drawn: the draw is `backwards` only, so a
    // browser that drops the animation (reduced motion) still shows the arrow
    assert.match(html, /\.dl-where-line, \.dl-where-head \{ stroke-dasharray:1; stroke-dashoffset:0; \}/);
    assert.match(html, /\.dl-where-line \{ animation:dl-where-draw [^}]*backwards; \}/);
    assert.match(html, /prefers-reduced-motion:reduce\) \{ \.dl-where-arrow, \.dl-where-card, \.dl-where-line, \.dl-where-head, \.dl-where-ping \{ animation:none; \} \}/);
    // the pointer never takes a press meant for the page under it
    assert.match(html, /\.dl-where \{[^}]*pointer-events:none;/);
  });
}
