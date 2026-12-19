/*
  PAY ON THE WEB, FROM THE iPHONE (2026-12-18): see index.html's header.

    #c=<code>  ->  wipe it from the address bar  ->  mak-web-pay { open }
               ->  "Candle · $6.99 · for @maya"  ->  Stripe Checkout

  The code is traded ONCE. If the student comes back to this page (Stripe's
  back arrow, a reload), sessionStorage keeps the Stripe address for half an
  hour so they can carry on; nothing else is kept, and nothing is written to
  a log, a cookie or the URL.

  Every dead end says what happened and what to do, and offers the way back
  to the app: timed out, already opened, bought with Apple meanwhile, already
  paid, a link that was never ours, no network.

  Runs in a browser, and under node --test (tests/pay-page.test.js) through
  module.exports.
*/
(function () {
  "use strict";

  var hasWindow = typeof window !== "undefined";

  var CONFIG = { apiUrl: "" };
  if (hasWindow && window.MAKULLVENY_READER_CONFIG && window.MAKULLVENY_READER_CONFIG.apiUrl) {
    CONFIG.apiUrl = String(window.MAKULLVENY_READER_CONFIG.apiUrl);
  }

  /* KEEP IN STEP with read/read.js, account/account.js and the connect-src
     in index.html. */
  var ALLOWED_API_ORIGINS = ["https://ddbksawvchsauiuiwvrl.supabase.co"];
  var FUNCTION_PATH = "/functions/v1/mak-web-pay";
  var CODE = /^[A-Za-z0-9_-]{43}$/;
  var STRIPE = /^https:\/\/checkout\.stripe\.com\/[^\s"'<>]{1,1990}$/;
  var KEPT = "makullveny.pay.v1";
  var KEEP_MS = 30 * 60 * 1000;
  var BACK = "makullveny://checkout/cancel";
  var DONE = "makullveny://checkout/success";

  function endpoint(apiUrl) {
    var parsed;
    try { parsed = new URL(String(apiUrl || "")); } catch (_error) { return ""; }
    if (parsed.protocol !== "https:") return "";
    for (var i = 0; i < ALLOWED_API_ORIGINS.length; i += 1) {
      if (parsed.origin === ALLOWED_API_ORIGINS[i]) return parsed.origin + FUNCTION_PATH;
    }
    return "";
  }

  /* The code from "#c=<code>", or "". */
  function codeFrom(hash) {
    var m = /^#?c=([A-Za-z0-9_-]+)$/.exec(String(hash || ""));
    return m && CODE.test(m[1]) ? m[1] : "";
  }

  function money(cents, currency) {
    var n = Number(cents);
    if (!isFinite(n) || n <= 0) return "";
    var code = /^[a-z]{3}$/.test(String(currency || "")) ? String(currency).toUpperCase() : "USD";
    try {
      return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).format(n / 100);
    } catch (_error) {
      return "$" + (n / 100).toFixed(2);
    }
  }

  /* "$6.99 · one payment", "$4.99 a month", "$29.99 a year", or "". */
  function priceLine(answer) {
    var price = money(answer && answer.amountCents, answer && answer.currency);
    if (!price) return "";
    if (answer.period === "month") return price + " a month · cancel any time";
    if (answer.period === "year") return price + " a year · cancel any time";
    return price + " · one payment, never renews";
  }

  /* What the page says for each answer. { title, lead, go?, back?, done?,
     retry? } -- every one has a way back to the app. */
  function viewFor(status, answer) {
    var name = answer && typeof answer.name === "string" && answer.name ? answer.name : "";
    if (answer && answer.ok === true && STRIPE.test(String(answer.url || ""))) {
      return {
        title: "Almost there",
        lead: "Taking you to secure checkout…",
        go: String(answer.url),
        item: true
      };
    }
    var error = answer && typeof answer.error === "string" ? answer.error : "";
    if (status === 0 || error === "server_error" || status >= 500) {
      return { title: "Couldn't reach Makullveny", lead: "Check your connection and try again. Nothing was charged.", retry: true, back: true };
    }
    if (error === "expired") {
      return { title: "This payment link timed out", lead: "For your safety it works for 15 minutes. Go back to Makullveny and tap Pay on the web again. Nothing was charged.", back: true };
    }
    if (error === "used") {
      return { title: "This payment link was already opened", lead: "Each link opens checkout once. If you didn't finish paying, go back to Makullveny and tap Pay on the web again.", back: true };
    }
    if (error === "ended") {
      return { title: "Bought in the app", lead: (name || "This") + " was bought with Apple, so this checkout was closed. Nothing was charged here.", done: true };
    }
    if (error === "paid") {
      return { title: "Already paid", lead: "This payment went through" + (name ? ": " + name + " is on your account." : ".") + " Open Makullveny to see it.", done: true };
    }
    return { title: "This payment link doesn't work", lead: "Go back to Makullveny and tap Pay on the web again. Nothing was charged.", back: true };
  }

  function post(url, body) {
    return new Promise(function (resolve) {
      var request = new XMLHttpRequest();
      request.open("POST", url, true);
      request.setRequestHeader("Content-Type", "application/json");
      request.timeout = 15000;
      request.onload = function () {
        var data = null;
        try { data = JSON.parse(request.responseText || "null"); } catch (_error) { data = null; }
        resolve({ status: request.status, data: data });
      };
      request.onerror = function () { resolve({ status: 0, data: null }); };
      request.ontimeout = function () { resolve({ status: 0, data: null }); };
      request.send(JSON.stringify(body));
    });
  }

  function keep(storage, answer, now) {
    try {
      storage.setItem(KEPT, JSON.stringify({ url: answer.url, name: answer.name || "", amountCents: answer.amountCents, currency: answer.currency, period: answer.period, who: answer.who || "", at: now }));
    } catch (_error) { /* private mode: the button still works this once */ }
  }
  function kept(storage, now) {
    try {
      var saved = JSON.parse(storage.getItem(KEPT) || "null");
      if (!saved || !STRIPE.test(String(saved.url || "")) || !(now - Number(saved.at) < KEEP_MS)) return null;
      return { ok: true, url: saved.url, name: saved.name, amountCents: saved.amountCents, currency: saved.currency, period: saved.period, who: saved.who };
    } catch (_error) { return null; }
  }

  function start() {
    var $ = function (id) { return document.getElementById(id); };
    var storage = null;
    try { storage = window.sessionStorage; } catch (_error) { storage = null; }

    // The code leaves the address bar before anything else happens.
    var code = codeFrom(location.hash);
    if (location.hash) {
      try { history.replaceState(null, "", location.pathname + location.search); } catch (_error) { /* old browser */ }
    }

    function show(view, answer) {
      document.title = "Makullveny — " + view.title;
      $("title").textContent = view.title;
      $("lead").textContent = view.lead;
      var item = $("item");
      item.hidden = !view.item;
      if (view.item) {
        $("itemName").textContent = answer.name || "";
        $("itemPrice").textContent = priceLine(answer);
        var who = typeof answer.who === "string" && /^[A-Za-z0-9_]{3,20}$/.test(answer.who) ? answer.who : "";
        $("itemWho").hidden = !who;
        $("itemWho").textContent = who ? "For your account @" + who : "";
      }
      var go = $("go");
      go.hidden = !view.go;
      if (view.go) go.href = view.go;
      var back = $("back");
      back.hidden = !(view.back || view.done);
      back.href = view.done ? DONE : BACK;
      back.textContent = view.done ? "Done · back to Makullveny" : "Back to Makullveny";
      $("retry").hidden = !view.retry;
      $("fine").hidden = !view.go;
      $("rule").hidden = !view.go;
    }

    function forward(view) {
      // A moment to read what and for whom, then on to Stripe. replace():
      // Stripe's own back arrow returns to the app, never to a spent code.
      setTimeout(function () {
        try { location.replace(view.go); } catch (_error) { /* the button is there */ }
      }, 1200);
    }

    function ask() {
      var url = endpoint(CONFIG.apiUrl);
      if (!url) { show(viewFor(0, null), null); return; }
      $("retry").hidden = true;
      $("title").textContent = "Getting your checkout ready…";
      $("lead").textContent = "One moment.";
      post(url, { action: "open", code: code }).then(function (res) {
        var answer = res.data && typeof res.data === "object" ? res.data : null;
        var view = viewFor(res.status, answer);
        show(view, answer);
        if (view.go) {
          if (storage) keep(storage, answer, Date.now());
          forward(view);
        }
      });
    }

    // Try again with the code this page still holds (the address no longer
    // has it, so a reload could not).
    $("retry").onclick = function () { if (code) ask(); else location.reload(); };

    if (code) { ask(); return; }
    // No code: back here from Stripe, or a reload. Carry on if we can.
    var again = storage ? kept(storage, Date.now()) : null;
    if (again) {
      var view = viewFor(200, again);
      view.lead = "Your checkout is still open.";
      show(view, again);
      return;
    }
    show(viewFor(404, { error: "unknown" }), null);
  }

  if (hasWindow && typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
    /* A NEW code while this page is still open (Safari reused the tab, and
       only the fragment changed, so nothing reloads): start over with it. */
    window.addEventListener("hashchange", function () {
      if (codeFrom(location.hash)) start();
    });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { endpoint: endpoint, codeFrom: codeFrom, money: money, priceLine: priceLine, viewFor: viewFor, keep: keep, kept: kept, ALLOWED_API_ORIGINS: ALLOWED_API_ORIGINS, FUNCTION_PATH: FUNCTION_PATH, STRIPE: STRIPE };
  }
})();
