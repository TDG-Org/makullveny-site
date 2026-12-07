// THE DOWNLOAD BUTTONS ARE A DIRECT FILE, ALWAYS (owner, 2026-12-07: a Mac
// reader pressed Download and landed on GitHub). The live feed allows 60
// reads an hour per network, so the page starts from the release it knows
// and the feed only moves it forward.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const download = require("../download.js");
const ROOT = path.join(__dirname, "..");
const DIRECT = /^https:\/\/github\.com\/TDG-Org\/makullveny-releases\/releases\/download\/v[\d.]+\/[^/]+$/;

function fakeRoot() {
  const button = (slot) => {
    const attrs = { href: download.RELEASES_PAGE + "/latest", target: "_blank", "data-dl-slot": slot };
    const classes = new Set();
    return {
      attrs, classes, texts: {},
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
      getAttribute(n) { return attrs[n]; },
      setAttribute(n, v) { attrs[n] = String(v); },
      removeAttribute(n) { delete attrs[n]; },
      parentNode: { querySelector() { return null; } }
    };
  };
  const buttons = [button("windowsInstaller"), button("macosArm"), button("linux")];
  return {
    buttons,
    setAttribute() {},
    querySelector() { return null; },
    querySelectorAll(sel) { return sel === "[data-dl-get]" ? buttons : []; }
  };
}
const MAC = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15", maxTouchPoints: 0 };
const feed = (body, status = 200) => () => Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });
const release = (v) => ({
  tag_name: "v" + v, published_at: "2027-01-01T00:00:00Z",
  assets: [
    { name: `Makullveny-${v}-arm64.dmg`, size: 1, browser_download_url: `https://github.com/TDG-Org/makullveny-releases/releases/download/v${v}/Makullveny-${v}-arm64.dmg` },
    { name: `Makullveny-Setup-${v}.exe`, size: 1, browser_download_url: `https://github.com/TDG-Org/makullveny-releases/releases/download/v${v}/Makullveny-Setup-${v}.exe` },
    { name: `Makullveny-${v}.AppImage`, size: 1, browser_download_url: `https://github.com/TDG-Org/makullveny-releases/releases/download/v${v}/Makullveny-${v}.AppImage` }
  ]
});
const known = download.KNOWN_RELEASE.tag_name.replace(/^v/, "");

test("the release the page knows is a real direct file for Windows, Apple silicon and Linux", () => {
  const groups = download.groupAssets(download.KNOWN_RELEASE.assets);
  for (const slot of ["windowsInstaller", "macosArm", "linux"]) {
    assert.ok(groups[slot], slot);
    assert.match(groups[slot].url, DIRECT, slot);
    assert.ok(groups[slot].name.includes(known), slot);
    assert.ok(groups[slot].url.includes("/v" + known + "/"), slot);
  }
  assert.equal(groups.macosIntel, null);
  assert.match(groups.macosArm.name, /arm64\.dmg$/);
});

test("with the feed unreachable every button is still a direct file that downloads in place", async () => {
  for (const fetchImpl of [() => Promise.reject(new Error("offline")), feed({ message: "API rate limit exceeded" }, 403), feed(null, 404), undefined]) {
    const root = fakeRoot();
    await download.start({ root, nav: MAC, fetchImpl, timeoutMs: 50 });
    for (const b of root.buttons) {
      assert.match(b.attrs.href, DIRECT);
      assert.ok(b.attrs.href.includes("/v" + known + "/"));
      assert.equal(b.attrs.download, "");
      assert.equal("target" in b.attrs, false);
      assert.equal(b.classes.has("is-missing"), false);
    }
    assert.match(root.buttons[1].attrs.href, /arm64\.dmg$/);
  }
});

test("a newer release in the feed moves the buttons forward; an older one never moves them back", async () => {
  const newer = fakeRoot();
  await download.start({ root: newer, nav: MAC, fetchImpl: feed(release("99.0.0")), timeoutMs: 50 });
  assert.ok(newer.buttons[1].attrs.href.endsWith("/v99.0.0/Makullveny-99.0.0-arm64.dmg"));
  const older = fakeRoot();
  await download.start({ root: older, nav: MAC, fetchImpl: feed(release("1.0.0")), timeoutMs: 50 });
  assert.ok(older.buttons[1].attrs.href.includes("/v" + known + "/"));
});

test("the refresh tool rewrites only the known release, and what is written now is what it would write", async () => {
  const tool = await import("../tools/refresh-known-release.mjs");
  const source = fs.readFileSync(path.join(ROOT, "download.js"), "utf8").replace(/\r\n/g, "\n");
  assert.equal(tool.rewrite(source, download.KNOWN_RELEASE), source);
  const moved = tool.rewrite(source, release("99.0.0"));
  assert.match(moved, /tag_name: "v99\.0\.0"/);
  assert.equal(moved.split("KNOWN-RELEASE:BEGIN")[0], source.split("KNOWN-RELEASE:BEGIN")[0]);
  assert.equal(moved.split("KNOWN-RELEASE:END")[1], source.split("KNOWN-RELEASE:END")[1]);
});

// With scripts OFF (a blocker, a strict school browser) download.js never runs,
// so the built page itself must carry the direct file: every per-system button
// and the portable link were still the GitHub releases PAGE (2026-12-07, the
// little-bug sweep: tools/walk-site.mjs --modes off).
test("with scripts off, the page as built already links each system's button to its own file", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const groups = download.groupAssets(download.KNOWN_RELEASE.assets);
  const links = [...html.matchAll(/<a\b[^>]*\bdata-dl-(?:slot|alt)="([^"]+)"[^>]*>/g)];
  assert.ok(links.length >= 4, "the download cards are on the page");
  for (const [tag, slot] of links) {
    const href = (tag.match(/\bhref="([^"]+)"/) || [])[1];
    const asset = download.resolveSlot(groups, slot);
    assert.ok(asset, `the known release has a file for ${slot}`);
    assert.equal(href, asset.url, `${slot} links its own file`);
    assert.match(href, DIRECT);
    assert.doesNotMatch(tag, /target="_blank"/, `${slot}: a file downloads in place, no new tab`);
  }
});
