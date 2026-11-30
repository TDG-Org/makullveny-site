/*
  BACK TO A LOCK IN ROOM AFTER SIGNING IN (2026-11-30).

  room/'s "I have a Makullveny account" leaves { token, at } in
  sessionStorage (this tab only; the token is never put in an address) and
  opens account/#signin. account/ loads THIS file and asks it where to go
  after a sign-in. It lives here, not in account.js, so that account.js
  still touches no storage at all (tests/account-page.test.js: nothing
  about a password is ever kept).

  It answers "room/#<token>" -- only a well-formed token, only for half an
  hour, only this site's own room page -- or "". room.js reads the same key
  when it opens, joins them as themselves, and forgets it.
  KEEP IN STEP with room/room.js RETURN_KEY and RETURN_MAX_MS.
*/
(function () {
  "use strict";

  var KEY = "makullveny.room.return";
  var MAX_MS = 30 * 60000;

  function roomReturn(storage, nowMs) {
    var kept = null;
    try { kept = JSON.parse((storage && storage.getItem(KEY)) || "null"); } catch (_error) { kept = null; }
    if (!kept || typeof kept !== "object" || !/^[0-9a-f]{32,64}$/.test(String(kept.token || ""))) return "";
    var at = Number(kept.at);
    if (!(at > 0) || nowMs - at > MAX_MS || nowMs < at - 60000) return "";
    return "room/#" + kept.token;
  }

  function tabStore() {
    try { return window.sessionStorage; } catch (_error) { return null; }
  }

  if (typeof window !== "undefined") {
    window.MakullvenyRoomReturn = {
      url: function () { return roomReturn(tabStore(), Date.now()); }
    };
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { KEY: KEY, MAX_MS: MAX_MS, roomReturn: roomReturn };
  }
})();
