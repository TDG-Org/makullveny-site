/*
  A FRIEND'S INVITE (i/, 2026-11-28). Reads the code from the fragment,
  checks it against the app's own invite-code alphabet, shows it big, and
  points "Open it" at makullveny://invite/<CODE>.

  THE ALPHABET IS THE APP'S: src/friendInviteModel.js normalizeCode in the
  Makullveny repo (8 characters, A-Z and 2-9 without I, O, 0 and 1; dashes,
  spaces and case are forgiven) -- the Study Team alphabet t/team.js uses
  too. tests/invite-page.test.js pins it. Anything else is never put into a
  link or onto the page.
*/
(function () {
  "use strict";

  var CODE_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;
  var DEEP_LINK_BASE = "makullveny://invite/";

  /* "abcd-efgh" -> "ABCDEFGH"; "" when it is not an invite code. */
  function normalizeCode(value) {
    var raw = typeof value === "string" ? value.toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
    return CODE_PATTERN.test(raw) ? raw : "";
  }

  /* "#ABCD-EFGH" (or "#abcdefgh") -> "ABCDEFGH". */
  function codeFromHash(hash) {
    var text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
    try { text = decodeURIComponent(text); } catch (error) { return ""; }
    return text.length <= 12 ? normalizeCode(text) : "";
  }

  function formatCode(code) {
    var clean = normalizeCode(code);
    return clean ? clean.slice(0, 4) + "-" + clean.slice(4) : "";
  }

  function deepLink(code) {
    var clean = normalizeCode(code);
    return clean ? DEEP_LINK_BASE + clean : "";
  }

  /* The page reads fine as written; this only adds the code (and points
     "Open it" at the invite). A link with no good code shows no code. */
  function paint(doc, hash) {
    var code = codeFromHash(hash);
    var codeNode = doc.getElementById("code");
    var note = doc.getElementById("codenote");
    var open = doc.getElementById("open");
    if (codeNode) { codeNode.textContent = code ? formatCode(code) : ""; codeNode.hidden = !code; }
    if (note) note.hidden = !code;
    if (open) open.href = code ? deepLink(code) : "makullveny://open";
    return code;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { CODE_PATTERN: CODE_PATTERN, DEEP_LINK_BASE: DEEP_LINK_BASE, normalizeCode: normalizeCode, codeFromHash: codeFromHash, formatCode: formatCode, deepLink: deepLink, paint: paint };
    return;
  }
  if (typeof document === "undefined") return;
  paint(document, window.location.hash);
  window.addEventListener("hashchange", function () { paint(document, window.location.hash); });
})();
