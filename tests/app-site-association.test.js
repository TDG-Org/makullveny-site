/*
  UNIVERSAL LINKS, STAGED (2026-12-01). Run with:  node --test

  The owner: a scanned room code should "take them directly to the app and
  join instantly" when the app is installed. Only iOS can route an https link
  into an installed app, through universal links: this file at Apple's fixed
  address, plus the Associated Domains entitlement in the app (NOT switched on
  yet: the owner's Apple developer account step comes first; the app repo's
  docs/decisions/friends/2026-11-30-lock-in-together-by-link.md, the 2026-12-01
  addendum, lists the three steps). Until both exist, iOS opens the link in
  Safari exactly as today, so this file changes nothing on its own.

  Apple (developer.apple.com/documentation/xcode/supporting-associated-domains):
  the file lives at https://<fully qualified domain>/.well-known/apple-app-site-association,
  "with a valid certificate and with no redirects". GitHub Pages publishes the
  dot-folder because .nojekyll is here; www.makullveny.com is the CNAME, so the
  apex (which redirects to www) is not claimed.
*/
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var http = require("node:http");
var childProcess = require("node:child_process");

var ROOT = path.join(__dirname, "..");
var FILE = path.join(ROOT, ".well-known", "apple-app-site-association");
// The app's team and bundle id: Makullveny's ios/App/App.xcodeproj
// (DEVELOPMENT_TEAM = R5G22BDRG9, PRODUCT_BUNDLE_IDENTIFIER = com.makullveny.app).
var APP_ID = "R5G22BDRG9.com.makullveny.app";

test("the association file claims the room page, a shared guide, a given class and the way back from Stripe for the Makullveny app, and nothing else", function () {
  var raw = fs.readFileSync(FILE, "utf8");
  var doc = JSON.parse(raw);
  assert.deepEqual(Object.keys(doc), ["applinks"]);
  assert.equal(doc.applinks.details.length, 1);
  var only = doc.applinks.details[0];
  assert.deepEqual(only.appIDs, [APP_ID]);
  var paths = only.components.map(function (c) { return c["/"]; });
  assert.deepEqual(paths, ["/room/*", "/room/*", "/guide/*", "/guide/*", "/class/*", "/checkout/*"], "never the home page, accounts, profiles, invites, or pay/ (Safari must keep that one)");
  assert.deepEqual(only.components[5]["?"], { outcome: "?*" }, "only a real return from Stripe");
  assert.equal(only.components[2].exclude, true, "the guide demo is excluded first");
  assert.deepEqual(only.components[2]["?"], { demo: "*" });
  assert.notEqual(only.components[3].exclude, true);
  assert.equal(only.components[0].exclude, true, "the demo is excluded first (order matters)");
  assert.deepEqual(only.components[0]["?"], { demo: "*" });
  assert.notEqual(only.components[1].exclude, true);
  assert.ok(Buffer.byteLength(raw) < 128 * 1024, "Apple's size limit");
});

test("GitHub Pages publishes the dot-folder (.nojekyll) and the domain is www", function () {
  assert.ok(fs.existsSync(path.join(ROOT, ".nojekyll")));
  assert.equal(fs.readFileSync(path.join(ROOT, "CNAME"), "utf8").trim(), "www.makullveny.com");
});

test("the local preview serves it at Apple's address as JSON, with no redirect", async function () {
  var port = 4300 + Math.floor(Math.random() * 500);
  var server = childProcess.spawn(process.execPath, [path.join(ROOT, "tools", "serve.mjs"), String(port), "--no-open"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error("preview did not start")); }, 5000);
      server.stdout.on("data", function (chunk) { if (String(chunk).indexOf("preview") >= 0) { clearTimeout(timer); resolve(); } });
    });
    var reply = await new Promise(function (resolve, reject) {
      http.get({ host: "127.0.0.1", port: port, path: "/.well-known/apple-app-site-association" }, function (res) {
        var body = "";
        res.on("data", function (c) { body += c; });
        res.on("end", function () { resolve({ status: res.statusCode, type: res.headers["content-type"], body: body }); });
      }).on("error", reject);
    });
    assert.equal(reply.status, 200);
    assert.match(reply.type, /^application\/json/);
    assert.deepEqual(JSON.parse(reply.body).applinks.details[0].appIDs, [APP_ID]);
  } finally {
    server.kill();
  }
});
