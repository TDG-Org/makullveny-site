/*
  Tests for account/ -- the sign-up page. Node's own test runner, no
  dependency, like the reader's tests.

  Run with: node --test
*/
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");

var A = require(path.join("..", "account", "account.js"));
var R = require(path.join("..", "read", "read.js"));
var ROOT = path.join(__dirname, "..");

test("the form posts to exactly the reader's one pinned origin, at mak-web-signup", function () {
  assert.deepEqual(A.ALLOWED_API_ORIGINS, R.ALLOWED_API_ORIGINS);
  var base = "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-share";
  assert.equal(A.endpoint(base), "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-web-signup");
  assert.equal(A.endpoint("https://ddbksawvchsauiuiwvrl.supabase.co.evil.com/x"), "");
  assert.equal(A.endpoint("http://ddbksawvchsauiuiwvrl.supabase.co/x"), "");
  assert.equal(A.endpoint(""), "");
});

test("the page holds no key, allows one connect origin and no form action", function () {
  var html = fs.readFileSync(path.join(ROOT, "account", "index.html"), "utf8");
  var js = fs.readFileSync(path.join(ROOT, "account", "account.js"), "utf8");
  assert.match(html, /connect-src https:\/\/ddbksawvchsauiuiwvrl\.supabase\.co;/);
  assert.match(html, /form-action 'none'/);
  assert.match(html, /<script src="\.\.\/read\/config\.js"><\/script>/);
  for (var source of [html, js]) {
    assert.doesNotMatch(source, /eyJ[A-Za-z0-9_-]{10}|sb_publishable_|sb_secret_|service_role_key|apikey\s*[:=]/i);
  }
  // Nothing about the password is ever kept.
  assert.doesNotMatch(js, /localStorage|sessionStorage|document\.cookie|console\./);
});

test("validate: the app's own rules, in the order the form reads them", function () {
  var ok = { username: "maya_r", email: "maya@example.com", password: "hunter22" };
  assert.equal(A.validate(ok), null);
  assert.equal(A.validate(Object.assign({}, ok, { username: "@maya_r" })), null);
  assert.equal(A.validate(Object.assign({}, ok, { username: "ma" })).field, "username");
  assert.equal(A.validate(Object.assign({}, ok, { username: "maya r" })).field, "username");
  assert.equal(A.validate(Object.assign({}, ok, { username: "a".repeat(21) })).field, "username");
  assert.equal(A.validate(Object.assign({}, ok, { email: "maya" })).field, "email");
  assert.equal(A.validate(Object.assign({}, ok, { password: "12345" })).field, "password");
  // 8 for a new password since 2026-11-30: seven is short now.
  assert.equal(A.validate(Object.assign({}, ok, { password: "1234567" })).field, "password");
  assert.equal(A.validate(Object.assign({}, ok, { password: "x".repeat(73) })).field, "password");
});

test("every error code the function sends has words, and an unknown one never shows raw", function () {
  for (var code of ["bad_email", "bad_username", "username_taken", "short_password", "long_password",
    "weak_password", "rate_limited", "signup_closed", "offline", "server_error",
    "leaked_password", "username_not_allowed", "name_not_allowed"]) {
    assert.ok(A.messageFor(code).length > 10, code);
  }
  assert.equal(A.messageFor("<script>"), A.messageFor("server_error"));
});

test("a leaked password reads the same words as the app and mak-web-signup (2026-11-30)", function () {
  assert.equal(A.messageFor("leaked_password"), "That password has shown up in a data leak. Pick another one.");
});

/* account/me.js runs in a browser; this gives it just enough of one. */
function loadMe() {
  var vm = require("node:vm");
  var store = {};
  var ctx = {
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    addEventListener: function () {},
    document: {
      readyState: "complete",
      currentScript: { src: "https://www.makullveny.com/account/me.js" },
      querySelector: function () { return null; },
      querySelectorAll: function () { return []; },
      addEventListener: function () {}
    }
  };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "account", "me.js"), "utf8"), ctx);
  return { me: ctx.MakullvenyMe, store: store };
}

test("me.js keeps three public facts and nothing else, whatever it is handed", function () {
  var t = loadMe();
  t.me.save({ username: "maya_r", displayName: "  Maya  ", avatarId: 3, access_token: "eyJhbGciOiJIUzI1NiJ9", email: "maya@example.com", password: "hunter22" });
  var kept = JSON.parse(t.store["makullveny.me.v1"]);
  assert.deepEqual(kept, { username: "maya_r", displayName: "Maya", avatarId: 3 });
  assert.equal(t.me.base, "https://www.makullveny.com/");
});

test("me.js re-checks what it reads back: a bad handle, a bad avatar", function () {
  var t = loadMe();
  t.store["makullveny.me.v1"] = JSON.stringify({ username: "<img src=x>", displayName: "Eve", avatarId: 99 });
  var me = t.me.get();
  assert.equal(me.username, "");
  assert.equal(me.avatarId, 0);
  t.store["makullveny.me.v1"] = "not json";
  assert.equal(t.me.get(), null);
});

test("the avatar opens the student's own Makullveny profile page, never TDG's", function () {
  var t = loadMe();
  // 2026-09-30: the canonical address, profile/<username> -- the page friends
  // open; without a username, profile/ draws the student's own card.
  assert.equal(t.me.profileUrl({ username: "maya_r" }), "https://www.makullveny.com/profile/maya_r");
  assert.equal(t.me.profileUrl({ username: "", displayName: "Maya" }), "https://www.makullveny.com/profile/");
  assert.equal(t.me.profileUrl(null), "");
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "account", "me.js"), "utf8"), /TDG-Site/);
  t.me.clear();
  assert.equal(t.store["makullveny.me.v1"], undefined);
});

test("every local link and file on every page exists", function () {
  var bad = [];
  var files = [];
  (function walk(dir) {
    for (var name of fs.readdirSync(dir)) {
      if (name === "node_modules" || name === "design" || name.charAt(0) === ".") continue;
      var full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (/\.html$/.test(name)) files.push(full);
    }
  })(ROOT);
  for (var file of files) {
    var html = fs.readFileSync(file, "utf8");
    for (var m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      var url = m[1];
      if (/^(?:[a-z][a-z0-9+.-]*:|#|\$\{)/i.test(url)) continue;
      url = url.split("#")[0].split("?")[0];
      if (!url) continue;
      var target = path.join(path.dirname(file), url);
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, "index.html");
      if (!fs.existsSync(target)) bad.push(path.relative(ROOT, file) + " -> " + m[1]);
    }
  }
  assert.deepEqual(bad, []);
});

test("back to a Lock In room after signing in: only room/#<token>, only from this tab, only for half an hour", function () {
  var back = require(path.join("..", "room", "return.js"));
  var room = require(path.join("..", "room", "room.js"));
  assert.equal(back.KEY, room.RETURN_KEY, "account/ and room/ agree on the key");
  function store(value) { return { getItem: function () { return value === undefined ? null : JSON.stringify(value); } }; }
  var token = "ab".repeat(16);
  var now = 1764500000000;
  assert.equal(back.roomReturn(store({ token: token, at: now - 60000 }), now), "room/#" + token);
  assert.equal(back.roomReturn(store({ token: token, at: now - 31 * 60000 }), now), "", "too old");
  assert.equal(back.roomReturn(store({ token: "../evil", at: now }), now), "", "only a token");
  assert.equal(back.roomReturn(store({ token: token + "#x", at: now }), now), "");
  assert.equal(back.roomReturn(store(undefined), now), "");
  assert.equal(back.roomReturn(null, now), "");
  var html = fs.readFileSync(path.join(ROOT, "account", "index.html"), "utf8");
  assert.ok(html.indexOf('<script src="../room/return.js"></script>') > 0, "account/ loads it");
  assert.ok(html.indexOf("../room/return.js") < html.indexOf("./account.js"), "before account.js");
  var src = fs.readFileSync(path.join(ROOT, "account", "account.js"), "utf8");
  assert.match(src, /if \(backToRoom\(\)\) return;\n\s*face\("me"\);/, "a sign-in goes back to the room before showing the signed-in card");
});
