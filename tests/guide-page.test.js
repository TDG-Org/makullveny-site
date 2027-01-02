/*
  Pure-logic tests for guide/guide.js -- a shared Study Guide page,
  https://www.makullveny.com/guide/#<token>. Node's own test runner, no
  dependency, like the other page tests.

  Run with: node --test
*/
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var vm = require("node:vm");

var G = require(path.join("..", "guide", "guide.js"));
var ROOT = path.join(__dirname, "..");
function read(f) { return fs.readFileSync(path.join(ROOT, f), "utf8"); }

var TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";

test("tokenFromHash: exactly 43 base64url characters, anything else is empty", function () {
  assert.equal(TOKEN.length, 43);
  assert.equal(G.tokenFromHash("#" + TOKEN), TOKEN);
  assert.equal(G.tokenFromHash("#/" + TOKEN), TOKEN);
  assert.equal(G.tokenFromHash("#" + TOKEN.slice(1)), "");
  assert.equal(G.tokenFromHash("#" + TOKEN + "a"), "");
  assert.equal(G.tokenFromHash("#" + TOKEN.slice(1) + "="), "");
  assert.equal(G.tokenFromHash("#" + TOKEN.slice(1) + "+"), "");
  assert.equal(G.tokenFromHash(""), "");
  assert.equal(G.tokenFromHash(null), "");
});

test("deepLink opens the app at the guide, and only for a real token", function () {
  assert.equal(G.deepLink(TOKEN), "makullveny://guide/" + TOKEN);
  assert.equal(G.deepLink("javascript:alert(1)"), "");
  assert.equal(G.deepLink(""), "");
});

test("getApp: the App Store on an iPhone or iPad, the download on a computer, a note elsewhere", function () {
  assert.equal(G.getApp("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", 5).href, "https://apps.apple.com/app/id6822058954");
  assert.equal(G.getApp("Mozilla/5.0 (Macintosh)", 0).words, "Download it free");
  assert.equal(G.getApp("Mozilla/5.0 (Macintosh)", 5).words, "Get it on the App Store");
  assert.equal(G.getApp("Mozilla/5.0 (Linux; Android 14)", 5).href, "../#download");
});

test("the page talks to one pinned origin, and its two functions live there", function () {
  assert.equal(G.API_ORIGIN, "https://ddbksawvchsauiuiwvrl.supabase.co");
  assert.equal(G.GUIDE_URL, G.API_ORIGIN + "/functions/v1/mak-guide");
  assert.equal(G.SIGNIN_URL, G.API_ORIGIN + "/functions/v1/mak-web-signup");
  var html = read("guide/index.html");
  assert.match(html, /connect-src https:\/\/ddbksawvchsauiuiwvrl\.supabase\.co;/);
});

test("shapeGuide keeps a hostile guide as plain text and drops what it does not draw", function () {
  var g = G.shapeGuide({
    title: "<script>alert(1)</script>",
    className: "Bio\u0000logy",
    sources: [{ name: "secret.pdf" }],
    progress: { known: 9 },
    userId: "00000000-0000-0000-0000-000000000000",
    units: [{ id: "u1\"><img>", title: "Cells", emoji: "🧫", color: 99 }, { title: "" }],
    cards: [
      { id: "k1", unitId: "u1img", question: "What is a cell?", answer: "The smallest living unit", url: "https://evil.example" },
      { question: "no answer" }
    ],
    quiz: [{ stem: "Pick", correct: "A", wrong: [{ text: "B", whyWrong: "no" }, { text: "" }, "C"] }],
    contrasts: [{ name: "x or y", statements: [{ text: "t", side: "C" }] }],
    lessons: [{ unitId: "nope", bigPicture: "lost" }]
  });
  assert.equal(g.title, "<script>alert(1)</script>", "kept as text; the page only ever sets textContent");
  assert.equal(g.className, "Biology");
  assert.deepEqual(Object.keys(g).sort(), ["art", "cards", "className", "concepts", "contrasts", "lessons", "memorize", "quiz", "timelines", "title", "units"]);
  assert.equal(g.units.length, 1);
  assert.equal(g.units[0].id, "u1img", "an id is letters and digits only");
  assert.equal(g.units[0].color, 0, "an unknown colour slot falls back");
  assert.equal(g.cards.length, 1);
  assert.equal(g.cards[0].unitId, "u1img");
  assert.equal("url" in g.cards[0], false);
  assert.equal(g.quiz[0].wrong.length, 1);
  assert.equal(g.contrasts.length, 0, "a side that is neither A nor B is dropped");
  assert.deepEqual(g.lessons, {}, "a lesson for a part that is not there is dropped");
  assert.doesNotMatch(JSON.stringify(g), /secret\.pdf|known|00000000|evil\.example/);
});

test("shapeGuide caps sizes, and a junk answer is an empty guide, never a throw", function () {
  var long = "x".repeat(5000);
  var g = G.shapeGuide({ title: long, cards: Array.from({ length: 2000 }, function (_, i) { return { question: "q" + i, answer: long }; }) });
  assert.equal(g.title.length, 120);
  assert.equal(g.cards.length, 1500);
  assert.equal(g.cards[0].answer.length, 600);
  [null, undefined, 7, "guide", [], { units: "no" }].forEach(function (junk) {
    var empty = G.shapeGuide(junk);
    assert.equal(empty.title, "Study Guide");
    assert.equal(empty.cards.length, 0);
  });
});

test("plain words and timelines (2026-12-16): shown as words, capped, and only for a real part", function () {
  var g = G.shapeGuide({
    units: [{ id: "u1", title: "Ruth" }],
    concepts: [{ id: "c1", unitId: "u1", term: "Moab", definition: "A land", plain: "<b>The place they moved to</b>" }, { term: "Old one", definition: "No plain words" }],
    timelines: [
      { unitId: "u1", name: "The road", steps: [{ title: "Famine", line: "No bread" }, { title: "Moab" }, { line: "no title" }, "junk"] },
      { unitId: "nowhere", name: "Lost", steps: [{ title: "A" }, { title: "B" }] },
      { unitId: "u1", name: "One step", steps: [{ title: "A" }] }
    ]
  });
  assert.equal(g.concepts[0].plain, "<b>The place they moved to</b>");
  assert.equal(g.concepts[1].plain, "");
  assert.equal(g.timelines.length, 1);
  assert.deepEqual(g.timelines[0].steps, [{ title: "Famine", line: "No bread" }, { title: "Moab", line: "" }]);
  assert.deepEqual(G.shapeGuide({}).timelines, []);
});

test("memorize tiers are whole numbers 0..3; anything else hides nothing", function () {
  var g = G.shapeGuide({ memorize: [{ title: "Vow", versions: [{ lines: ["a b c"] }], tiers: [[[1, 9, "2"]]] }] });
  assert.deepEqual(g.memorize[0].tiers, [[[1, 0, 2]]]);
  assert.deepEqual(G.maskLine("a b c", [1, 0, 2], 1).map(function (w) { return w.hidden; }), [true, false, false]);
  assert.deepEqual(G.maskLine("a b c", [1, 0, 2], 3).map(function (w) { return w.hidden; }), [true, false, true]);
  assert.deepEqual(G.maskLine("a b c", [1, 0, 2], 0).map(function (w) { return w.hidden; }), [false, false, false]);
});

test("shapeAuthor: a preset face, a profile link only with a real username", function () {
  assert.deepEqual(G.shapeAuthor({ name: "Maya", username: "dry_maya", avatar: { id: 3 }, profile: true }),
    { name: "Maya", known: true, username: "dry_maya", avatarId: 3, profile: true });
  var hostile = G.shapeAuthor({ name: "", username: "../../admin", avatar: { id: 99 }, profile: true, email: "a@b.c" });
  assert.equal(hostile.username, "", "'../../admin' is not a username");
  assert.equal(hostile.profile, false);
  assert.equal(hostile.avatarId, 0);
  assert.equal("email" in hostile, false);
  assert.equal(G.shapeAuthor(null).name, "a Makullveny student");
  assert.equal(G.shapeAuthor(null).known, false, "no maker: only 'Made with Makullveny' at the top");
  assert.equal(hostile.known, false);
  assert.equal(G.shapeAuthor({ name: "", username: "maple" }).known, true);
});

test("the top of a shared guide: 'Made by @username' and a small 'with Makullveny' to the download; no maker, 'Made with Makullveny' (2026-12-18)", function () {
  var js = fs.readFileSync(path.join(ROOT, "guide", "guide.js"), "utf8");
  var paint = js.slice(js.indexOf("function paintAuthor()"), js.indexOf("function me()"));
  assert.match(paint, /a\.username \? "@" \+ a\.username : a\.name/, "the username, the name only when a Private profile hides it");
  assert.match(paint, /box\.appendChild\(madeWith\(\)\)/);
  assert.match(paint, /if \(!a\.known\)/);
  assert.match(paint, /"Made with"/);
  assert.match(js, /var DOWNLOAD_HREF = "\.\.\/#download";/, "Makullveny lands on the reader's own download button");
  assert.doesNotMatch(paint, /email/i);
});

test("openProblem: one wording for a stopped, hidden or never-made link", function () {
  assert.equal(G.openProblem(404, { ok: false, error: "not_found" }), "not_found");
  assert.equal(G.openProblem(404, { message: "Requested function was not found" }), "not_open");
  assert.equal(G.openProblem(429, {}), "rate_limited");
  assert.equal(G.openProblem(502, {}), "unavailable");
  assert.equal(G.openProblem(0, null), "unavailable");
  Object.keys(G.OPEN_WORDS).forEach(function (k) {
    assert.ok(G.OPEN_WORDS[k].title && G.OPEN_WORDS[k].line, k);
    assert.doesNotMatch(G.OPEN_WORDS[k].title + G.OPEN_WORDS[k].line, /\b(pack|container|set)\b/i);
  });
  assert.equal(G.actWords("anything new"), G.actWords("server_error"));
});

test("progress is kept under a key that never holds the token", function () {
  var key = G.progressKey(TOKEN);
  assert.match(key, /^makullveny\.guide\.v1\./);
  assert.equal(key.indexOf(TOKEN), -1);
  assert.equal(key.indexOf(TOKEN.slice(0, 8)), -1);
  assert.equal(G.progressKey(TOKEN), key, "the same key every visit");
  assert.equal(G.progressKey(""), "makullveny.guide.v1.demo");
});

test("quiz options keep the same order for the same question, right answer included", function () {
  var item = { id: "q1", correct: "Mara", whyRight: "why", wrong: [{ text: "Naomi" }, { text: "Moab" }, { text: "Sunshine" }, { text: "Fourth" }] };
  var a = G.quizOptions(item);
  var b = G.quizOptions(item);
  assert.deepEqual(a, b);
  assert.equal(a.length, 4, "the right answer and three wrong ones");
  assert.equal(a.filter(function (o) { return o.right; }).length, 1);
});

test("a spoken card line ends with one stop", function () {
  assert.equal(G.sentence('Her name means "pleasant".'), 'Her name means "pleasant".');
  assert.equal(G.sentence("Who was Naomi?"), "Who was Naomi?");
  assert.equal(G.sentence("The wife of Elimelech"), "The wife of Elimelech.");
});

test("guide.js never writes HTML from a string and never builds a live link from guide text", function () {
  var js = read("guide/guide.js");
  assert.doesNotMatch(js, /\.innerHTML\s*=|insertAdjacentHTML|outerHTML\s*=|document\.write|\beval\(|new Function/);
  assert.doesNotMatch(js, /\.href\s*=\s*(card|g|q|c|u|line|text)\./, "no href from guide text");
  assert.match(js, /textContent/);
});

test("the page is private, strict and has no inline script or style", function () {
  var html = read("guide/index.html");
  assert.match(html, /<meta name="robots" content="noindex[^"]*">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  var csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /style-src 'self';/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|\*/);
  assert.doesNotMatch(html, /<script>(?!\s*<\/script>)[\s\S]*?<\/script>/, "no inline script");
  assert.doesNotMatch(html, /<style|\sstyle="/, "no inline style");
  assert.doesNotMatch(html, /\son[a-z]+="/, "no inline handler");
  assert.match(html, /<meta property="og:image" content="https:\/\/www\.makullveny\.com\/assets\/og-card\.jpg">/);
  assert.doesNotMatch(read("robots.txt"), /^Disallow: \/guide\//m, "a crawler must be able to read the noindex");
});

test("404.html sends /guide/<token> to the page with the token in the fragment", function () {
  var html = read("404.html");
  var m = html.match(/\/\^\\\/guide\\\/\(\[A-Za-z0-9_-\]\{43\}\)\\\/\?\$\//);
  assert.ok(m, "the guide route is there");
  assert.match(html, /window\.location\.replace\("\/guide\/#" \+ m\[1\]\)/);
  var re = /^\/guide\/([A-Za-z0-9_-]{43})\/?$/;
  assert.equal(re.exec("/guide/" + TOKEN)[1], TOKEN);
  assert.equal(re.exec("/guide/" + TOKEN + "/x"), null);
  assert.equal(re.exec("/guide/short"), null);
});

test("the demo guide is the Story of Ruth sample, already stripped by the server", function () {
  var sandbox = { window: {} };
  vm.runInNewContext(read("guide/demo.js"), sandbox);
  var d = sandbox.window.MakullvenyGuideDemo;
  assert.equal(d.ok, true);
  var g = G.shapeGuide(d.guide);
  assert.equal(g.title, "The Story of Ruth");
  assert.equal(g.units.length, 4);
  assert.equal(g.cards.length, 28);
  assert.equal(g.quiz.length, 24);
  assert.equal(g.memorize.length, 1);
  assert.ok(g.timelines.length >= 1, "the sample's timeline is in the demo");
  assert.doesNotMatch(JSON.stringify(d), /"(sources|progress|userId|user_id|email|savedFrom|classId|dueAt|url)"/);
  assert.deepEqual(Object.keys(d).sort(), ["author", "guide", "ok", "updatedAt"]);
});

test("the cover's art (2026-12-18): only a checked kind + colour or design key; anything else draws the old cover", function () {
  var g = G.shapeGuide({ title: "x", cover: { color: 2, art: { kind: "stripes", color: "#A98BD6", href: "javascript:x" } } });
  assert.deepEqual(g.art, { kind: "stripes", color: "#a98bd6" });
  assert.deepEqual(G.shapeGuide({ cover: { art: { kind: "theme", design: "cozy-cabin" } } }).art, { kind: "theme", design: "cozy-cabin" });
  assert.equal(G.shapeGuide({ cover: { art: { kind: "theme", design: "../x" } } }).art, null);
  assert.equal(G.shapeGuide({ cover: { art: { kind: "solid", color: "red" } } }).art, null);
  assert.equal(G.shapeGuide({ cover: null }).art, null);
  assert.equal(G.shapeGuide({}).art, null);
  var html = read("guide/index.html");
  assert.ok(html.indexOf('src="./cover-art.js"') > -1 && html.indexOf('src="./cover-art.js"') < html.indexOf('src="./guide.js"'), "cover-art.js loads first");
  var art = read("guide/cover-art.js");
  assert.doesNotMatch(art.replace(/\/\/[^\n]*/g, ""), /style="|data:|url\((?!#)|href=/, "no inline style, no data or remote picture: the strict page allows neither");
});

test("views (2026-12-18): a whole number, shown from 3 up, never who; the author never counts", function () {
  assert.equal(G.viewsLine(0), "");
  assert.equal(G.viewsLine(2), "");
  assert.equal(G.viewsLine(3), "\uD83D\uDC41 Opened by 3 people");
  assert.equal(G.viewsLine("12"), "\uD83D\uDC41 Opened by 12 people");
  assert.equal(G.viewsLine(-4), "");
  assert.equal(G.viewsLine(3.5), "");
  assert.equal(G.viewsLine("<b>9</b>"), "");
  // mayCount(who signed in here, the author as the read showed them)
  assert.equal(G.mayCount({ username: "maya_r" }, { username: "maya_r" }), false, "the author never counts");
  assert.equal(G.mayCount({ username: "sam" }, { username: "maya_r" }), true);
  assert.equal(G.mayCount(null, { username: "maya_r" }), true, "nobody signed in: counted with the read");
  // A Private profile hides the author's username. A signed-in visitor then
  // might BE the author, and asking the server would tell a stranger who
  // wrote it, so the page does not count them (head's review, 2026-12-18).
  assert.equal(G.mayCount({ username: "maya_r" }, { username: "" }), false, "the author behind a Private profile never counts");
  assert.equal(G.mayCount({ username: "" }, { username: "" }), true, "a signed-out visitor still counts");
  var js = read("guide/guide.js");
  assert.match(js, /ask\.viewer = viewer/);
  assert.match(js, /parseFromString\(.*"image\/svg\+xml"\)/, "the art is parsed as SVG, never as HTML");
});
