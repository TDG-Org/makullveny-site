/*
  A STUDY PLACE'S GUEST DOOR (/room/#<token>), 2026-11-16. Run with:  node --test

  The page is run for real -- room/room.js mount() -- against a fake fetch,
  a memory sessionStorage and a forty-line stand-in for the DOM (this repo
  carries no jsdom and gains no dependency for this). What it proves is the
  list the feature was built to: the front door draws the place and who is
  there; a bad name never reaches the network; Join sends exactly three
  fields, once; every "not open" answer is one friendly card; a removed
  guest never sees the form again; and the joined room has no way to type.
*/
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var vm = require("node:vm");

var ROOT = path.join(__dirname, "..");
var R = require(path.join("..", "room", "room.js"));
var SP = require(path.join("..", "room", "studyPlaces.js"));
var html = fs.readFileSync(path.join(ROOT, "room", "index.html"), "utf8");
var sourceWithComments = fs.readFileSync(path.join(ROOT, "room", "room.js"), "utf8");
// The code alone: the file's comments SAY "no analytics", "no textarea".
var source = sourceWithComments.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
var css = fs.readFileSync(path.join(ROOT, "room", "room.css"), "utf8");
var configSource = fs.readFileSync(path.join(ROOT, "room", "config.js"), "utf8");
var readConfigSource = fs.readFileSync(path.join(ROOT, "read", "config.js"), "utf8");

function configFrom(text, name) {
  var sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  return sandbox.window[name];
}
var CONFIG = configFrom(configSource, "MAKULLVENY_ROOM_CONFIG");

var API_URL = "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-room";
// Filled by open()'s fake fetch: any request to a second address, or with
// any header but Content-Type (an apikey, an Authorization).
var STRAY_REQUESTS = [];
var TOKEN = "ab".repeat(16);
var SEAT = "11111111-2222-4333-8444-555555555555";
var SECRET = "c0ffee".repeat(8);
var ME = "g:" + SEAT;
var MAYA = "u:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
var SOFI = "g:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
var GHOST = "u:cccccccc-cccc-4ccc-8ccc-cccccccccccc";
var T0 = Date.parse("2026-11-16T20:00:00.000Z");

function iso(ms) { return new Date(ms).toISOString(); }

// ------------------------------------------------------ a stand-in DOM ---

function FakeNode(tag, doc) {
  this.tagName = String(tag).toUpperCase();
  this.ownerDocument = doc;
  this.children = [];
  this.parent = null;
  this.attrs = {};
  this.listeners = {};
  this.words = "";
  this.className = "";
  this.hidden = false;
  this.disabled = false;
  this.value = "";
  this.style = { props: {}, setProperty: function (key, value) { this.props[key] = value; } };
}
FakeNode.prototype.append = function () {
  for (var i = 0; i < arguments.length; i += 1) {
    var node = arguments[i];
    if (node.parent) node.remove();
    node.parent = this;
    this.children.push(node);
  }
};
FakeNode.prototype.remove = function () {
  if (!this.parent) return;
  var at = this.parent.children.indexOf(this);
  if (at >= 0) this.parent.children.splice(at, 1);
  this.parent = null;
};
Object.defineProperty(FakeNode.prototype, "textContent", {
  get: function () {
    return this.children.length ? this.children.map(function (c) { return c.textContent; }).join("") : this.words;
  },
  set: function (value) {
    this.children.forEach(function (c) { c.parent = null; });
    this.children = [];
    this.words = String(value);
  }
});
FakeNode.prototype.setAttribute = function (name, value) { this.attrs[name] = String(value); };
FakeNode.prototype.getAttribute = function (name) { return name in this.attrs ? this.attrs[name] : null; };
FakeNode.prototype.addEventListener = function (type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); };
FakeNode.prototype.removeEventListener = function (type, fn) {
  this.listeners[type] = (this.listeners[type] || []).filter(function (f) { return f !== fn; });
};
FakeNode.prototype.fire = function (type, event) {
  var e = event || {};
  e.target = this;
  if (!e.preventDefault) e.preventDefault = function () {};
  (this.listeners[type] || []).slice().forEach(function (fn) { fn(e); });
};
FakeNode.prototype.click = function () { if (!this.disabled) this.fire("click"); };
FakeNode.prototype.focus = function () { this.ownerDocument.activeElement = this; };

function fakeDocument() {
  var doc = {
    visibilityState: "visible",
    title: "",
    activeElement: null,
    listeners: {},
    createElement: function (tag) { return new FakeNode(tag, doc); },
    createTextNode: function (words) { var n = new FakeNode("#text", doc); n.words = String(words); return n; },
    addEventListener: FakeNode.prototype.addEventListener,
    removeEventListener: FakeNode.prototype.removeEventListener,
    fire: FakeNode.prototype.fire
  };
  doc.body = doc.createElement("body");
  return doc;
}

function all(node, test, out) {
  var list = out || [];
  node.children.forEach(function (child) {
    if (!child.hidden) {
      if (test(child)) list.push(child);
      all(child, test, list);
    }
  });
  return list;
}
function hasClass(name) {
  return function (node) { return (" " + node.className + " ").indexOf(" " + name + " ") >= 0; };
}
function byClass(node, name) { return all(node, hasClass(name)); }
function one(node, name) {
  var found = byClass(node, name);
  assert.equal(found.length, 1, "exactly one ." + name + " (found " + found.length + ")");
  return found[0];
}
function words(node) { return node.textContent.replace(/\s+/g, " ").trim(); }

function memoryStorage(seed) {
  var data = Object.assign({}, seed || {});
  return {
    data: data,
    getItem: function (key) { return key in data ? data[key] : null; },
    setItem: function (key, value) { data[key] = String(value); },
    removeItem: function (key) { delete data[key]; }
  };
}

function fakeTimers() {
  var next = 1;
  var t = { timeouts: {}, intervals: {} };
  t.setTimeout = function (fn, ms) { t.timeouts[next] = { fn: fn, ms: ms }; return next++; };
  t.clearTimeout = function (id) { delete t.timeouts[id]; };
  t.setInterval = function (fn, ms) { t.intervals[next] = { fn: fn, ms: ms }; return next++; };
  t.clearInterval = function (id) { delete t.intervals[id]; };
  t.waiting = function (ms) {
    return Object.keys(t.timeouts).filter(function (id) { return t.timeouts[id].ms === ms; });
  };
  t.runIntervals = function () {
    Object.keys(t.intervals).forEach(function (id) { if (t.intervals[id]) t.intervals[id].fn(); });
  };
  t.run = function (ms) {
    t.waiting(ms).forEach(function (id) { var entry = t.timeouts[id]; delete t.timeouts[id]; entry.fn(); });
  };
  return t;
}

/* The clock's next tick: one short timeout (under 1.1 s), set for the moment
   the shown second changes. Intervals are not used for it any more. */
function ticking(view) {
  return Object.keys(view.timers.timeouts).filter(function (id) { return view.timers.timeouts[id].ms <= 1100; }).length
    + Object.keys(view.timers.intervals).length;
}

function runTick(view) {
  Object.keys(view.timers.timeouts).forEach(function (id) {
    var entry = view.timers.timeouts[id];
    if (entry && entry.ms <= 1100) { delete view.timers.timeouts[id]; entry.fn(); }
  });
}

function settle() {
  return new Promise(function (resolve) { setImmediate(resolve); })
    .then(function () { return new Promise(function (resolve) { setImmediate(resolve); }); });
}

// ------------------------------------------------------ a stand-in server ---

function peekBody(extra) {
  return Object.assign({
    ok: true, place: "cabin", team_name: "Night Owls", team_avatar: "team-lantern", locked: false, endless: false,
    ends_at: iso(T0 + 25 * 60000), server_now: iso(T0), count: 2,
    people: [
      { name: "maya_r", avatar_id: 2, seed: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", guest: false },
      { name: "Sofi", avatar_id: 7, seed: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", guest: true }
    ]
  }, extra || {});
}

function stateBody(extra) {
  return Object.assign({
    ok: true, place: "cabin", team_name: "Night Owls", team_avatar: "team-lantern", locked: false, endless: false,
    started_at: iso(T0 - 10 * 60000), ends_at: iso(T0 + 25 * 60000), status: "live", server_now: iso(T0),
    me: { id: SEAT, key: ME, name: "Robin", avatar_id: 1, joined_at: iso(T0) },
    people: [
      { id: MAYA, name: "maya_r", avatar_id: 2, seed: "s1", guest: false, joined_at: iso(T0 - 72 * 60000), left: false },
      { id: SOFI, name: "Sofi", avatar_id: 7, seed: "s2", guest: true, joined_at: iso(T0 - 12 * 60000), left: false },
      { id: ME, name: "Robin", avatar_id: 1, seed: SEAT, guest: true, joined_at: iso(T0), left: false },
      { id: GHOST, name: "left_early", avatar_id: 4, seed: "s3", guest: false, joined_at: iso(T0 - 90 * 60000), left: true }
    ],
    reactions: []
  }, extra || {});
}

function joinBody(extra) {
  return { ok: true, seat: SEAT, secret: SECRET, state: stateBody(extra) };
}

/* open(): the page, mounted. `server` maps a verb (the `verb` field of the
   posted body, as mak-room reads it) to a function of that body returning
   a JSON answer, { http, body } or a thrown error (offline). Every request
   is kept in `calls`, and the fake fetch notes a second address or any
   key header in STRAY_REQUESTS. */
function open(options) {
  var o = options || {};
  var doc = fakeDocument();
  var root = doc.createElement("main");
  var calls = [];
  var timers = fakeTimers();
  var storage = o.storage || memoryStorage();
  var clock = { now: o.now || T0 };
  var navigated = [];
  var server = Object.assign({
    peek: function () { return peekBody(); },
    join: function () { return joinBody(); },
    state: function () { return stateBody(); },
    react: function () { return { ok: true }; },
    leave: function () { return { ok: true }; },
    report: function () { return { ok: true }; }
  }, o.server || {});
  function fetch(url, init) {
    var body = JSON.parse(init.body);
    var name = body.verb;
    // EVERY request, in every test: one address, and never a key. Noted
    // rather than thrown (room.js would read a throw here as "offline");
    // the last test in this file fails if anything was noted.
    if (!o.config && String(url) !== API_URL) STRAY_REQUESTS.push("address " + url);
    Object.keys(init.headers || {}).forEach(function (header) {
      if (header !== "Content-Type") STRAY_REQUESTS.push(name + " sent the header " + header);
    });
    calls.push({ url: String(url), name: name, body: body, init: init });
    var said;
    // o.uplink: ms the request spends going (the clock moves on first).
    if (o.uplink) clock.now += o.uplink;
    try { said = server[name](body); } catch (error) { return Promise.reject(error); }
    var refused = Boolean(said) && typeof said === "object" && typeof said.http === "number";
    var status = refused ? said.http : 200;
    var payload = refused ? said.body : said;
    // o.downlink: ms the answer spends coming back (the clock moves on).
    return Promise.resolve({ status: status, json: function () { if (o.downlink) clock.now += o.downlink; return Promise.resolve(payload); } });
  }
  var page = R.mount(root, {
    document: doc,
    location: { hash: o.hash === undefined ? "#" + TOKEN : o.hash, search: o.search || "" },
    fetch: fetch,
    storage: storage,
    now: function () { return clock.now; },
    config: o.config || CONFIG,
    setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout,
    setInterval: timers.setInterval, clearInterval: timers.clearInterval,
    viewport: function () { return { width: o.width || 1280, height: o.height || 800 }; },
    random: function () { return 0; },
    language: o.language || "en-US",
    userAgent: o.userAgent || "",
    maxTouchPoints: o.maxTouchPoints || 0,
    me: function () { return o.me || null; },
    navigate: function (href) { navigated.push(href); },
    window: o.window || null
  });
  function named(name) { return calls.filter(function (c) { return c.name === name; }); }
  return { doc: doc, root: root, calls: calls, named: named, timers: timers, storage: storage, clock: clock, page: page, server: server, navigated: navigated };
}

/* The door first: "Join as a guest" opens the name step. */
function guestDoor(view) {
  if (byClass(view.root, "rm-input").length) return;
  one(view.root, "rm-guest-door").click();
}

function typeName(view, value) {
  guestDoor(view);
  var input = one(view.root, "rm-input");
  input.value = value;
  input.fire("input");
  return input;
}

async function joined(options) {
  var view = open(options);
  await settle();
  typeName(view, "Robin");
  one(view.root, "rm-btn--big").click();
  await settle();
  assert.equal(view.page.view(), "room");
  return view;
}

// ------------------------------------------------------------ the tests ---

test("the token is 32-64 hex in the fragment, and nothing else is a link", function () {
  assert.equal(R.tokenFromHash("#" + TOKEN), TOKEN);
  assert.equal(R.tokenFromHash(TOKEN), TOKEN);
  assert.equal(R.tokenFromHash("#" + "f".repeat(64)), "f".repeat(64));
  ["", "#", "#abc", "#" + "g".repeat(32), "#" + TOKEN.toUpperCase(), "#" + "a".repeat(65), "#" + TOKEN + "?x=1",
    "#\"><img src=x>"].forEach(function (hash) { assert.equal(R.tokenFromHash(hash), "", hash); });
});

test("the door: the place, whose room, the timer, everyone there, and TWO doors and nothing else to decide", async function () {
  var view = open();
  await settle();
  assert.equal(view.page.view(), "door");
  assert.deepEqual(view.calls.map(function (c) { return c.name; }), ["peek"]);
  assert.deepEqual(view.calls[0].body, { verb: "peek", token: TOKEN });
  assert.equal(words(one(view.root, "rm-place")), "The Cabin");
  assert.match(words(view.root), /Night Owls is locking in here\./);
  assert.equal(words(one(view.root, "rm-door-timer")), "25:00 left", "the room's own timer, on the server's clock");
  assert.match(words(view.root), /2 people studying now/);
  var people = byClass(view.root, "rm-person");
  assert.deepEqual(people.map(function (p) { return words(one(p, "rm-name")); }), ["maya_r", "Sofi"]);
  assert.equal(byClass(people[0], "rm-tag").length, 0, "a member carries no Guest tag");
  assert.equal(words(one(people[1], "rm-tag")), "Guest");
  people.forEach(function (p) {
    var img = all(p, function (n) { return n.tagName === "IMG"; });
    assert.equal(img.length, 1);
    assert.match(img[0].src, /^\.\/avatars\/mak-avatar-[1-7]-[a-z-]+\.png$/);
  });
  // Two doors, ONE primary button, no form yet.
  assert.equal(byClass(view.root, "rm-input").length, 0, "no name field on the door");
  assert.equal(words(one(view.root, "rm-btn--big")), "Join as a guest");
  assert.equal(words(one(view.root, "rm-account-door")), "I have a Makullveny account");
  assert.equal(byClass(view.root, "rm-btn").length, 1, "one primary button");
  assert.ok(fs.existsSync(path.join(ROOT, "account", "index.html")));
  // Never "start a Lock In" here: that is the app's job.
  assert.doesNotMatch(words(view.root), /start (?:a|your own) lock in/i);
  assert.equal(view.doc.title, "The Cabin — a Study Place on Makullveny");
  assert.equal(view.doc.title.indexOf(TOKEN), -1);
  // The timer moves.
  view.clock.now = T0 + 61000;
  runTick(view);
  assert.equal(words(one(view.root, "rm-door-timer")), "23:59 left");
});

test("Join as a guest: a calm name already offered and a face already picked, so it is one more tap", async function () {
  var view = open();
  await settle();
  one(view.root, "rm-guest-door").click();
  assert.equal(view.page.view(), "join");
  var input = one(view.root, "rm-input");
  assert.equal(input.value, R.SUGGESTED_NAMES[0]);
  assert.equal(input.maxLength, 16);
  assert.match(words(view.root), /What name do you want to go by\?/);
  var picks = byClass(view.root, "rm-pick");
  assert.equal(picks.length, 7, "the seven faces");
  assert.deepEqual(picks.map(function (p) { return p.getAttribute("aria-checked"); }),
    ["true", "false", "false", "false", "false", "false", "false"], "a radio group, one chosen");
  assert.equal(words(one(view.root, "rm-door-timer")), "25:00 left", "the room stays in view");
  one(view.root, "rm-btn--big").click();
  await settle();
  assert.equal(view.page.view(), "room");
  assert.deepEqual(view.named("join")[0].body, { verb: "join", token: TOKEN, name: R.SUGGESTED_NAMES[0], avatar: 1 });
  // Every name offered passes the app's own rule.
  R.SUGGESTED_NAMES.forEach(function (name) { assert.equal(SP.guestName(name).ok, true, name); });
});

test("Back on the name step returns to the door", async function () {
  var view = open();
  await settle();
  one(view.root, "rm-guest-door").click();
  assert.equal(view.page.view(), "join");
  one(view.root, "rm-back").click();
  assert.equal(view.page.view(), "door");
  assert.equal(view.calls.length, 1, "no second peek");
});

test("I have a Makullveny account: this site's own sign-in, the token kept in this tab only, never in an address", async function () {
  var view = open();
  await settle();
  one(view.root, "rm-account-door").click();
  assert.deepEqual(view.navigated, ["../account/#signin"]);
  var kept = JSON.parse(view.storage.data[R.RETURN_KEY]);
  assert.deepEqual(kept, { token: TOKEN, at: T0 });
  assert.equal(view.navigated[0].indexOf(TOKEN), -1);
  assert.deepEqual(R.readReturn(view.storage, T0 + 60000), { token: TOKEN, at: T0 });
  assert.equal(R.readReturn(view.storage, T0 + 31 * 60000), null, "half an hour at most");
});

test("back from the sign-in, signed in: straight into the room as themselves, with no tap", async function () {
  var storage = memoryStorage();
  storage.setItem(R.RETURN_KEY, JSON.stringify({ token: TOKEN, at: T0 - 60000 }));
  var view = open({ storage: storage, me: { username: "robin_k", displayName: "Robin Kim", avatarId: 4 } });
  await settle();
  assert.equal(view.page.view(), "room");
  assert.deepEqual(view.named("join")[0].body, { verb: "join", token: TOKEN, name: "Robin", avatar: 4 });
  assert.equal(storage.data[R.RETURN_KEY], undefined, "the way back is used once");
});

test("already signed in on this site: ONE button, Join as <name>, and a quiet way to be a guest instead", async function () {
  var view = open({ me: { username: "robin_k", displayName: "Robin Kim", avatarId: 4 } });
  await settle();
  assert.equal(view.page.view(), "door");
  assert.equal(byClass(view.root, "rm-account-door").length, 0, "no account question");
  var mine = one(view.root, "rm-btn--big");
  assert.equal(words(mine), "Join as Robin");
  assert.equal(byClass(view.root, "rm-btn").length, 1);
  mine.click();
  await settle();
  assert.equal(view.page.view(), "room");
  assert.deepEqual(view.named("join")[0].body, { verb: "join", token: TOKEN, name: "Robin", avatar: 4 });

  var other = open({ me: { username: "robin_k", displayName: "Robin Kim", avatarId: 4 } });
  await settle();
  one(other.root, "rm-guest-door").click();
  assert.equal(other.page.view(), "join");
});

test("a signed-in name the rule refuses: they pick the room's name, their face kept", async function () {
  assert.equal(R.nameForMe({ username: "", displayName: "A", avatarId: 2 }), "");
  assert.equal(R.nameForMe({ username: "ok_name", displayName: "A", avatarId: 2 }), "ok_name");
  assert.equal(R.nameForMe({ username: "", displayName: "Mary Ann", avatarId: 2 }), "Mary");
  var view = open({ me: { username: "", displayName: "A", avatarId: 2 } });
  await settle();
  one(view.root, "rm-btn--big").click();
  assert.equal(view.page.view(), "join");
  assert.equal(view.calls.length, 1, "nothing sent yet");
  var picked = byClass(view.root, "rm-pick").filter(function (p) { return p.getAttribute("aria-checked") === "true"; });
  assert.equal(picked[0].getAttribute("data-avatar"), "2");
});

test("Spanish: a Spanish browser reads the door, the room and the end in Spanish", async function () {
  assert.equal(R.langOf("es-MX"), "es");
  assert.equal(R.langOf("es"), "es");
  assert.equal(R.langOf("en-US"), "en");
  assert.equal(R.langOf("est"), "en");
  var view = open({ language: "es-ES" });
  await settle();
  assert.equal(words(one(view.root, "rm-place")), "La Cabaña");
  assert.equal(words(one(view.root, "rm-btn--big")), "Unirme como invitado");
  assert.equal(words(one(view.root, "rm-account-door")), "Tengo una cuenta de Makullveny");
  assert.equal(words(one(view.root, "rm-door-timer")), "Quedan 25:00");
  one(view.root, "rm-guest-door").click();
  assert.equal(words(one(view.root, "rm-btn--big")), "Unirme al Lock In");
  // Every Spanish line has its {holes} intact.
  Object.keys(R.ES).forEach(function (en) {
    var holes = (en.match(/\{[a-z]+\}/g) || []).sort().join();
    assert.equal((R.ES[en].match(/\{[a-z]+\}/g) || []).sort().join(), holes, en);
    assert.notEqual(R.ES[en], "", en);
  });
});

test("the one door out: the App Store on an iPhone or iPad, the download on a computer, 'for your computer' on Android", function () {
  var iphone = R.appDoorFor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148");
  assert.deepEqual(iphone, { kind: "iphone", href: R.APP_STORE_URL, words: "Get it on the App Store" });
  assert.equal(R.APP_STORE_URL, "https://apps.apple.com/app/id6822058954");
  var mac = R.appDoorFor("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36");
  assert.deepEqual(mac, { kind: "computer", href: "../#download", words: "Download Makullveny" });
  assert.deepEqual(R.appDoorFor("Mozilla/5.0 (Linux; Android 14) Mobile"), { kind: "other", href: "../#download", words: "Get it for your computer" });
  assert.equal(R.appDoorFor("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)").kind, "iphone");
  assert.equal(R.appDoorFor("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 5).kind, "iphone", "iPadOS asks for the desktop site");
  assert.equal(R.appDoorFor("Mozilla/5.0 (Windows NT 10.0; Win64; x64)").kind, "computer");
  assert.ok(/id="download"/.test(fs.readFileSync(path.join(ROOT, "index.html"), "utf8")), "the download section exists");
});

test("more people than the door lists become one '+N more here'", async function () {
  var view = open({ server: { peek: function () { return peekBody({ count: 9 }); } } });
  await settle();
  assert.equal(words(one(view.root, "rm-person--more")), "+7 more here");
});

test("a bad name is refused before any network call, with the rule's own message", async function () {
  var view = open();
  await settle();
  var before = view.calls.length;
  guestDoor(view);
  var hint = one(view.root, "rm-hint");
  var cases = [
    ["a", SP.GUEST_NAME_WHY.length],
    ["two words", SP.GUEST_NAME_WHY["one-word"]],
    ["bob!", SP.GUEST_NAME_WHY.letters],
    ["sam12345", SP.GUEST_NAME_WHY.numbers],
    ["x".repeat(17), SP.GUEST_NAME_WHY.length]
  ];
  cases.forEach(function (c) {
    typeName(view, c[0]);
    assert.equal(words(hint), c[1], "as they type: " + c[0]);
    assert.equal(hint.getAttribute("data-kind"), "error");
    one(view.root, "rm-btn--big").click();
    assert.equal(words(hint), c[1], "after Join: " + c[0]);
  });
  var blocked = SP.guestName("shit");
  assert.equal(blocked.ok, false, "the app's blocked words reach this page");
  typeName(view, "shit");
  one(view.root, "rm-btn--big").click();
  assert.equal(words(hint), SP.GUEST_NAME_WHY.words);
  // An empty field pressed: the message, still no request.
  typeName(view, "");
  one(view.root, "rm-btn--big").click();
  assert.equal(words(hint), SP.GUEST_NAME_WHY.length);
  await settle();
  assert.equal(view.calls.length, before, "nothing was sent");
  assert.equal(view.page.view(), "join");
  typeName(view, "Robin");
  assert.equal(hint.getAttribute("data-kind"), "ok");
});

test("Join sends exactly { verb, token, name, avatar } to the one keyless function, with no key header", async function () {
  var view = open();
  await settle();
  typeName(view, "  Robin ");
  byClass(view.root, "rm-pick")[3].click();
  assert.equal(byClass(view.root, "rm-pick")[3].getAttribute("aria-checked"), "true");
  assert.equal(byClass(view.root, "rm-pick")[0].getAttribute("aria-checked"), "false");
  one(view.root, "rm-btn--big").click();
  await settle();
  var sent = view.named("join");
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].body, { verb: "join", token: TOKEN, name: "Robin", avatar: 4 });
  assert.deepEqual(Object.keys(sent[0].body).sort(), ["avatar", "name", "token", "verb"]);
  assert.equal(sent[0].url, "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-room");
  assert.equal(sent[0].init.method, "POST");
  assert.equal(sent[0].init.credentials, "omit");
  assert.deepEqual(Object.keys(sent[0].init.headers), ["Content-Type"], "no apikey, no Authorization: the function is keyless");
  assert.equal(sent[0].url.indexOf("Robin"), -1, "the name is never in an address");
  assert.equal(view.page.view(), "room");
  assert.deepEqual(JSON.parse(view.storage.data[R.SEAT_KEY]), { seat: SEAT, secret: SECRET, token: TOKEN });
});

test("a double click on Join sends ONE join", async function () {
  var view = open();
  await settle();
  typeName(view, "Robin");
  var go = one(view.root, "rm-btn--big");
  go.fire("click");
  go.fire("click");
  one(view.root, "rm-input").fire("keydown", { key: "Enter" });
  assert.equal(go.disabled, true);
  await settle();
  assert.equal(view.named("join").length, 1);
});

test("every 'not open' answer is one friendly card, and a bad link never reaches the network", async function () {
  var notOpen = [
    { name: "gone", server: { peek: function () { return { ok: false, code: "gone" }; } } },
    { name: "404", server: { peek: function () { return { http: 404, body: { message: "Not Found" } }; } } },
    { name: "not deployed", server: { peek: function () {
      return { http: 404, body: { code: "NOT_FOUND", message: "Requested function was not found" } };
    } } },
    { name: "refused", server: { peek: function () { return { http: 401, body: { message: "Missing authorization header" } }; } } },
    { name: "another site's page", server: { peek: function () { return { http: 403, body: { ok: false, code: "gone" } }; } } },
    { name: "bad_input", server: { peek: function () { return { ok: false, code: "bad_input" }; } } },
    { name: "not json", server: { peek: function () { return "<html>"; } } },
    { name: "unknown place", server: { peek: function () { return peekBody({ place: "moon-base" }); } } },
    { name: "unknown code", server: { peek: function () { return { ok: false, code: "pg_exception: relation mak_place_links" }; } } }
  ];
  for (var i = 0; i < notOpen.length; i += 1) {
    var view = open({ server: notOpen[i].server });
    await settle();
    assert.equal(view.page.view(), "gone", notOpen[i].name);
    assert.match(words(view.root), /This room is not open any more\./, notOpen[i].name);
    assert.equal(byClass(view.root, "rm-input").length, 0, notOpen[i].name);
    assert.doesNotMatch(words(view.root), /Not Found|NOT_FOUND|not found|authorization|bad_input|relation|undefined|\[object/, notOpen[i].name);
  }
  var bad = ["", "#", "#nope", "#" + TOKEN.toUpperCase()];
  for (var j = 0; j < bad.length; j += 1) {
    var none = open({ hash: bad[j] });
    await settle();
    assert.equal(none.page.view(), "gone");
    assert.match(words(none.root), /This room is not open any more\./);
    assert.equal(none.calls.length, 0, "no token, no request");
  }
});

test("locked, busy and offline each get their own words and a way to try again", async function () {
  var locked = open({ server: { peek: function () { return peekBody({ locked: true }); } } });
  await settle();
  assert.equal(locked.page.view(), "locked");
  assert.match(words(locked.root), /This room is locked right now\./);
  assert.equal(byClass(locked.root, "rm-input").length, 0);

  var down = true;
  var offline = open({ server: { peek: function () {
    if (down) throw new TypeError("Failed to fetch");
    return peekBody();
  } } });
  await settle();
  assert.equal(offline.page.view(), "offline");
  assert.match(words(offline.root), /We couldn’t reach the room\./);
  assert.doesNotMatch(words(offline.root), /TypeError|Failed to fetch/);
  down = false;
  one(offline.root, "rm-btn").click();
  await settle();
  assert.equal(offline.page.view(), "door", "Try again reads the link again");

  var codes = { locked: /This room is locked right now\./, too_fast: /Lots of people are joining\. Try again in a moment\./,
    full: /This room is full right now\./, bad_name: /That name can’t be used here/ };
  var names = Object.keys(codes);
  for (var i = 0; i < names.length; i += 1) {
    var code = names[i];
    var view = open({ server: { join: function () { return { ok: false, code: code }; } } });
    await settle();
    typeName(view, "Robin");
    one(view.root, "rm-btn--big").click();
    await settle();
    assert.match(words(view.root), codes[code], code);
    if (code === "locked" || code === "full") {
      // Its own honest screen, with a way to try again (2026-11-30).
      assert.equal(view.page.view(), code, code + " is its own screen");
      assert.equal(words(one(view.root, "rm-btn")), "Try again");
      continue;
    }
    assert.equal(view.page.view(), "join", code + " keeps the form");
    assert.equal(one(view.root, "rm-btn--big").disabled, false, code + ": Join can be pressed again");
  }
  var gone = open({ server: { join: function () { return { ok: false, code: "gone" }; } } });
  await settle();
  typeName(gone, "Robin");
  one(gone.root, "rm-btn--big").click();
  await settle();
  assert.equal(gone.page.view(), "gone");
  var rate = open({ server: { peek: function () { return { http: 429, body: {} }; } } });
  await settle();
  assert.match(words(rate.root), /Lots of people are joining\. Try again in a moment\./);
});

test("the joined room: me first, people who left are not drawn, guests are tagged, time in THIS session", async function () {
  var view = await joined();
  var tiles = byClass(view.root, "rm-tile");
  assert.deepEqual(tiles.map(function (t) { return t.getAttribute("data-id"); }), [ME, MAYA, SOFI]);
  assert.equal(words(view.root).indexOf("left_early"), -1, "someone who left has no tile");
  assert.equal(words(one(tiles[0], "rm-name")), "Robin (you)");
  assert.equal(words(one(tiles[0], "rm-time")), "just joined");
  assert.equal(words(one(tiles[1], "rm-time")), "1h 12m");
  assert.equal(words(one(tiles[2], "rm-time")), "12m");
  assert.equal(byClass(tiles[1], "rm-tag").length, 0);
  assert.equal(words(one(tiles[2], "rm-tag")), "Guest");
  tiles.forEach(function (tile) {
    var img = all(tile, function (n) { return n.tagName === "IMG"; });
    assert.equal(img.length, 1, "a face, never a letter");
  });
  assert.equal(tiles[0].tagName, "DIV", "my own tile is not a button");
  assert.equal(tiles[1].tagName, "BUTTON");
  assert.equal(words(one(view.root, "rm-leave")), "Leave");
});

test("no element in the joined room is a text input or a textarea, in any of its sheets", async function () {
  var view = await joined();
  function typable(node) {
    return node.tagName === "INPUT" || node.tagName === "TEXTAREA" || node.tagName === "SELECT"
      || node.getAttribute("contenteditable") != null;
  }
  assert.equal(all(view.root, typable).length, 0, "the room");
  byClass(view.root, "rm-tile")[1].click();
  assert.equal(one(view.root, "rm-sheet").hidden, false);
  assert.equal(all(view.root, typable).length, 0, "the reaction sheet");
  one(view.root, "rm-linkbtn").click();
  assert.equal(byClass(view.root, "rm-reason").length, 4);
  assert.equal(all(view.root, typable).length, 0, "the report sheet");
  // And the source makes no field anywhere but the one name box.
  assert.equal((source.match(/el\("input"/g) || []).length, 1);
  assert.doesNotMatch(source, /textarea|contenteditable|el\("select"/i);
});

test("a reaction tap sends the preset kind for that tile and nothing typed", async function () {
  var view = await joined();
  byClass(view.root, "rm-tile")[1].click();
  var presets = byClass(view.root, "rm-react");
  assert.deepEqual(presets.map(function (b) { return b.getAttribute("data-kind"); }), ["clap", "heart", "fire"]);
  assert.deepEqual(presets.map(function (b) { return words(one(b, "rm-react-emoji")); }),
    SP.REACTIONS.map(function (r) { return r.emoji; }));
  presets[0].click();
  await settle();
  var sent = view.named("react");
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].body, { verb: "react", seat: SEAT, secret: SECRET, kind: "clap", to: MAYA });
  assert.equal(byClass(view.root, "rm-sheet").length, 0, "the sheet closes");
  assert.equal(view.named("state").length, 1, "and the room is read at once, to draw it");
});

test("Report sends one of four fixed reasons", async function () {
  var view = await joined();
  byClass(view.root, "rm-tile")[2].click();
  one(view.root, "rm-linkbtn").click();
  var reasons = byClass(view.root, "rm-reason");
  assert.deepEqual(reasons.map(function (b) { return b.getAttribute("data-reason"); }), ["name", "behaviour", "spam", "other"]);
  reasons[1].click();
  await settle();
  assert.deepEqual(view.named("report")[0].body,
    { verb: "report", seat: SEAT, secret: SECRET, target: SOFI, reason: "behaviour" });
  assert.match(words(one(view.root, "rm-toast")), /Reported/);
});

test("a reaction floats up once on its tile: the `to` tile, or the sender's when it is for everyone", async function () {
  var old = { id: 1, from: MAYA, to: SOFI, kind: "clap", at: iso(T0 - 20000) };
  var list = [old];
  var view = await joined({ server: {
    join: function () { return joinBody({ reactions: [old] }); },
    state: function () { return stateBody({ reactions: list.slice() }); }
  } });
  assert.equal(byClass(view.root, "rm-bubble").length, 0, "what was in the air before I sat down is not replayed");
  list.push({ id: 2, from: MAYA, to: ME, kind: "heart", at: iso(T0) }, { id: 3, from: SOFI, to: null, kind: "highfive", at: iso(T0) },
    { id: 4, from: SOFI, to: MAYA, kind: "<script>", at: iso(T0) });
  await view.page.poll();
  var tiles = byClass(view.root, "rm-tile");
  assert.deepEqual(byClass(tiles[0], "rm-bubble").map(words), [SP.REACTIONS[1].emoji], "to me: on my tile");
  assert.deepEqual(byClass(tiles[2], "rm-bubble").map(words), [SP.HIGH_FIVE.emoji], "to everyone: on the sender");
  assert.equal(byClass(tiles[1], "rm-bubble").length, 0, "an unknown kind draws nothing");
  await view.page.poll();
  assert.equal(byClass(view.root, "rm-bubble").length, 2, "the same reaction is never drawn twice");
  view.timers.run(2400);
  assert.equal(byClass(view.root, "rm-bubble").length, 0, "and it is taken out again");
});

test("'removed' clears the seat and the form never comes back for that link", async function () {
  var view = await joined({ server: { state: function () { return { ok: false, code: "removed" }; } } });
  assert.ok(view.storage.data[R.SEAT_KEY]);
  await view.page.poll();
  assert.equal(view.page.view(), "removed");
  assert.match(words(view.root), /The team owner removed you from this room\./);
  assert.equal(view.storage.data[R.SEAT_KEY], undefined, "the seat is gone from this tab");
  assert.equal(R.wasRemoved(view.storage, TOKEN), true);
  assert.equal(byClass(view.root, "rm-input").length, 0);
  assert.equal(all(view.root, function (n) { return n.tagName === "BUTTON"; }).length, 0, "no Join again, no Try again");

  // The same tab, the same link, opened again (a reload): still the card, and no request at all.
  var again = open({ storage: view.storage });
  await settle();
  assert.equal(again.page.view(), "removed");
  assert.equal(again.calls.length, 0);
  assert.equal(byClass(again.root, "rm-input").length, 0);
  assert.equal(byClass(again.root, "rm-btn--big").length, 0);

  // A different link in the same tab is its own room.
  var other = open({ storage: view.storage, hash: "#" + "cd".repeat(16) });
  await settle();
  assert.equal(other.page.view(), "door");
});

test("a reload keeps the seat: the room is read with the kept seat, not joined again", async function () {
  var first = await joined();
  var again = open({ storage: first.storage });
  await settle();
  assert.equal(again.page.view(), "room");
  assert.deepEqual(again.calls.map(function (c) { return c.name; }), ["state"]);
  assert.deepEqual(again.calls[0].body, { verb: "state", seat: SEAT, secret: SECRET });

  // A seat the server no longer knows goes back to the front door, quietly.
  var stale = open({ storage: first.storage, server: { state: function () { return { ok: false, code: "gone" }; } } });
  await settle();
  assert.equal(stale.page.view(), "door");
  assert.equal(stale.storage.data[R.SEAT_KEY], undefined);
});

test("Leave is one tap: the seat is given up and forgotten, and the door is offered again", async function () {
  var view = await joined();
  one(view.root, "rm-leave").click();
  await settle();
  assert.deepEqual(view.named("leave")[0].body, { verb: "leave", seat: SEAT, secret: SECRET });
  assert.equal(view.storage.data[R.SEAT_KEY], undefined);
  assert.equal(view.page.view(), "left");
  assert.equal(view.timers.waiting(R.POLL_MS).length, 0, "nothing is read after leaving");
  assert.equal(ticking(view), 0, "no clock ticks after leaving");
});

test("when the session ends: 'You locked in N minutes with <team>' and ONE button, the app; the high-five a quiet tap", async function () {
  var view = await joined({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148",
    server: { state: function () { return { ok: false, code: "ended" }; } }
  });
  view.clock.now = T0 + 25 * 60000 + 5000;
  await view.page.poll();
  assert.equal(view.page.view(), "ended");
  assert.match(words(view.root), /You locked in 25 minutes with Night Owls\. \uD83C\uDF89/);
  assert.match(words(view.root), /That session is over\./, "the timer ran out: nobody is named for ending it");
  assert.equal(words(one(view.root, "rm-offer-head")), "Start your own Lock In");
  assert.equal(words(one(view.root, "rm-offer-sub")), "Free on iPhone and iPad. Your own timer, your own friends.");
  assert.equal(view.storage.data[R.SEAT_KEY], undefined);
  assert.equal(view.storage.data[R.MINE_KEY], undefined, "nothing about this room is kept after it");
  var buttons = byClass(view.root, "rm-btn");
  assert.equal(buttons.length, 1, "ONE button");
  assert.equal(words(buttons[0]), "Get it on the App Store");
  assert.equal(buttons[0].href, R.APP_STORE_URL);
  assert.doesNotMatch(words(view.root), /sign up|create an account|make a free account|email/i, "no sign-up wall, no email asked");
  var tap = one(view.root, "rm-five");
  assert.equal(words(tap), SP.HIGH_FIVE.emoji + " High-five everyone");
  tap.fire("click");
  tap.fire("click");
  await settle();
  var sent = view.named("react");
  assert.equal(sent.length, 1, "one tap, one high-five");
  assert.deepEqual(sent[0].body, { verb: "react", seat: SEAT, secret: SECRET, kind: "highfive", to: null });
  // "Maybe later" folds the offer to one calm line, and nothing else moves.
  one(view.root, "rm-later").click();
  assert.equal(byClass(view.root, "rm-btn").length, 0, "the door is folded away");
  assert.match(words(one(view.root, "rm-offer")), /^Okay\. Good work today\.$/);
  assert.equal(view.page.view(), "ended");
});

test("the end after a refresh still knows the minutes and the team; on a computer the door is the download", async function () {
  var first = await joined();
  var again = open({ storage: first.storage, now: T0 + 12 * 60000, server: { state: function () { return { ok: false, code: "ended" }; } } });
  await settle();
  assert.equal(again.page.view(), "ended");
  assert.match(words(again.root), /You locked in 12 minutes with Night Owls\./);
  assert.match(words(again.root), /Night Owls ended it a little early\./, "ended before its timer: the host is named, kindly");
  assert.equal(words(one(again.root, "rm-btn")), "Download Makullveny");
  assert.equal(words(one(again.root, "rm-offer-sub")), "Free for Mac, Windows and Linux.");
});

test("leaving early still counts the minutes, offers Join again first and the one offer under it", async function () {
  var view = await joined({ userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile" });
  view.clock.now = T0 + 9 * 60000;
  one(view.root, "rm-leave").click();
  await settle();
  assert.equal(view.page.view(), "left");
  assert.match(words(view.root), /You locked in 9 minutes with Night Owls\./);
  assert.equal(words(one(view.root, "rm-btn")), "Join again");
  assert.equal(words(one(view.root, "rm-offer-head")), "Start your own Lock In");
  var door = one(one(view.root, "rm-offer"), "rm-ghost");
  assert.equal(words(door), "Get it for your computer");
  assert.equal(door.href, "../#download");
  assert.equal(view.storage.data[R.MINE_KEY], undefined, "nothing about this room is kept after leaving");
});

test("a dead link and a removed guest: one calm line to start your own in the app, no Start button here", async function () {
  var gone = open({ server: { peek: function () { return { ok: false, code: "gone" }; } } });
  await settle();
  assert.equal(gone.page.view(), "gone");
  assert.match(words(gone.root), /Ask whoever sent it for a new link\./);
  assert.equal(words(one(gone.root, "rm-offer-head")), "Start your own Lock In");
  assert.equal(words(one(gone.root, "rm-ghost")), "Download Makullveny");
  assert.equal(byClass(gone.root, "rm-later").length, 0, "nothing to fold on a page that is only the offer");
});

test("the timer: a countdown on the SERVER's clock, or a count-up from my own seat with 'No timer'", async function () {
  assert.equal(R.clockText(25 * 60000, true), "25:00");
  // DOWN, as the app's src/teamLockIn.js clockText does (2026-12-07): the
  // browser and the app show the same second.
  assert.equal(R.clockText(24 * 60000 + 59999, true), "24:59");
  assert.equal(R.clockText(61000, true), "1:01");
  assert.equal(R.clockText(3723000, true), "1:02:03");
  assert.equal(R.clockText(-5, true), "0:00");
  assert.equal(R.clockText(72 * 60000 + 4999, false), "1:12:04");

  // This device's clock is 90 seconds fast; the room is not.
  var skewed = await joined({ now: T0 + 90000 });
  assert.equal(words(one(skewed.root, "rm-clock")), "25:00");
  assert.equal(words(one(skewed.root, "rm-timer-label")), "Focus timer");
  skewed.clock.now += 61000;
  skewed.page.tick();
  assert.equal(words(one(skewed.root, "rm-clock")), "23:59");

  var endless = await joined({ server: {
    join: function () { return joinBody({ endless: true, ends_at: iso(T0 + 86400000) }); }
  } });
  assert.equal(words(one(endless.root, "rm-timer-label")), "No timer");
  assert.equal(words(one(endless.root, "rm-clock")), "0:00");
  endless.clock.now += 125000;
  endless.page.tick();
  assert.equal(words(one(endless.root, "rm-clock")), "2:05");
});

test("the room is read every 10 seconds, only while the tab is looked at", async function () {
  var view = await joined();
  assert.equal(R.POLL_MS, 10000);
  assert.equal(view.timers.waiting(R.POLL_MS).length, 1);
  assert.equal(view.named("state").length, 0);
  view.timers.run(R.POLL_MS);
  await settle();
  assert.equal(view.named("state").length, 1);
  assert.equal(view.timers.waiting(R.POLL_MS).length, 1, "and the next read is set");

  view.doc.visibilityState = "hidden";
  view.doc.fire("visibilitychange");
  assert.equal(view.timers.waiting(R.POLL_MS).length, 0, "hidden: no 10 s read");
  // Hidden (studying in another tab): ONE read a minute, so the server's
  // "still here" (seen_at, 3 minutes) holds and the host keeps my tile
  // (2026-12-07: a hidden tab used to vanish from the host's room).
  assert.equal(R.HIDDEN_POLL_MS, 60000);
  assert.equal(view.timers.waiting(R.HIDDEN_POLL_MS).length, 1, "hidden: one slow read waiting");
  assert.equal(ticking(view), 0, "hidden: no ticking clock");
  await view.page.poll();
  assert.equal(view.timers.waiting(R.POLL_MS).length, 0, "an answer that lands while hidden sets no 10 s read");
  assert.equal(view.timers.waiting(R.HIDDEN_POLL_MS).length, 1, "only the next slow one");
  assert.equal(ticking(view), 0, "and starts no clock");

  view.doc.visibilityState = "visible";
  view.doc.fire("visibilitychange");
  await settle();
  assert.equal(view.named("state").length, 3, "seen again: read at once");
  assert.equal(view.timers.waiting(R.POLL_MS).length, 1);
  assert.equal(view.timers.waiting(R.HIDDEN_POLL_MS).length, 0);
  assert.equal(ticking(view), 1);

  // A dropped connection keeps the room and keeps trying.
  view.server.state = function () { throw new TypeError("Failed to fetch"); };
  await view.page.poll();
  assert.equal(view.page.view(), "room");
  assert.match(words(one(view.root, "rm-toast")), /Reconnecting/);
});

test("a refresh updates tiles in place: nobody is drawn twice, and whoever left goes", async function () {
  var people = stateBody().people;
  var view = await joined({ server: { state: function () { return stateBody({ people: people }); } } });
  var before = byClass(view.root, "rm-tile");
  await view.page.poll();
  await view.page.poll();
  var after = byClass(view.root, "rm-tile");
  assert.equal(after.length, 3);
  assert.ok(after[1] === before[1], "the same node, not a rebuilt one");
  people = people.map(function (p) { return p.id === SOFI ? Object.assign({}, p, { left: true }) : p; });
  await view.page.poll();
  assert.deepEqual(byClass(view.root, "rm-tile").map(function (t) { return t.getAttribute("data-id"); }), [ME, MAYA]);
});

test("the disc behind each animal is the avatar's own pale ground, as in the app", function () {
  // Owner, 2026-11-18: "that background is part of the avatar!" The seven
  // colours are the app's (src/avatarChoices.js `ground`), by the same digit.
  assert.deepEqual(R.AVATAR_GROUNDS, { 1: "#dcefdc", 2: "#dff0d8", 3: "#cfe3f4", 4: "#e3eef8", 5: "#e6f0dc", 6: "#f6dcec", 7: "#f8e7db", 8: "#dcd2f2" });
  var js = fs.readFileSync(path.join(ROOT, "room", "room.js"), "utf8");
  assert.match(js, /disc\.style\.setProperty\("--rm-face-ground", ground\)/);
  var css = fs.readFileSync(path.join(ROOT, "room", "room.css"), "utf8");
  assert.match(css, /\.rm-face \{[^}]*background: var\(--rm-face-ground, #2f241b\);/);
});

test("avatar 0 is the dove (the app's default face since 2026-12-08), the same for every seed, never a letter", function () {
  [1, 2, 3, 4, 5, 6, 7].forEach(function (id) {
    assert.equal(R.faceId(id, "anything"), id);
    assert.ok(fs.existsSync(path.join(ROOT, "room", "avatars", R.AVATAR_FILES[id])), R.AVATAR_FILES[id]);
  });
  assert.ok(fs.existsSync(path.join(ROOT, "room", "avatars", R.AVATAR_FILES[8])), R.AVATAR_FILES[8]);
  assert.equal(R.AVATAR_GROUNDS[8], "#dcd2f2");
  var seeds = ["makullveny", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "", null, "Zed"];
  seeds.forEach(function (seed) {
    assert.equal(R.faceId(0, seed), 8, String(seed));
    assert.equal(R.faceId(99, seed), 8, "an id this page has no picture for is the default too");
  });
  assert.doesNotMatch(source, /charAt\(0\)/, "no initial is ever drawn");
});

test("the five places, their names and both pictures of each", function () {
  assert.deepEqual(SP.PLACES.map(function (p) { return [p.key, p.name]; }), [
    ["cabin", "The Cabin"], ["reading-room", "The Reading Room"], ["night-train", "The Night Train"],
    ["rainy-cafe", "The Rainy Café"], ["lantern-study", "The Lantern Study"]
  ]);
  SP.KEYS.forEach(function (key) {
    assert.equal(R.artSrc(key, false), "./art/" + key + "-landscape.jpg");
    assert.equal(R.artSrc(key, true), "./art/" + key + "-portrait.jpg");
    ["landscape", "portrait"].forEach(function (shape) {
      var file = path.join(ROOT, "room", "art", key + "-" + shape + ".jpg");
      assert.ok(fs.existsSync(file), file);
      var head = fs.readFileSync(file).subarray(0, 3);
      assert.deepEqual([head[0], head[1], head[2]], [0xff, 0xd8, 0xff], "a real JPEG");
    });
  });
  assert.equal(R.artSrc("moon-base", false), "");
});

test("the art is portrait on a tall screen, landscape on a wide one, and decoded before it is shown", async function () {
  var wide = open({ width: 1280, height: 800 });
  await settle();
  assert.equal(one(wide.root, "rm-art-img").src, "./art/cabin-landscape.jpg");
  var phone = open({ width: 402, height: 874 });
  await settle();
  assert.equal(one(phone.root, "rm-art-img").src, "./art/cabin-portrait.jpg");
  assert.match(source, /img\.decode\(\)\.then\(show, show\)/);
});

test("the answer shape: the server's words never pass through, only a code this page knows", function () {
  assert.deepEqual(R.answerFor(200, { ok: false, code: "locked", message: "secret detail" }), { ok: false, code: "locked" });
  assert.deepEqual(R.answerFor(200, { ok: false, code: "something_new" }), { ok: false, code: "gone" });
  assert.deepEqual(R.answerFor(200, null), { ok: false, code: "gone" });
  assert.deepEqual(R.answerFor(200, [1]), { ok: false, code: "gone" });
  assert.deepEqual(R.answerFor(404, { code: "PGRST202" }), { ok: false, code: "gone" });
  assert.deepEqual(R.answerFor(401, {}), { ok: false, code: "gone" });
  assert.deepEqual(R.answerFor(429, {}), { ok: false, code: "too_fast" });
  assert.deepEqual(R.answerFor(503, {}), { ok: false, code: "offline" });
  assert.deepEqual(R.answerFor(0, null), { ok: false, code: "offline" });
  assert.equal(R.answerFor(200, { ok: true, place: "cabin" }).place, "cabin");
});

test("one pinned address: config, the script and the page's connect-src agree; no key in this repo", async function () {
  var readConfig = configFrom(readConfigSource, "MAKULLVENY_READER_CONFIG");
  assert.equal(CONFIG.apiUrl, API_URL);
  assert.equal(new URL(CONFIG.apiUrl).origin, new URL(readConfig.apiUrl).origin, "the same project as read/, u/, g/ and team/");
  assert.deepEqual(R.ALLOWED_API_ORIGINS, ["https://ddbksawvchsauiuiwvrl.supabase.co"]);

  // The config is ONE address and nothing else: no key field of any name.
  assert.deepEqual(Object.keys(CONFIG), ["apiUrl"]);
  var configCode = configSource.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(configCode, /key|sb_|eyJ|service_role|secret|token|rest\/v1/i);
  assert.doesNotMatch(source, /sb_publishable|sb_secret|eyJhbGci|service_role/);
  assert.doesNotMatch(source, /apikey|authorization|bearer|publishableKey|rest\/v1|mak_place_|p_token|p_seat|p_secret/i,
    "the page speaks to the edge function only, and never builds a key header");

  assert.equal(R.apiAddress(CONFIG), API_URL);
  ["https://evil.example/functions/v1/mak-room", "http://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-room",
    "https://ddbksawvchsauiuiwvrl.supabase.co.evil.com/functions/v1/mak-room",
    "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-share",
    "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-room/x",
    "https://ddbksawvchsauiuiwvrl.supabase.co/rest/v1/rpc/",
    "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-room?x=1",
    "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-room#x", "", null].forEach(function (url) {
    assert.equal(R.apiAddress({ apiUrl: url }), "", String(url));
  });
  assert.equal(R.apiAddress({ rpcUrl: API_URL }), "", "the old field is not read");

  var csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /style-src 'self'(;|$)/);
  // A study room's class banner (2026-12-18, N9): the app's four picture
  // hosts and nothing else; never a bare https:.
  assert.match(csp, /img-src 'self' https:\/\/\*\.giphy\.com https:\/\/\*\.tenor\.com https:\/\/i\.imgur\.com https:\/\/upload\.wikimedia\.org(;|$)/);
  assert.doesNotMatch(csp, /\shttps:(\s|;|$)|http:/);
  assert.match(csp, /form-action 'none'/);
  assert.equal(/connect-src ([^;]+)/.exec(csp)[1].trim(), R.ALLOWED_API_ORIGINS.join(" "));

  // A config that names another origin sends nothing anywhere.
  var view = open({ config: { apiUrl: "https://evil.example/functions/v1/mak-room" } });
  await settle();
  assert.equal(view.calls.length, 0);
  assert.equal(view.page.view(), "gone");
});

test("no request ever carries an apikey or Authorization header, even if a config is handed a key", async function () {
  // A whole visit, with a config that (wrongly) carries keys under three names.
  var view = await joined({ config: { apiUrl: API_URL, publishableKey: "test-publishable", apikey: "test-key", key: "k" } });
  byClass(view.root, "rm-tile")[1].click();
  await settle();
  byClass(view.root, "rm-react")[0].click();
  await settle();
  await view.page.poll();
  one(view.root, "rm-leave").click();
  await settle();
  var verbs = view.calls.map(function (c) { return c.name; });
  ["peek", "join", "react", "state", "leave"].forEach(function (verb) {
    assert.ok(verbs.indexOf(verb) >= 0, verb + " was sent");
  });
  view.calls.forEach(function (c) {
    assert.equal(c.url, API_URL);
    assert.equal(c.init.method, "POST");
    assert.equal(c.init.credentials, "omit");
    assert.deepEqual(Object.keys(c.init.headers), ["Content-Type"]);
    assert.doesNotMatch(JSON.stringify(c.init.headers) + c.init.body, /test-publishable|test-key/);
    assert.equal(c.body.verb, c.name);
    assert.doesNotMatch(Object.keys(c.body).join(" "), /p_/);
  });
});

test("the page: no index, no referrer, no cookie, no analytics, the name in no address, and the six verbs only", function () {
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.doesNotMatch(html, /style="|onclick=|<script>(?!<)/, "no inline style or script (the CSP forbids both)");
  var order = ["./config.js", "./teamNameCheck.js", "./studyPlaces.js", "./room.js"].map(function (src) {
    var at = html.indexOf('<script src="' + src + '"></script>');
    assert.ok(at > 0, src);
    return at;
  });
  assert.deepEqual(order.slice().sort(function (a, b) { return a - b; }), order, "teamNameCheck loads before studyPlaces, room.js last");
  assert.doesNotMatch(source, /document\.cookie|localStorage|gtag|analytics|sendBeacon|console\.|innerHTML|insertAdjacentHTML|eval\(/);
  assert.doesNotMatch(source, /location\.(?:href|search)\s*=|history\.replaceState/, "the token stays in the fragment");
  // The name step's own history entry carries NO address (two arguments), so the token stays in the fragment.
  (source.match(/pushState\([^)]*\)/g) || []).forEach(function (call) {
    assert.equal(call.split(",").length, 2, "pushState with no URL: " + call);
  });
  assert.deepEqual(R.VERBS, ["peek", "join", "state", "react", "leave", "report"]);
  var footer = /<footer[\s\S]*<\/footer>/.exec(html)[0];
  ["../privacy/", "../community-guidelines/", "../terms/"].forEach(function (href) {
    assert.ok(footer.indexOf('href="' + href + '"') > 0, href);
    assert.ok(fs.existsSync(path.join(ROOT, href.replace("../", ""), "index.html")), href);
  });
});

test("calm: nothing loops, and reduced motion stops the two things that move", function () {
  assert.doesNotMatch(css, /infinite/);
  var animated = css.match(/animation:\s*[a-z-]+ /g) || [];
  assert.equal(animated.length, 2, "the art's one fade and the bubble's one rise");
  var reduced = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(css);
  assert.ok(reduced);
  assert.match(reduced[1], /\.rm-art-img, \.rm-bubble \{ animation: none; \}/);
  assert.doesNotMatch(css, /url\((?!"\.\.\/assets\/site\/fonts\/)/, "no picture or font from anywhere but this site's own fonts");
});

test("the copies of the app's rules are whole: places, the name rule, the faces, the reactions", function () {
  ["PLACES", "placeFor", "guestName", "GUEST_AVATARS", "guestAvatar", "REACTIONS", "HIGH_FIVE", "sessionTimeText",
    "tileLayout", "freshReactions", "orderPeople"].forEach(function (name) { assert.ok(SP[name] != null, name); });
  var check = require(path.join("..", "room", "teamNameCheck.js"));
  assert.equal(typeof check.isBlocked, "function");
  assert.deepEqual(SP.guestName("Robin"), { ok: true, name: "Robin" });
  assert.deepEqual(SP.GUEST_AVATARS.slice(), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(SP.REACTIONS.map(function (r) { return r.key; }), ["clap", "heart", "fire"]);
  assert.equal(SP.sessionTimeText(iso(T0 - 30000), T0), "just joined");
});

test("?demo=1 is the only thing that swaps the network for sample people", async function () {
  assert.equal(R.isDemo("?demo=1"), true);
  assert.equal(R.isDemo("?x=2&demo=1&view=room"), true);
  ["", "?demo=0", "?demo=11", "?nodemo=1", "?demo", "#demo=1"].forEach(function (search) {
    assert.equal(R.isDemo(search), false, search);
  });

  var door = open({ search: "?demo=1", hash: "" });
  await settle();
  assert.equal(door.page.view(), "door");
  assert.equal(door.calls.length, 0, "the demo never touches the network");
  assert.match(words(door.root), /Demo: sample people/);
  typeName(door, "Robin");
  one(door.root, "rm-btn--big").click();
  await settle();
  assert.equal(door.page.view(), "room");
  assert.equal(door.calls.length, 0);
  assert.deepEqual(door.storage.data, {}, "and keeps nothing");

  var room = open({ search: "?demo=1&view=room&place=night-train&people=14", hash: "" });
  await settle();
  assert.equal(room.page.view(), "room");
  assert.equal(words(one(room.root, "rm-place")), "The Night Train");
  assert.equal(byClass(room.root, "rm-tile").length, 15);

  var end = open({ search: "?demo=1&view=end", hash: "" });
  await settle();
  assert.equal(end.page.view(), "ended");

  // Without it, the same address is an ordinary link with no token.
  var plain = open({ search: "?view=room", hash: "" });
  await settle();
  assert.equal(plain.page.view(), "gone");
  assert.equal(byClass(plain.root, "rm-demo").length, 0);
});

test("a phone (402 px): two columns that fit, and a tall room keeps everyone in a grid that scrolls", async function () {
  var people = [];
  for (var i = 0; i < 30; i += 1) {
    people.push({ id: "g:" + ("00000000" + i).slice(-8) + "-0000-4000-8000-000000000000", name: "Guest" + i, avatar_id: (i % 7) + 1,
      seed: String(i), guest: true, joined_at: iso(T0 - i * 60000), left: false });
  }
  var view = await joined({ width: 402, height: 874, server: {
    join: function () { return joinBody({ people: people }); }
  } });
  var grid = one(view.root, "rm-grid");
  var tile = parseInt(grid.style.props["--tile"], 10);
  var gap = parseInt(grid.style.props["--gap"], 10);
  var cols = parseInt(grid.style.props["--cols"], 10);
  assert.ok(cols * tile + (cols - 1) * gap <= 402 - 32, cols + " x " + tile + " fits inside the gutters");
  assert.equal(byClass(view.root, "rm-tile").length, 31, "everyone has a tile");
  assert.match(css, /\.rm-grid \{[^}]*overflow-y: auto/);
  assert.match(css, /body \{[^}]*overflow-x: hidden/);
  assert.match(css, /@media \(max-width: 759px\) \{[\s\S]*\.rm-timer \{ order: -1;/, "the timer sits on top");
});

// ---- "Open in the Makullveny app" (2026-12-01) ----

var IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
var IPAD_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";

test("Open in the Makullveny app: offered beside the doors on an iPhone or iPad only, never on a computer", async function () {
  assert.equal(R.canOpenApp(IPHONE_UA, 5), true);
  assert.equal(R.canOpenApp(IPAD_UA, 5), true, "iPadOS asks for the desktop site; a touch Mac is an iPad");
  assert.equal(R.canOpenApp(IPAD_UA, 0), false, "a real Mac");
  assert.equal(R.canOpenApp("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 0), false);
  assert.equal(R.canOpenApp("Mozilla/5.0 (Linux; Android 14) Mobile", 5), false);
  assert.equal(R.appRoomLink(TOKEN), "makullveny://room/" + TOKEN);
  assert.equal(R.appRoomLink("nope"), "");

  var phone = open({ userAgent: IPHONE_UA, width: 402, height: 874 });
  await settle();
  var doors = one(phone.root, "rm-doors");
  assert.equal(byClass(doors, "rm-app-door").length, 1, "in the doors' own row");
  assert.equal(byClass(doors, "rm-guest-door").length, 1, "both doors still there");
  assert.equal(byClass(doors, "rm-account-door").length, 1);
  assert.equal(words(one(phone.root, "rm-app-door")), "Open in the Makullveny app");
  assert.equal(byClass(phone.root, "rm-app-line").length, 0, "says nothing about the app until pressed (hidden)");
  assert.deepEqual(phone.navigated, [], "NEVER by itself");

  var ipad = open({ userAgent: IPAD_UA, maxTouchPoints: 5 });
  await settle();
  assert.equal(byClass(ipad.root, "rm-app-door").length, 1);
  var signedIn = open({ userAgent: IPHONE_UA, me: { username: "robin_k", displayName: "Robin Kim", avatarId: 4 } });
  await settle();
  assert.equal(byClass(signedIn.root, "rm-app-door").length, 1, "beside Join as <name> too");

  var computer = open({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
  await settle();
  assert.equal(byClass(computer.root, "rm-app-door").length, 0);
});

test("pressed: the app link for THIS room, once; if the app has not come forward in 1.5 s, one line points back at the doors", async function () {
  var view = open({ userAgent: IPHONE_UA });
  await settle();
  var sent = view.calls.length;
  one(view.root, "rm-app-door").click();
  assert.deepEqual(view.navigated, ["makullveny://room/" + TOKEN]);
  assert.equal(byClass(view.root, "rm-app-line").length, 0, "nothing said while it tries (hidden)");
  view.timers.run(R.APP_TRY_MS);
  var line = one(view.root, "rm-app-line");
  assert.equal(line.hidden, false);
  assert.equal(words(line), "Don’t have the app? Join right here.");
  assert.equal(view.page.view(), "door", "the page is still here: no error page, no redirect");
  assert.equal(view.calls.length, sent, "nothing sent to the room");
  assert.equal(view.navigated.length, 1, "no loop: tried once per press");
  // The doors still work right here.
  one(view.root, "rm-guest-door").click();
  assert.equal(byClass(view.root, "rm-input").length, 1);
});

test("pressed and the app came forward (the page was hidden): no line, nothing else happens", async function () {
  var view = open({ userAgent: IPHONE_UA });
  await settle();
  one(view.root, "rm-app-door").click();
  view.doc.visibilityState = "hidden";
  view.doc.fire("visibilitychange");
  view.doc.visibilityState = "visible";
  view.doc.fire("visibilitychange");
  view.timers.run(R.APP_TRY_MS);
  assert.equal(byClass(view.root, "rm-app-line").length, 0, "hidden");
  assert.deepEqual(view.navigated, ["makullveny://room/" + TOKEN]);
});

test("in Spanish too, and no app door on a dead link", async function () {
  var es = open({ userAgent: IPHONE_UA, language: "es-MX" });
  await settle();
  assert.equal(words(one(es.root, "rm-app-door")), "Abrir en la app de Makullveny");
  one(es.root, "rm-app-door").click();
  es.timers.run(R.APP_TRY_MS);
  assert.equal(words(one(es.root, "rm-app-line")), "¿No tienes la app? Únete aquí mismo.");
  var gone = open({ userAgent: IPHONE_UA, server: { peek: function () { return { ok: false, code: "gone" }; } } });
  await settle();
  assert.equal(byClass(gone.root, "rm-app-door").length, 0);
});

// KEEP THIS TEST LAST: it reads what every test above sent.
test("across every test above, no request carried a key header or went to a second address", function () {
  assert.deepEqual(STRAY_REQUESTS, []);
});

test("a script error while opening never leaves a blank or a stuck 'Opening…': one calm line and a way to try again", function () {
  var doc = fakeDocument();
  var root = doc.createElement("main");
  var page = R.start(root, { document: doc, mountWith: function () { throw new Error("boom"); } });
  assert.equal(page, null);
  assert.match(words(root), /This room could not open\. Refresh the page to try again\./);
  assert.doesNotMatch(words(root), /boom|Error/);
  var es = doc.createElement("main");
  R.start(es, { document: doc, language: "es-MX", mountWith: function () { throw new Error("boom"); } });
  assert.match(words(es), /Esta sala no pudo abrirse\. Recarga la página para intentarlo de nuevo\./);
});

test("signed out in another tab on a shared computer: the door stops saying 'Join as <their name>' at once", async function () {
  var who = { username: "robin_k", displayName: "Robin Kim", avatarId: 4 };
  var listeners = {};
  var win = { addEventListener: function (t, f) { (listeners[t] = listeners[t] || []).push(f); }, removeEventListener: function () {} };
  var view = open({ window: win, me: null });
  // me() reads through o.me each call: start signed in, then sign out.
  view = open({ window: win, me: who });
  await settle();
  assert.equal(words(one(view.root, "rm-btn--big")), "Join as Robin");
  for (var key in who) delete who[key];
  (listeners.storage || []).forEach(function (f) { f({ key: "makullveny.me.v1" }); });
  assert.equal(words(one(view.root, "rm-btn--big")), "Join as a guest");
  assert.equal(byClass(view.root, "rm-account-door").length, 1);
});

// ------------------------------------------- the guest link, walked (2026-12-07) ---
/* Measured in a real browser beside the real app (Makullveny's
   docs/decisions/friends/2026-12-07-the-guest-link-walked-end-to-end.md):
   the page's timer read 1-3 s more than the app's; a hidden tab vanished
   from the host's room after 3 minutes. A tab closed and opened again is a
   new seat ON PURPOSE: keeping it would need localStorage, which this page
   never uses (the "no cookie, no analytics" test below); the old tile
   leaves the host's room within 3 minutes, and a browser's own "reopen
   closed tab" brings this tab's seat back. */

test("the clock: half the round trip, the shortest of the last five, and a device clock that jumps is followed at once", function () {
  // The app's own rule (src/teamLockIn.js offsetFrom / bestOffset).
  assert.deepEqual(R.offsetFrom(10000, 1000, 1800), { offset: 8600, rtt: 800 });
  assert.equal(R.offsetFrom(10000, 1000, 1000 + R.MAX_RTT_MS + 1), null, "a reply slower than 5 s says nothing");
  assert.equal(R.offsetFrom(NaN, 1000, 1800), null);
  assert.equal(R.offsetFrom(10000, 1800, 1000), null);
  var kept = [];
  [{ offset: 500, rtt: 900 }, { offset: 420, rtt: 120 }, { offset: 470, rtt: 400 }].forEach(function (s) { kept = R.addSample(kept, s); });
  assert.equal(R.bestOffset(kept), 420, "the shortest round trip wins");
  for (var i = 0; i < 6; i += 1) kept = R.addSample(kept, { offset: 450, rtt: 300 });
  assert.equal(kept.length, 5, "five kept");
  // The device's clock was set 3 minutes back while the page was open: the
  // newest answer disagrees with every kept one by far more than a round
  // trip, so the old ones are dropped and the new one is the clock.
  kept = R.addSample(kept, { offset: 180450, rtt: 700 });
  assert.equal(R.bestOffset(kept), 180450);
  assert.equal(kept.length, 1);
  assert.equal(R.bestOffset([]), 0);
});

test("the shown second is the app's: rounded down, on the server's clock, network delay taken out", async function () {
  // This device is a minute slow; each answer spends 0.4 s going and 0.4 s
  // coming back. The server stamps 25:00.000 left; by the time the answer is
  // here 0.4 s more have gone: the app shows 24:59, and so must this page.
  var view = open({ now: T0 - 60400, uplink: 400, downlink: 400, server: {
    peek: function () { return peekBody({ server_now: iso(T0) }); }
  } });
  await settle();
  assert.equal(words(one(view.root, "rm-door-timer")), "24:59 left");
});

test("the clock ticks ON the second: its next tick is set for the moment the shown second changes", async function () {
  var view = await joined({ server: {
    peek: function () { return peekBody({ server_now: iso(T0 + 300) }); },
    join: function () { return joinBody({ server_now: iso(T0 + 300) }); }
  } });
  assert.equal(words(one(view.root, "rm-clock")), "24:59", "24:59.7 left");
  assert.equal(view.timers.waiting(700 + R.TICK_SLACK_MS).length, 1, "the next tick lands just after the second turns");
  view.clock.now += 700 + R.TICK_SLACK_MS;
  view.timers.run(700 + R.TICK_SLACK_MS);
  assert.equal(words(one(view.root, "rm-clock")), "24:58");
  assert.equal(view.timers.waiting(980 + R.TICK_SLACK_MS).length, 1, "and the one after, when 24:58 turns");
  assert.equal(ticking(view), 1, "one clock, never two");
  // The door's clock too.
  var door = open({ server: { peek: function () { return peekBody({ server_now: iso(T0 + 250) }); } } });
  await settle();
  assert.equal(door.timers.waiting(750 + R.TICK_SLACK_MS).length, 1);
});

test("Spanish in the room too: (tú), 'acaba de entrar', '+N más aquí', and a failed cheer", async function () {
  var view = await joined({ language: "es-ES", server: { react: function () { return { ok: false, code: "bad_input" }; } } });
  var tiles = byClass(view.root, "rm-tile");
  assert.equal(words(one(tiles[0], "rm-name")), "Robin (tú)");
  assert.equal(words(one(tiles[0], "rm-time")), "acaba de entrar");
  tiles[1].click();
  byClass(view.root, "rm-react")[0].click();
  await settle();
  assert.equal(words(one(view.root, "rm-toast")), "No funcionó. Inténtalo de nuevo.");
  var many = [];
  for (var i = 0; i < 90; i += 1) many.push({ id: "g:" + ("00000000" + i).slice(-8) + "-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Guest" + i, avatar_id: 2, seed: "s" + i, guest: true, joined_at: iso(T0), left: false });
  var crowd = await joined({ language: "es-ES", width: 402, height: 700, server: { join: function () { return joinBody({ people: many }); } } });
  assert.match(words(one(crowd.root, "rm-tile--more")), /^\+\d+ más aquí$/);
});

test("a full room says when to try, once, and offers one Try again", async function () {
  var view = open({ server: { join: function () { return { ok: false, code: "full" }; } } });
  await settle();
  typeName(view, "Robin");
  one(view.root, "rm-btn--big").click();
  await settle();
  assert.equal(view.page.view(), "full");
  assert.equal(words(one(view.root, "rm-lead")), "Try again in a little while.");
  assert.equal((words(view.root).match(/Try again/g) || []).length, 2, "the line and the one button, never the button's words twice");
  assert.equal(R.ES["Try again in a little while."], "Inténtalo de nuevo en un rato.");
});


// ------------------------------------------- a study room's class banner ---
// Owner N9 (2026-12-18): a class seen on the website shows its GIF banner.
// mak_open_room_peek sends study.banner { link, still, still_only }.

var BANNER = { link: "https://media.giphy.com/media/abc123XYZ/giphy.gif", still: "https://media.giphy.com/media/abc123XYZ/giphy_s.gif", still_only: false };

test("a study room wears its class's banner behind the words: one layer, its still first, the GIF while shown", async function () {
  var view = open({ server: { peek: function () { return peekBody({ study: { code: "CHE 1150", exam: "Midterm", banner: BANNER } }); } } });
  await settle();
  var here = one(view.root, "rm-here");
  assert.match(here.className, /rm-here--banner/);
  var layer = one(here, "rm-banner");
  assert.equal(layer.getAttribute("aria-hidden"), "true");
  var img = one(layer, "rm-banner-still");
  assert.equal(img.referrerPolicy, "no-referrer");
  assert.equal(img.src, BANNER.link, "moving while the page is shown");
  view.doc.visibilityState = "hidden";
  view.doc.fire("visibilitychange");
  assert.equal(img.src, BANNER.still, "a hidden page rests on the still");
  // The words are all still there.
  assert.equal(one(here, "rm-place").textContent.length > 0, true);
});

test("a lapsed host's GIF is its still; a room with no banner, a bad link or a plain room draws none", async function () {
  var lapsed = open({ server: { peek: function () { return peekBody({ study: { code: "CHE 1150", exam: "Midterm", banner: Object.assign({}, BANNER, { still_only: true }) } }); } } });
  await settle();
  assert.equal(one(lapsed.root, "rm-banner-still").src, BANNER.still);
  [
    { study: null },
    { study: { code: "CHE 1150", exam: "Midterm" } },
    { study: { code: "X", exam: "Y", banner: { link: "https://evil.example/x.gif", still: "" } } },
    { study: { code: "X", exam: "Y", banner: { link: "http://media.giphy.com/media/a/giphy.gif" } } },
    { study: { code: "X", exam: "Y", banner: { link: "https://media.giphy.com/media/a/giphy.gif?cid=1" } } },
    { study: { code: "X", exam: "Y", banner: { link: "https://media1.tenor.com/m/a/cat.gif", still_only: true } } }
  ].forEach(function (extra) {
    assert.equal(R.bannerFrom(extra.study), null, JSON.stringify(extra));
  });
  var plain = open({});
  await settle();
  assert.equal(byClass(plain.root, "rm-banner").length, 0);
  assert.doesNotMatch(one(plain.root, "rm-here").className, /rm-here--banner/);
});

test("the banner adds no height: it is absolutely placed behind the words, with a veil", function () {
  var rule = /\.rm-banner \{([^}]*)\}/.exec(css);
  assert.ok(rule);
  assert.match(rule[1], /position: absolute/);
  assert.match(rule[1], /z-index: -1/);
  assert.match(rule[1], /pointer-events: none/);
  assert.match(css, /\.rm-banner-veil \{[^}]*background:/);
});
