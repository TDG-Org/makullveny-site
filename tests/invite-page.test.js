/*
  A FRIEND'S INVITE PAGE (i/, 2026-11-28). The app's friend invites
  (src/friendInviteModel.js inviteUrl in the Makullveny repo) make
  https://www.makullveny.com/i/#<CODE>. Invites are not in a released build
  yet, so the page must be honest for whoever arrives today: it offers the
  app and the @username way in, and promises no gift and no code box.
  Run with:  node --test
*/
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var vm = require("node:vm");

var ROOT = path.join(__dirname, "..");
var I = require(path.join("..", "i", "invite.js"));
var html = fs.readFileSync(path.join(ROOT, "i", "index.html"), "utf8");
var visible = html.replace(/<!--[\s\S]*?-->/g, "");

test("the code alphabet is the app's: 8 of A-Z and 2-9 without I, O, 0, 1", function () {
  assert.equal(I.normalizeCode("abcd-efgh"), "ABCDEFGH");
  assert.equal(I.normalizeCode(" K7QM W2XP "), "K7QMW2XP");
  assert.equal(I.normalizeCode("ABCDEFGI"), "", "I is not in the alphabet");
  assert.equal(I.normalizeCode("ABCDEFG0"), "", "0 is not in the alphabet");
  assert.equal(I.normalizeCode("ABCDEFG"), "");
  assert.equal(I.normalizeCode("ABCDEFGHJ"), "");
  assert.equal(String(I.CODE_PATTERN), "/^[A-HJ-NP-Z2-9]{8}$/");
});

test("the code comes from the fragment, and nothing else becomes a link", function () {
  assert.equal(I.codeFromHash("#K7QMW2XP"), "K7QMW2XP");
  assert.equal(I.codeFromHash("#k7qm-w2xp"), "K7QMW2XP");
  assert.equal(I.codeFromHash("#K7QM%2DW2XP"), "K7QMW2XP");
  assert.equal(I.codeFromHash("#K7QMW2XP\"><x"), "");
  assert.equal(I.codeFromHash("#%E0%A4%A"), "");
  assert.equal(I.codeFromHash(""), "");
  assert.equal(I.deepLink("k7qm-w2xp"), "makullveny://invite/K7QMW2XP");
  assert.equal(I.deepLink("nope"), "");
  assert.equal(I.formatCode("K7QMW2XP"), "K7QM-W2XP");
  assert.equal(I.DEEP_LINK_BASE, "makullveny://invite/", "the app's DEEP_LINK_BASE");
});

function fakeDoc() {
  var nodes = {};
  ["code", "codenote", "gift", "open"].forEach(function (id) { nodes[id] = { id: id, hidden: id !== "open", textContent: "", href: "makullveny://open" }; });
  return { nodes: nodes, getElementById: function (id) { return nodes[id] || null; } };
}

test("a good link shows the code big and points Open it at the invite", function () {
  var doc = fakeDoc();
  assert.equal(I.paint(doc, "#K7QMW2XP"), "K7QMW2XP");
  assert.equal(doc.nodes.code.textContent, "K7QM-W2XP");
  assert.equal(doc.nodes.code.hidden, false);
  assert.equal(doc.nodes.codenote.hidden, false);
  assert.equal(doc.nodes.gift.hidden, false, "the gift line shows with a good code");
  assert.equal(doc.nodes.open.href, "makullveny://invite/K7QMW2XP");
});

test("a broken link shows no code, and Open it only opens the app", function () {
  var doc = fakeDoc();
  assert.equal(I.paint(doc, "#<script>"), "");
  assert.equal(doc.nodes.code.hidden, true);
  assert.equal(doc.nodes.code.textContent, "");
  assert.equal(doc.nodes.codenote.hidden, true);
  assert.equal(doc.nodes.gift.hidden, true, "no code, no gift promised");
  assert.equal(doc.nodes.open.href, "makullveny://open");
});

test("the page offers the App Store first, then a computer, and the @username way in", function () {
  var store = visible.indexOf('href="https://apps.apple.com/app/id6822058954"');
  var desk = visible.indexOf('href="../#download"');
  assert.ok(store > 0 && desk > store, "App Store first, then the download section");
  assert.match(visible, />Download on the App Store</);
  assert.match(visible, /add your friend in Friends by their @username/);
  assert.match(visible, /<a id="open" href="makullveny:\/\/open">Open it<\/a>/);
});

test("honest: no bench, no code box promised; the ONE gift line names no numbers (2026-12-19)", function () {
  var gift = visible.match(/<p class="fine" id="gift" hidden>([^<]*)<\/p>/);
  assert.ok(gift, "the gift line is there, hidden until a code shows");
  assert.equal(gift[1], "You both get a gift when you finish your first Lock In: Selah coins and AI credits.");
  var words = visible.replace(gift[0], "") + fs.readFileSync(path.join(ROOT, "i", "invite.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(words.replace(/getElementById\("gift"\)/g, ""), /bench|gift|reward|free coins|diamond|\d,?\d{3} coins/i);
  assert.doesNotMatch(words, /Have an invite code|enter (the|this) code|paste (the|this) code|use (the|this) code/i);
  assert.doesNotMatch(words, /\bAndroid\b|\biPad\b/);
});

/* font-src 'self' since 2026-12-21: the shared small.css brings the site's own
   Lora and Manrope. Still nothing from anywhere else. */
test("same strict CSP: no inline style or script; its ONE network call is the pinned app server (2026-12-18, ../invite-card.js)", function () {
  assert.match(html, /default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src https:\/\/ddbksawvchsauiuiwvrl\.supabase\.co;/);
  assert.match(html, /<script src="\.\.\/read\/config\.js"><\/script>\s*<script src="\.\.\/invite-card\.js"><\/script>/);
  assert.doesNotMatch(html, /<style|<script>(?!<)|style="/);
  assert.match(html, /<script src="\.\/invite\.js"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="\.\/invite\.css">/);
  assert.match(html, /<meta name="robots" content="noindex, follow">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
});

test("the tap targets are buttons at least 44 px tall", function () {
  // The button is the shared one since 2026-12-21 (small.css, 48 px).
  var css = fs.readFileSync(path.join(ROOT, "small.css"), "utf8");
  assert.match(css, /\.sm \.button \{[^}]*min-height: 48px/);
  assert.match(html, /<link rel="stylesheet" href="\.\.\/small\.css">/);
});

test("404.html moves /i/<CODE> to /i/#<CODE>, and nothing that is not a code", function () {
  var notFound = fs.readFileSync(path.join(ROOT, "404.html"), "utf8");
  var code = /<script>([\s\S]*?)<\/script>/.exec(notFound)[1];
  function run(pathname) {
    var moved = null;
    vm.runInNewContext(code, { window: { location: { pathname: pathname, replace: function (to) { moved = to; } } } });
    return moved;
  }
  assert.equal(run("/i/K7QMW2XP"), "/i/#K7QMW2XP");
  assert.equal(run("/i/k7qm-w2xp/"), "/i/#K7QMW2XP");
  assert.equal(run("/i/short"), null);
  assert.equal(run("/i/K7QMW2XP/extra"), null);
  assert.equal(run("/i/K7QM\"><x"), null);
  assert.equal(run("/t/K7QMW2XP"), "/t/#K7QMW2XP", "the team invite still moves");
});
