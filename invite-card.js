/*
  AN INVITE LINK'S CARD (t/ and i/, 2026-12-18).

  A Study Team invite (/t/#<CODE>) and a friend's invite (/i/#<CODE>) are
  read by somebody with no account yet. t/team.js and i/invite.js paint the
  code at once with no network, as they always have; this file then asks
  the app's mak-share edge function ("invite" action, the app repo's
  supabase/functions/mak-share) for what a stranger may see, and fills it
  in: the team's name, mascot and a few public faces, or the inviter's
  username and face. Never an email, never a team id, never points. If the
  server is not reachable, or does not know the action yet, the page simply
  stays as it was.

  It also gives the page ONE download button for this device, the same rule
  as room/room.js appDoorFor: the App Store on an iPhone, the computer's own
  download on Windows, macOS or Linux (../#download lands ON it), and "Get it
  for your computer" on an Android phone or a tablet.

  Same pinned origin as every other page that talks to the app's server
  (read/config.js, ALLOWED_API_ORIGINS, the page's connect-src).
*/
(function () {
  "use strict";

  var ALLOWED_API_ORIGINS = ["https://ddbksawvchsauiuiwvrl.supabase.co"];
  var APP_STORE_URL = "https://apps.apple.com/app/id6822058954";
  var DOWNLOAD_URL = "../#download";
  var TEAM_ART = ["grapes", "shapes", "books", "lantern", "candle", "heart", "tea", "galaxy", "acorn",
    "moon", "cloud", "mountain", "compass", "pine", "paper-plane", "sunflower", "seashell", "honey"];
  var AVATAR_FILES = {
    1: "mak-avatar-1-turtle-duck.png", 2: "mak-avatar-2-frog.png", 3: "mak-avatar-3-duck-on-water.png",
    4: "mak-avatar-4-glider.png", 5: "mak-avatar-5-tree.png", 6: "mak-avatar-6-jellyfish.png",
    7: "mak-avatar-7-mushroom.png", 8: "mak-avatar-8-dove.png"
  };
  var USERNAME = /^[A-Za-z0-9_]{3,40}$/;

  function apiOriginAllowed(url) {
    var parsed;
    try { parsed = new URL(String(url || "")); } catch (error) { return false; }
    return parsed.protocol === "https:" && ALLOWED_API_ORIGINS.indexOf(parsed.origin) >= 0;
  }

  function text(value, max) {
    return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
  }

  /* The one download door for this device (room/room.js appDoorFor). */
  function doorFor(userAgent, touchPoints) {
    var ua = String(userAgent || "").toLowerCase();
    /* iPad has the same App Store app since 2.875.8; iPadOS says "Macintosh", with a touch screen. */
    if (/iphone|ipod|ipad/.test(ua) || (/macintosh/.test(ua) && Number(touchPoints) > 1)) {
      return { kind: "iphone", href: APP_STORE_URL, words: "Download on the App Store" };
    }
    if (/android/.test(ua)) {
      return { kind: "other", href: DOWNLOAD_URL, words: "Get it for your computer" };
    }
    return { kind: "computer", href: DOWNLOAD_URL, words: "Download Makullveny" };
  }

  /* The seven student avatars a team may wear (the app's AVATAR_MASCOTS in
     src/studyTeamsModel.js: the key, then the avatar's own picture). The
     twelve stroke emblems ("owl" and the rest) keep the page's lantern. */
  var AVATAR_MASCOTS = { "turtle-duck": 1, frog: 2, "duck-on-water": 3, glider: 4, tree: 5, jellyfish: 6, mushroom: 7 };

  function teamArt(avatar) {
    if (typeof avatar !== "string" || !avatar) return "";
    if (Object.prototype.hasOwnProperty.call(AVATAR_MASCOTS, avatar)) return faceArt(AVATAR_MASCOTS[avatar]);
    var key = avatar.replace(/^team-/, "");
    return avatar.indexOf("team-") === 0 && TEAM_ART.indexOf(key) >= 0 ? "../assets/teams/mak-team-" + key + ".png" : "";
  }

  function faceArt(id) {
    return AVATAR_FILES[id] ? "../room/avatars/" + AVATAR_FILES[id] : "";
  }

  /* What the server said, re-shaped: nothing it sends is trusted as is. */
  function shapeCard(raw) {
    if (!raw || raw.ok !== true) return null;
    if (raw.kind === "team" && raw.team && typeof raw.team === "object") {
      var t = raw.team;
      var name = text(t.name, 40);
      if (!name) return null;
      return {
        kind: "team",
        name: name,
        motto: text(t.motto, 80),
        art: teamArt(t.avatar),
        members: Math.max(0, Math.min(999, Math.floor(Number(t.memberCount) || 0))),
        full: t.full === true,
        owner: USERNAME.test(String(t.owner || "")) ? String(t.owner) : "",
        faces: (Array.isArray(t.faces) ? t.faces : []).map(Number).filter(function (id) { return Boolean(AVATAR_FILES[id]); }).slice(0, 5)
      };
    }
    if (raw.kind === "friend" && raw.friend && typeof raw.friend === "object") {
      var f = raw.friend;
      return {
        kind: "friend",
        username: USERNAME.test(String(f.username || "")) ? String(f.username) : "",
        face: AVATAR_FILES[Number(f.avatarId)] ? Number(f.avatarId) : 0
      };
    }
    return null;
  }

  /* The words a team card puts on the page. */
  function teamWords(card) {
    return {
      title: "Join " + card.name + " on Makullveny",
      lead: card.owner
        ? "@" + card.owner + " invited you to study with " + card.name + "."
        : "You\u2019re invited to study with " + card.name + ".",
      what: card.full
        ? "This team is full right now (10 people). You can still get Makullveny and start your own."
        : "A Study Team locks in together and cheers each other on. " +
          (card.members === 1 ? "1 person is in it so far." : card.members + " people are in it so far.")
    };
  }

  function friendWords(card) {
    return {
      title: card.username ? "@" + card.username + " invited you to Makullveny" : "A friend invited you to Makullveny"
    };
  }

  function face(doc, id, size) {
    var img = doc.createElement("img");
    img.className = "face";
    img.src = faceArt(id);
    img.alt = "";
    img.width = size;
    img.height = size;
    return img;
  }

  function paintDoor(doc, door) {
    var get = doc.getElementById("get");
    if (!get) return;
    get.href = door.href;
    get.textContent = door.words;
    get.setAttribute("data-door", door.kind);
    if (door.kind === "iphone") { get.target = "_blank"; get.rel = "noreferrer"; }
    get.hidden = false;
  }

  function paintTeam(doc, card) {
    var words = teamWords(card);
    var title = doc.getElementById("title");
    var lead = doc.getElementById("lead");
    var what = doc.getElementById("what");
    var logo = doc.getElementById("logo");
    var faces = doc.getElementById("faces");
    if (title) title.textContent = words.title;
    if (lead) lead.textContent = words.lead;
    if (what) { what.textContent = words.what; what.hidden = false; }
    if (logo && card.art) { logo.src = card.art; logo.className = "logo mascot"; }
    if (faces && card.faces.length) {
      faces.textContent = "";
      card.faces.forEach(function (id) { faces.appendChild(face(doc, id, 34)); });
      var more = card.members - card.faces.length;
      if (more > 0) {
        var tail = doc.createElement("span");
        tail.className = "more";
        tail.textContent = "+" + more;
        faces.appendChild(tail);
      }
      faces.hidden = false;
    }
    doc.title = card.name + " \u2014 a Study Team on Makullveny";
  }

  function paintFriend(doc, card) {
    var title = doc.getElementById("title");
    var logo = doc.getElementById("logo");
    if (title) title.textContent = friendWords(card).title;
    if (logo && card.face) { logo.src = faceArt(card.face); logo.className = "logo face-big"; }
  }

  function ask(apiUrl, kind, code, done) {
    if (!apiOriginAllowed(apiUrl) || typeof XMLHttpRequest === "undefined") { done(null); return; }
    var request = new XMLHttpRequest();
    request.open("POST", apiUrl, true);
    request.setRequestHeader("Content-Type", "application/json");
    request.timeout = 12000;
    request.onload = function () {
      var said = null;
      try { said = JSON.parse(request.responseText); } catch (error) { said = null; }
      done(request.status === 200 ? shapeCard(said) : null);
    };
    request.onerror = function () { done(null); };
    request.ontimeout = function () { done(null); };
    request.send(JSON.stringify({ action: "invite", kind: kind, code: code }));
  }

  /* t/team.js and i/invite.js call this once they have a good code. */
  function start(doc, win, kind, code) {
    var nav = win && win.navigator ? win.navigator : {};
    paintDoor(doc, doorFor(nav.userAgent, nav.maxTouchPoints));
    if (!code) return;
    var config = win && win.MAKULLVENY_READER_CONFIG;
    ask(config && config.apiUrl, kind, code, function (card) {
      if (!card || card.kind !== kind) return;
      if (kind === "team") paintTeam(doc, card); else paintFriend(doc, card);
    });
  }

  var api = {
    ALLOWED_API_ORIGINS: ALLOWED_API_ORIGINS,
    apiOriginAllowed: apiOriginAllowed,
    doorFor: doorFor,
    shapeCard: shapeCard,
    teamWords: teamWords,
    friendWords: friendWords,
    teamArt: teamArt,
    faceArt: faceArt,
    paintTeam: paintTeam,
    paintFriend: paintFriend,
    paintDoor: paintDoor,
    start: start
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  if (typeof window !== "undefined") window.MakullvenyInviteCard = api;
})();
