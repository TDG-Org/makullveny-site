/*
  SEARCH AND SHARE CARDS (2026-12-07). What Google, an AI answer and a shared
  link read: one title, one description and one address per public page, one
  <h1>, a share card with a real picture, a sitemap that lists exactly the
  public pages, every private link kept out of the index, and JSON-LD that
  parses and claims nothing the site cannot prove (no rating, no review).
  The built pages come from tools/build-site.mjs and terms/ from
  tools/build-terms.mjs, so a fix there shows up here.
  Run with:  node --test
*/
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");

var root = path.join(__dirname, "..");
var ORIGIN = "https://www.makullveny.com";

// path -> file. The sitemap must list exactly these.
var PUBLIC = {
  "/": "index.html",
  "/features/": "features/index.html",
  "/themes/": "themes/index.html",
  "/updates/": "updates/index.html",
  "/account/": "account/index.html",
  "/support/": "support/index.html",
  "/privacy/": "privacy/index.html",
  "/terms/": "terms/index.html",
  "/community-guidelines/": "community-guidelines/index.html"
};

function read(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}
function headOf(html) {
  return html.split(/<\/head>/i)[0];
}
function meta(html, attr, name) {
  var m = headOf(html).match(new RegExp("<meta\\s+" + attr + '="' + name + '"\\s+content="([^"]*)"', "i"));
  return m ? m[1] : null;
}
function title(html) {
  var m = headOf(html).match(/<title>([^<]*)<\/title>/i);
  return m ? m[1] : null;
}
// Every .html page the site serves, except the design/ artboards (sources,
// kept out by robots.txt) and anything under tests/ or tools/.
function allPages() {
  var out = [];
  (function walk(dir) {
    fs.readdirSync(path.join(root, dir), { withFileTypes: true }).forEach(function (e) {
      var rel = dir ? dir + "/" + e.name : e.name;
      if (e.isDirectory()) {
        if (/^(\.|node_modules|design|tests|tools|assets)/.test(e.name)) return;
        walk(rel);
      } else if (e.name.endsWith(".html")) out.push(rel);
    });
  })("");
  return out.sort();
}

test("every public page has a title, a description, its own canonical address and a share card", function () {
  var titles = {};
  var descs = {};
  Object.keys(PUBLIC).forEach(function (p) {
    var html = read(PUBLIC[p]);
    var t = title(html);
    var d = meta(html, "name", "description");
    assert.ok(t && /Makullveny/.test(t), p + " title names the app");
    assert.ok(t.length <= 65, p + " title fits a search result (" + t.length + ")");
    assert.ok(d && d.length >= 60 && d.length <= 165, p + " description is 60-165 characters (" + (d && d.length) + ")");
    assert.ok(!titles[t], p + " title is its own, not " + titles[t]);
    assert.ok(!descs[d], p + " description is its own, not " + descs[d]);
    titles[t] = p;
    descs[d] = p;
    assert.match(headOf(html), new RegExp('<link rel="canonical" href="' + ORIGIN.replace(/\./g, "\\.") + p + '">'), p + " canonical");
    assert.equal(meta(html, "property", "og:url"), ORIGIN + p, p + " og:url");
    assert.equal(meta(html, "property", "og:image"), ORIGIN + "/assets/og-card.jpg", p + " og:image");
    assert.equal(meta(html, "name", "twitter:card"), "summary_large_image", p + " twitter:card");
    assert.ok(meta(html, "property", "og:title"), p + " og:title");
    assert.ok(meta(html, "property", "og:description"), p + " og:description");
    assert.doesNotMatch(headOf(html), /name="robots"[^>]*noindex/i, p + " is indexable");
    assert.match(html, /<html lang="en"/, p + " lang");
  });
});

test("the four built pages and the account and support pages are sized for a search result", function () {
  ["/", "/features/", "/themes/", "/updates/", "/account/", "/support/"].forEach(function (p) {
    var html = read(PUBLIC[p]);
    var t = title(html);
    var d = meta(html, "name", "description");
    assert.ok(t.length >= 35 && t.length <= 62, p + " title " + t.length + " characters");
    assert.ok(d.length >= 130 && d.length <= 160, p + " description " + d.length + " characters");
  });
});

test("every public page shows exactly one <h1> (the account page swaps two states, one hidden)", function () {
  Object.keys(PUBLIC).forEach(function (p) {
    var html = read(PUBLIC[p]).replace(/<section\b[^>]*\shidden[\s>][\s\S]*?<\/section>/g, "");
    var count = (html.match(/<h1[\s>]/gi) || []).length;
    assert.equal(count, 1, p + " has " + count + " visible <h1>");
  });
});

test("the share picture is a 1200x630 JPEG, the size every share card expects", function () {
  var b = fs.readFileSync(path.join(root, "assets/og-card.jpg"));
  assert.equal(b.readUInt16BE(0), 0xffd8, "a JPEG");
  var i = 2;
  var size = null;
  while (i < b.length) {
    var marker = b.readUInt16BE(i);
    var len = b.readUInt16BE(i + 2);
    if (marker >= 0xffc0 && marker <= 0xffc3) {
      size = { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      break;
    }
    i += 2 + len;
  }
  assert.deepEqual(size, { w: 1200, h: 630 });
  assert.ok(b.length < 300 * 1024, "under 300 KB");
});

test("sitemap.xml lists exactly the public pages, and robots.txt points at it", function () {
  var xml = read("sitemap.xml");
  var locs = (xml.match(/<loc>([^<]*)<\/loc>/g) || []).map(function (l) {
    return l.replace(/<\/?loc>/g, "");
  });
  assert.deepEqual(
    locs.slice().sort(),
    Object.keys(PUBLIC)
      .map(function (p) {
        return ORIGIN + p;
      })
      .sort()
  );
  var robots = read("robots.txt");
  assert.match(robots, /^Sitemap: https:\/\/www\.makullveny\.com\/sitemap\.xml$/m);
  assert.match(robots, /^Disallow: \/design\/$/m);
  // a private link is never blocked, or a crawler could not read its noindex
  ["room", "read", "u", "profile", "i", "t", "team", "g", "class"].forEach(function (dir) {
    assert.doesNotMatch(robots, new RegExp("^Disallow: /" + dir + "/", "m"), dir);
  });
});

test("every page that is not public -- room, shared pages, profiles, invites -- is noindex", function () {
  var publicFiles = Object.keys(PUBLIC).map(function (p) {
    return PUBLIC[p];
  });
  var privatePages = allPages().filter(function (f) {
    return publicFiles.indexOf(f) < 0;
  });
  assert.ok(privatePages.indexOf("room/index.html") >= 0, "the room page is found");
  privatePages.forEach(function (f) {
    var robots = meta(read(f), "name", "robots");
    assert.ok(robots && /noindex/.test(robots), f + " is noindex");
  });
});

test("every link a student shares to a friend shows a share card: title, line, picture (2026-12-18)", function () {
  ["room", "t", "i", "team", "g", "read", "u", "profile", "school", "guide", "class"].forEach(function (dir) {
    var html = read(dir + "/index.html");
    var t = meta(html, "property", "og:title");
    assert.ok(t && /Makullveny/.test(t), dir + " og:title names the app");
    var d = meta(html, "property", "og:description");
    assert.ok(d && d.length >= 40 && d.length <= 200, dir + " og:description (" + (d && d.length) + ")");
    assert.equal(meta(html, "property", "og:image"), ORIGIN + "/assets/og-card.jpg", dir + " og:image");
    assert.equal(meta(html, "name", "twitter:card"), "summary_large_image", dir + " twitter:card");
    assert.ok(/noindex/.test(meta(html, "name", "robots") || ""), dir + " stays noindex");
  });
});

test("every JSON-LD block parses, and claims no rating, review or count", function () {
  var found = 0;
  allPages().forEach(function (f) {
    var html = read(f);
    var re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
    var m;
    while ((m = re.exec(html))) {
      found++;
      var data = JSON.parse(m[1]);
      assert.doesNotMatch(m[1], /aggregateRating|"review"|ratingValue|ratingCount|reviewCount|userInteractionCount/i, f);
      if (f === "index.html") {
        var types = data["@graph"].map(function (n) {
          return n["@type"];
        });
        ["Organization", "WebSite", "MobileApplication", "SoftwareApplication"].forEach(function (t) {
          assert.ok(types.indexOf(t) >= 0, "index.html has " + t);
        });
        var phone = data["@graph"].filter(function (n) {
          return n["@type"] === "MobileApplication";
        })[0];
        assert.equal(phone.url, "https://apps.apple.com/app/id6822058954");
        assert.equal(phone.operatingSystem, "iOS");
      }
    }
  });
  assert.ok(found >= 1, "the front page carries JSON-LD");
});

test("the front page opens with one plain sentence on what Makullveny is", function () {
  var lead = read("index.html").match(/<p class="lead[^"]*"[^>]*>([\s\S]*?)<\/p>/);
  assert.ok(lead, "the hero lead");
  assert.match(lead[1].trim(), /^Makullveny is a cozy study app for students\./);
});

test("llms.txt says what the app is and links the public pages", function () {
  var txt = read("llms.txt");
  assert.match(txt, /^# Makullveny\n\n> Makullveny is a cozy study app for students\./);
  assert.ok(txt.includes("https://apps.apple.com/app/id6822058954"));
  ["/features/", "/themes/", "/updates/", "/support/", "/privacy/", "/terms/"].forEach(function (p) {
    assert.ok(txt.includes(ORIGIN + p), p);
  });
});

test("the built pages are exactly what design/ and tools/build-site.mjs make (a fix made only in the HTML would be wiped)", function () {
  var run = require("node:child_process").spawnSync(process.execPath, [path.join(root, "tools/build-site.mjs"), "--check"], {
    cwd: root,
    encoding: "utf8"
  });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});
