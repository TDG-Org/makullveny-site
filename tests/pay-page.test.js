/*
  Tests for pay/ -- paying on the web from the iPhone (2026-12-18). The app's
  "Pay on the web" button (US App Store only) opens Safari at
  pay/#c=<single-use code>; this page trades the code once with mak-web-pay
  and goes on to Stripe Checkout. Node's own test runner, no dependency.

  Run with: node --test
*/
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");

var P = require(path.join("..", "pay", "pay.js"));
var R = require(path.join("..", "read", "read.js"));
var ROOT = path.join(__dirname, "..");
var html = fs.readFileSync(path.join(ROOT, "pay", "index.html"), "utf8");
var js = fs.readFileSync(path.join(ROOT, "pay", "pay.js"), "utf8");
var CODE = "Ab3_-Ab3_-Ab3_-Ab3_-Ab3_-Ab3_-Ab3_-Ab3_-xyz";
var STRIPE = "https://checkout.stripe.com/c/pay/cs_test_a1B2c3D4e5F6#fidkdWxOYHwnPyd1blpxYHZxWjA0";

test("asks exactly the reader's one pinned origin, at mak-web-pay", function () {
  assert.deepEqual(P.ALLOWED_API_ORIGINS, R.ALLOWED_API_ORIGINS);
  assert.equal(P.endpoint("https://ddbksawvchsauiuiwvrl.supabase.co"), "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-web-pay");
  assert.equal(P.endpoint("https://ddbksawvchsauiuiwvrl.supabase.co.evil.com/x"), "");
  assert.equal(P.endpoint("http://ddbksawvchsauiuiwvrl.supabase.co"), "");
  assert.equal(P.endpoint(""), "");
});

test("a strict page: one connect origin, no inline code, no key, never indexed, no Referer", function () {
  assert.match(html, /connect-src https:\/\/ddbksawvchsauiuiwvrl\.supabase\.co;/);
  assert.match(html, /default-src 'none'; script-src 'self'; style-src 'self'/);
  assert.match(html, /form-action 'none'/);
  assert.match(html, /frame-ancestors 'none'/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.doesNotMatch(html, /<style|<script>(?!<)|style="/);
  assert.match(html, /<script src="\.\.\/read\/config\.js"><\/script>\s*<script src="\.\/pay\.js"><\/script>/);
  for (var source of [html, js]) {
    assert.doesNotMatch(source, /eyJ[A-Za-z0-9_-]{10}|sb_publishable_|sb_secret_|service_role_key|apikey\s*[:=]/i);
  }
  // Only the Stripe address is kept (sessionStorage, half an hour): no
  // localStorage, no cookie, nothing logged.
  assert.doesNotMatch(js, /localStorage|document\.cookie|console\./);
});

test("the code is read from the fragment only, and wiped from the address bar before anything is sent", function () {
  assert.equal(P.codeFrom("#c=" + CODE), CODE);
  assert.equal(P.codeFrom("c=" + CODE), CODE);
  for (var bad of ["", "#", "#c=", "#c=short", "#c=" + CODE + "x", "#c=" + CODE.slice(1) + "=", "#code=" + CODE, "#c=" + CODE + "&u=1"]) {
    assert.equal(P.codeFrom(bad), "", bad);
  }
  var wipe = js.indexOf("history.replaceState(null, \"\", location.pathname + location.search)");
  var send = js.indexOf("post(url, { action: \"open\", code: code })");
  assert.ok(wipe > 0 && send > 0 && wipe < send, "replaceState comes before the request");
  assert.doesNotMatch(js, /location\.search[^;]*c=|searchParams\.get\("c"\)/);
  // The same tab given a new code (only the fragment changes, nothing reloads).
  assert.match(js, /window\.addEventListener\("hashchange", function \(\) \{\s*if \(codeFrom\(location\.hash\)\) start\(\);/);
});

test("ready: what, how much and for whom, then on to Stripe (replace, so its back arrow never returns to a spent code)", function () {
  var view = P.viewFor(200, { ok: true, name: "Candle", who: "maya", amountCents: 699, currency: "usd", period: "", url: STRIPE });
  assert.deepEqual(view, { title: "Almost there", lead: "Taking you to secure checkout…", go: STRIPE, item: true });
  assert.match(js, /location\.replace\(view\.go\)/);
  assert.equal(P.priceLine({ amountCents: 699, currency: "usd", period: "" }), "$6.99 · one payment, never renews");
  assert.equal(P.priceLine({ amountCents: 499, currency: "usd", period: "month" }), "$4.99 a month · cancel any time");
  assert.equal(P.priceLine({ amountCents: 2999, currency: "usd", period: "year" }), "$29.99 a year · cancel any time");
  assert.equal(P.priceLine({ amountCents: 301, currency: "usd", period: "" }), "$3.01 · one payment, never renews");
  // An unknown amount shows no price rather than a guess.
  assert.equal(P.priceLine({ amountCents: 0, currency: "usd" }), "");
  assert.equal(P.priceLine({ currency: "usd" }), "");
});

test("never goes anywhere but Stripe Checkout", function () {
  for (var url of ["https://evil.example/c/pay/cs_test_x", "http://checkout.stripe.com/x", "https://checkout.stripe.com.evil.example/x", "javascript:alert(1)", "makullveny://x", ""]) {
    var view = P.viewFor(200, { ok: true, name: "Candle", url: url });
    assert.equal(view.go, undefined, url);
    assert.equal(view.back, true, url);
  }
});

test("every dead end says what happened and offers the way back to the app", function () {
  var cases = [
    [410, { error: "expired" }, /timed out/, "back"],
    [410, { error: "used" }, /already opened/, "back"],
    [410, { error: "ended", name: "Lantern" }, /Bought in the app/, "done"],
    [410, { error: "paid", name: "Candle" }, /Already paid/, "done"],
    [404, { error: "unknown" }, /doesn't work/, "back"],
    [0, null, /Couldn't reach/, "back"],
    [500, { error: "server_error" }, /Couldn't reach/, "back"]
  ];
  cases.forEach(function (c) {
    var view = P.viewFor(c[0], c[1]);
    assert.match(view.title, c[2], JSON.stringify(c[1]));
    assert.equal(view[c[3]], true, JSON.stringify(c[1]));
    assert.equal(view.go, undefined);
  });
  assert.match(P.viewFor(410, { error: "ended", name: "Lantern" }).lead, /^Lantern was bought with Apple, so this checkout was closed\. Nothing was charged here\.$/);
  assert.equal(P.viewFor(0, null).retry, true);
  // "Done" goes to the app's success door, "Back" to its cancel door.
  assert.match(js, /var BACK = "makullveny:\/\/checkout\/cancel";/);
  assert.match(js, /var DONE = "makullveny:\/\/checkout\/success";/);
  assert.match(js, /back\.textContent = tr\(lang, view\.done \? "Done · back to Makullveny" : "Back to Makullveny"\);/);
});

test("back here from Stripe: the open checkout is carried on for half an hour, then forgotten", function () {
  var map = {};
  var storage = { setItem: function (k, v) { map[k] = v; }, getItem: function (k) { return map[k] || null; } };
  P.keep(storage, { url: STRIPE, name: "Lantern", amountCents: 499, currency: "usd", period: "month", who: "maya" }, 1000);
  assert.deepEqual(P.kept(storage, 1000 + 60 * 1000), { ok: true, url: STRIPE, name: "Lantern", amountCents: 499, currency: "usd", period: "month", who: "maya" });
  assert.equal(P.kept(storage, 1000 + 31 * 60 * 1000), null);
  map["makullveny.pay.v1"] = JSON.stringify({ url: "https://evil.example/", at: 1000 });
  assert.equal(P.kept(storage, 1000), null);
  assert.match(js, /window\.sessionStorage/);
});

test("the return page Stripe sends the student to: 'Done · back to Makullveny'", function () {
  var ret = fs.readFileSync(path.join(ROOT, "checkout", "checkout.js"), "utf8");
  assert.match(ret, /button: "Done · back to Makullveny"/);
  assert.match(ret, /button: "Back to Makullveny"/);
  assert.match(ret, /button\.textContent = copy\.button;/);
  // With no script the static button still goes back to the app.
  var page = fs.readFileSync(path.join(ROOT, "checkout", "index.html"), "utf8");
  assert.match(page, /<a class="button" id="open" href="makullveny:\/\/checkout\/cancel">/);
});

test("pay/ is not a universal link: Safari keeps it; only the return page may open the app", function () {
  var aasa = fs.readFileSync(path.join(ROOT, ".well-known", "apple-app-site-association"), "utf8");
  assert.doesNotMatch(aasa, /"\/pay/);
  assert.match(aasa, /"\/": "\/checkout\/\*"/);
});

test("Spanish: the app says it in ?l=, else the phone; every line of the page has its Spanish", function () {
  assert.equal(P.langFrom("?l=es", "en-US"), "es");
  assert.equal(P.langFrom("?l=en", "es-MX"), "en");
  assert.equal(P.langFrom("", "es-US"), "es");
  assert.equal(P.langFrom("?l=fr", "en-US"), "en");
  assert.equal(P.langFrom("", undefined), "en");
  [[410, { error: "expired" }], [410, { error: "used" }], [410, { error: "ended", name: "Lantern" }], [410, { error: "ended" }], [410, { error: "paid", name: "Candle" }], [410, { error: "paid" }],
    [404, { error: "unknown" }], [0, null], [500, { error: "server_error" }], [200, { ok: true, url: STRIPE }]].forEach(function (c) {
    var en = P.viewFor(c[0], c[1]);
    var es = P.viewFor(c[0], c[1], "es");
    assert.notEqual(es.title, en.title, en.title);
    assert.notEqual(es.lead, en.lead, en.lead);
    assert.doesNotMatch(es.lead, /\b(was|the|your|Nothing|Open)\b/);
    assert.equal(es.go, en.go);
    assert.equal(es.back, en.back);
  });
  assert.equal(P.viewFor(410, { error: "ended", name: "Lantern" }, "es").lead, "Lantern se compró con Apple, así que este pago se cerró. Aquí no se cobró nada.");
  assert.equal(P.priceLine({ amountCents: 499, currency: "usd", period: "month" }, "es"), "$4.99 al mes · cancela cuando quieras");
  // The words standing in the HTML are keys too.
  var flat = html.replace(/\s+/g, " ");
  var fine = /id="fine">([\s\S]*?)<\/p>/.exec(html)[1].replace(/\s+/g, " ").trim();
  ["Continue to secure checkout", "Try again", "One moment.", fine].forEach(function (words) {
    assert.ok(P.ES[words], words);
    assert.ok(flat.indexOf(words) > 0, words);
  });
});

/* checkout.js run for real, over a page of four fake nodes. */
function returnPage(search, language, keptLang) {
  var nodes = {};
  ["title", "lead", "open", "fine"].forEach(function (id) { nodes[id] = { textContent: "", href: "" }; });
  var went = [];
  var doc = { title: "", documentElement: {}, getElementById: function (id) { return nodes[id]; } };
  require("node:vm").runInNewContext(fs.readFileSync(path.join(ROOT, "checkout", "checkout.js"), "utf8"), {
    URLSearchParams: URLSearchParams,
    navigator: { language: language },
    sessionStorage: { getItem: function () { return keptLang || null; } },
    location: { search: search, set href(v) { went.push(v); } },
    document: doc,
    setTimeout: function (fn) { fn(); }
  });
  return { nodes: nodes, went: went, lang: doc.documentElement.lang };
}

test("the return page opens the app by itself, once, and speaks the pay page's language", function () {
  var en = returnPage("?outcome=success", "en-US");
  assert.deepEqual(en.went, ["makullveny://checkout/success"]);
  assert.equal(en.nodes.open.textContent, "Done · back to Makullveny");
  var es = returnPage("?outcome=success", "en-US", "es");
  assert.equal(es.lang, "es");
  assert.equal(es.nodes.title.textContent, "Pago recibido");
  assert.equal(es.nodes.open.textContent, "Listo · volver a Makullveny");
  assert.equal(es.nodes.open.href, "makullveny://checkout/success");
  var no = returnPage("", "es-ES");
  assert.deepEqual(no.went, ["makullveny://checkout/cancel"]);
  assert.equal(no.nodes.title.textContent, "Pago cancelado");
});
