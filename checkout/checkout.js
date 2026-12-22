/*
  THE RETURN PAGE Stripe Checkout redirects to. Ported from the private app's
  docs/checkout-return/index.html verbatim in behavior; only the markup split
  (external CSS/JS instead of inline) changed, so this page can carry a CSP
  with no 'unsafe-inline'.

  WHAT THIS PAGE MUST NEVER DO IS PROMISE ANYTHING. It knows only which URL
  Stripe redirected to, and a URL is not a receipt -- anyone can type one. The
  webhook is the sole authority for what an account owns, and the app re-asks
  the server when it comes forward. So the success copy says a payment was
  taken and is being confirmed; it never says a purchase is unlocked.
*/
(function () {
  "use strict";

  var params = new URLSearchParams(location.search);
  /* Anything that is not literally "success" is treated as a cancel. An
     unrecognised value must fall to the side that claims LESS. */
  var success = params.get("outcome") === "success";

  /* The language the pay page kept for this tab (../pay/pay.js: the app's
     own), else the browser's (2026-12-21). */
  var lang = "";
  try { lang = sessionStorage.getItem("makullveny.lang.v1") || ""; } catch (error) { lang = ""; }
  if (lang !== "es" && lang !== "en") lang = /^es\b/i.test(navigator.language || "") ? "es" : "en";
  document.documentElement.lang = lang;

  var ES = {
    "Payment received": "Pago recibido",
    "Checkout cancelled": "Pago cancelado",
    "Done · back to Makullveny": "Listo · volver a Makullveny",
    "Back to Makullveny": "Volver a Makullveny"
  };
  var ES_PAID =
    "Gracias. Makullveny está confirmando el pago con Stripe ahora: lo que " +
    "compraste aparece en la app en cuanto termine, normalmente en unos segundos.";
  var ES_CANCELLED =
    "No se cobró nada y nada cambió en tu cuenta. Puedes seguir justo donde lo dejaste.";
  var ES_STILL =
    "¿Sigues aquí? Puede que tu navegador esté bloqueando el regreso. Pulsa el botón " +
    "de arriba o vuelve a Makullveny por tu cuenta: se comprueba solo cada vez que " +
    "pasa al frente. Puedes cerrar esta pestaña.";

  var copy = success
    ? {
        title: "Payment received",
        lead:
          "Thank you. Makullveny is confirming the payment with Stripe now — " +
          "what you bought appears in the app as soon as that check clears, " +
          "usually within a few seconds.",
        link: "makullveny://checkout/success",
        /* The last step of paying on the web from the iPhone (2026-12-18):
           one clear word that it is over, and where the button goes. */
        button: "Done · back to Makullveny"
      }
    : {
        title: "Checkout cancelled",
        lead:
          "No payment was taken and nothing has changed on your account. " +
          "You can pick up right where you left off.",
        link: "makullveny://checkout/cancel",
        button: "Back to Makullveny"
      };

  if (lang === "es") {
    copy.title = ES[copy.title];
    copy.button = ES[copy.button];
    copy.lead = success ? ES_PAID : ES_CANCELLED;
    document.getElementById("fine").textContent = ES_STILL;
    var links = document.querySelectorAll ? document.querySelectorAll(".sm-foot a") : [];
    var spanish = { Support: "Ayuda", Privacy: "Privacidad", Terms: "Términos" };
    for (var i = 0; i < links.length; i += 1) links[i].textContent = spanish[links[i].textContent] || links[i].textContent;
  }

  document.title = "Makullveny — " + copy.title;
  document.getElementById("title").textContent = copy.title;
  document.getElementById("lead").textContent = copy.lead;

  var button = document.getElementById("open");
  button.href = copy.link;
  button.textContent = copy.button;

  /* Try the hand-off once, automatically. Browsers increasingly require a user
     gesture before following a custom scheme, and some show a permission
     prompt -- so this is an OPTIMISATION, never the mechanism. The button
     above is always present and always works, which is why it is rendered in
     the static HTML rather than created here: a script error must still leave
     a working way back. */
  try {
    location.href = copy.link;
  } catch (error) {
    /* Blocked. The button is the answer. */
  }

  /* Said only after the automatic attempt has had its chance, so the student
     is not told to press a button that is about to become unnecessary. */
  setTimeout(function () {
    document.getElementById("fine").textContent = lang === "es" ? ES_STILL :
      "Still here? Your browser may be blocking the hand-off. Press the button " +
      "above, or just switch back to Makullveny yourself — it checks again on " +
      "its own every time it comes to the front. You can close this tab.";
  }, 1500);
})();
