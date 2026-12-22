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

  /* THE STUDENT'S LANGUAGE (2026-12-21): the app says it in ?l=es, else the
     phone's own. Kept for this tab, so the page after Stripe (../checkout/)
     speaks it too. English is the key; a missing line stays English. */
  var LANG_KEPT = "makullveny.lang.v1";
  var ES = {
    "Getting your checkout ready…": "Preparando tu pago…",
    "One moment.": "Un momento.",
    "Almost there": "Ya casi está",
    "Taking you to secure checkout…": "Llevándote al pago seguro…",
    "Your checkout is still open.": "Tu pago sigue abierto.",
    "Couldn't reach Makullveny": "No se pudo conectar con Makullveny",
    "Check your connection and try again. Nothing was charged.": "Revisa tu conexión e inténtalo de nuevo. No se cobró nada.",
    "This payment link timed out": "Este enlace de pago caducó",
    "For your safety it works for 15 minutes. Go back to Makullveny and tap Pay on the web again. Nothing was charged.": "Por tu seguridad funciona durante 15 minutos. Vuelve a Makullveny y toca Pagar en la web otra vez. No se cobró nada.",
    "This payment link was already opened": "Este enlace de pago ya se abrió",
    "Each link opens checkout once. If you didn't finish paying, go back to Makullveny and tap Pay on the web again.": "Cada enlace abre el pago una vez. Si no terminaste de pagar, vuelve a Makullveny y toca Pagar en la web otra vez.",
    "Bought in the app": "Comprado en la app",
    "This": "Esto",
    " was bought with Apple, so this checkout was closed. Nothing was charged here.": " se compró con Apple, así que este pago se cerró. Aquí no se cobró nada.",
    "Already paid": "Ya está pagado",
    "This payment went through": "Este pago se completó",
    " is on your account.": " ya está en tu cuenta.",
    " Open Makullveny to see it.": " Abre Makullveny para verlo.",
    "This payment link doesn't work": "Este enlace de pago no funciona",
    "Go back to Makullveny and tap Pay on the web again. Nothing was charged.": "Vuelve a Makullveny y toca Pagar en la web otra vez. No se cobró nada.",
    " a month · cancel any time": " al mes · cancela cuando quieras",
    " a year · cancel any time": " al año · cancela cuando quieras",
    " · one payment, never renews": " · un solo pago, nunca se renueva",
    "For your account @": "Para tu cuenta @",
    "Continue to secure checkout": "Continuar al pago seguro",
    "Done · back to Makullveny": "Listo · volver a Makullveny",
    "Back to Makullveny": "Volver a Makullveny",
    "Try again": "Intentar de nuevo",
    "Support": "Ayuda",
    "Privacy": "Privacidad",
    "Terms": "Términos",
    "Card or Apple Pay, on Stripe's secure page. Makullveny never sees your card.": "Tarjeta o Apple Pay, en la página segura de Stripe. Makullveny nunca ve tu tarjeta."
  };
  function tr(lang, words) {
    return lang === "es" && Object.prototype.hasOwnProperty.call(ES, words) ? ES[words] : words;
  }
  function langFrom(search, phone) {
    var m = /[?&]l=(es|en)(?:&|$)/.exec(String(search || ""));
    if (m) return m[1];
    return /^es\b/i.test(String(phone || "")) ? "es" : "en";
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
  function priceLine(answer, lang) {
    var price = money(answer && answer.amountCents, answer && answer.currency);
    if (!price) return "";
    if (answer.period === "month") return price + tr(lang, " a month · cancel any time");
    if (answer.period === "year") return price + tr(lang, " a year · cancel any time");
    return price + tr(lang, " · one payment, never renews");
  }

  /* What the page says for each answer. { title, lead, go?, back?, done?,
     retry? } -- every one has a way back to the app. */
  function viewFor(status, answer, lang) {
    var view = viewIn(status, answer, function (words) { return tr(lang, words); });
    view.title = tr(lang, view.title);
    view.lead = tr(lang, view.lead);
    return view;
  }
  function viewIn(status, answer, t) {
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
      return { title: "Bought in the app", lead: (name || t("This")) + t(" was bought with Apple, so this checkout was closed. Nothing was charged here."), done: true };
    }
    if (error === "paid") {
      return { title: "Already paid", lead: t("This payment went through") + (name ? ": " + name + t(" is on your account.") : ".") + t(" Open Makullveny to see it."), done: true };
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

    var lang = langFrom(location.search, navigator.language);
    try { if (storage) storage.setItem(LANG_KEPT, lang); } catch (_error) { /* private mode */ }
    document.documentElement.lang = lang;
    ["title", "lead", "go", "retry"].forEach(function (id) { $(id).textContent = tr(lang, $(id).textContent); });
    $("fine").textContent = tr(lang, $("fine").textContent.replace(/\s+/g, " ").trim());
    [].forEach.call(document.querySelectorAll(".sm-foot a"), function (a) { a.textContent = tr(lang, a.textContent); });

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
        $("itemPrice").textContent = priceLine(answer, lang);
        var who = typeof answer.who === "string" && /^[A-Za-z0-9_]{3,20}$/.test(answer.who) ? answer.who : "";
        $("itemWho").hidden = !who;
        $("itemWho").textContent = who ? tr(lang, "For your account @") + who : "";
      }
      var go = $("go");
      go.hidden = !view.go;
      if (view.go) go.href = view.go;
      var back = $("back");
      back.hidden = !(view.back || view.done);
      back.href = view.done ? DONE : BACK;
      back.textContent = tr(lang, view.done ? "Done · back to Makullveny" : "Back to Makullveny");
      $("retry").hidden = !view.retry;
      $("fine").hidden = !view.go;
      $("rule").hidden = !view.go;
      /* A dead end is short; the card only holds its height while there is
         something on the way (pay.css), so nothing under it jumps. */
      $("card").className = view.go ? "sm-card pay-card" : "sm-card";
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
      if (!url) { show(viewFor(0, null, lang), null); return; }
      $("retry").hidden = true;
      $("title").textContent = tr(lang, "Getting your checkout ready…");
      $("lead").textContent = tr(lang, "One moment.");
      post(url, { action: "open", code: code }).then(function (res) {
        var answer = res.data && typeof res.data === "object" ? res.data : null;
        var view = viewFor(res.status, answer, lang);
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
      var view = viewFor(200, again, lang);
      view.lead = tr(lang, "Your checkout is still open.");
      show(view, again);
      return;
    }
    show(viewFor(404, { error: "unknown" }, lang), null);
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
    module.exports = { ES: ES, langFrom: langFrom, tr: tr, endpoint: endpoint, codeFrom: codeFrom, money: money, priceLine: priceLine, viewFor: viewFor, keep: keep, kept: kept, ALLOWED_API_ORIGINS: ALLOWED_API_ORIGINS, FUNCTION_PATH: FUNCTION_PATH, STRIPE: STRIPE };
  }
})();
