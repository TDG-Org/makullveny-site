/*
  A STUDY PLACE'S GUEST DOOR (/room/#<token>), 2026-11-16.

  The owner: "Study Places". A Study Team studies together in one of five
  places. Its owner may switch guest links on; a member then shares
  https://www.makullveny.com/room/#<token>. Someone with NO account opens it
  and joins in one step: a name, one of seven faces, one button.

  WHAT THIS PAGE MAY DO, AND NOTHING ELSE
    - before joining: show the place, who is there, the name field, the
      seven faces and Join;
    - after joining: the room. NO FREE TEXT ANYWHERE. A guest taps a tile
      and sends one of three preset reactions, or reports it with one of
      four fixed reasons, or leaves. tests/room-page.test.js fails if the
      joined room ever holds a text input or a textarea.
    - it collects the name and the face. No cookie, no analytics, and the
      name is never put in an address, a log or a title.

  THE SERVER is ONE keyless edge function, mak-room (the app repo's
  supabase/functions/mak-room, verify_jwt off, like mak-share for read/).
  This page posts { verb, ...fields } to it and NEVER sends an apikey or an
  Authorization header: this repository holds no key. The function holds
  the service key, limits each address, and calls the six SQL functions of
  20261117120000_mak_study_places.sql (granted to service_role only):
      peek   { token }
      join   { token, name, avatar }
      state  { seat, secret }
      react  { seat, secret, kind, to }
      leave  { seat, secret }
      report { seat, secret, target, reason }
  Every one answers HTTP 200 and a JSON object with `ok`. A token that never
  existed, was revoked, expired or whose room ended answers the SAME
  { ok:false, code:"gone" }, and so does this page for a function that is
  not deployed yet (404), a refused request or a malformed answer: "This
  room is not open any more." The server's own words are never shown; a
  code picks one of this file's fixed sentences.

  THE RULES ARE THE APP'S. ./studyPlaces.js (the places, the name rule, the
  faces, the reactions, the tile sizes, "1h 12m") and ./teamNameCheck.js are
  byte-for-byte copies of the app's src/ files. Nothing here re-states them.

  SAME HOUSE RULES AS u/, g/ AND team/: one pinned origin (./config.js,
  ALLOWED_API_ORIGINS and the connect-src in index.html agree, and the test
  checks all three), every string set with textContent, the token only in
  the fragment. NO BUILD STEP. `?demo=1` swaps the network for built-in
  sample people (demoApi below) and nothing else reads the query.
*/
(function () {
  "use strict";

  var hasWindow = typeof window !== "undefined";
  var SP = hasWindow && window.MakullvenyStudyPlaces
    ? window.MakullvenyStudyPlaces
    : (typeof require === "function" ? require("./studyPlaces.js") : null);

  /* KEEP IN STEP with read/read.js, u/profile.js, g/group.js, team/page.js. */
  var ALLOWED_API_ORIGINS = ["https://ddbksawvchsauiuiwvrl.supabase.co"];
  var API_PATH = "/functions/v1/mak-room";
  var VERBS = ["peek", "join", "state", "react", "leave", "report"];

  var POLL_MS = 10000;
  /* HIDDEN (studying in another tab): one read a minute. The server counts a
     guest "here" while their seat was read in the last 3 minutes
     (mak_place_guests.seen_at); with no read at all, a guest who switched tabs
     vanished from the host's room (measured 2026-12-07). A minute also stays
     inside Chrome's throttling of hidden tabs (one wake a minute). */
  var HIDDEN_POLL_MS = 60000;
  /* THE SHARED CLOCK, THE APP'S RULE (src/teamLockIn.js offsetFrom,
     bestOffset; 2026-12-07). Every answer carries the server's time; the
     answer took about half its round trip to come back, so the server is
     server_now + rtt/2 when it lands. The shortest round trip of the last
     five is the least noisy. Measured before this: the page set the offset
     to server_now - arrival, so it read up to a whole round trip late and
     jumped at every read. */
  var MAX_RTT_MS = 5000;
  var SAMPLES_KEPT = 5;
  /* A sample that disagrees with the kept clock by more than this (and more
     than its own round trip) means THIS DEVICE's clock was moved: the kept
     samples are dropped and the newest is the clock. */
  var CLOCK_JUMP_MS = 2000;
  /* The clock's tick lands this long after the shown second turns. */
  var TICK_SLACK_MS = 20;
  var REQUEST_TIMEOUT_MS = 20000;
  var BUBBLE_MS = 2400;
  /* "Sent." and friends leave by themselves; "Reconnecting…" stays. */
  var TOAST_MS = 4000;
  var SEAT_KEY = "makullveny.room.seat";
  var REMOVED_KEY = "makullveny.room.removed";

  var TOKEN_PATTERN = /^[0-9a-f]{32,64}$/;
  var UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var TILE_ID = /^[ug]:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var SECRET_PATTERN = /^[0-9a-f]{16,128}$/;

  /* The seven faces, in the app's order (src/avatarChoices.js). A stored
     digit is the whole contract; the file names are this site's copies. */
  var AVATAR_FILES = {
    1: "mak-avatar-1-turtle-duck.png",
    2: "mak-avatar-2-frog.png",
    3: "mak-avatar-3-duck-on-water.png",
    4: "mak-avatar-4-glider.png",
    5: "mak-avatar-5-tree.png",
    6: "mak-avatar-6-jellyfish.png",
    7: "mak-avatar-7-mushroom.png",
    8: "mak-avatar-8-dove.png"
  };
  /* The pale disc behind each animal is PART of the avatar (the app's
     src/avatarChoices.js `ground`; owner, 2026-11-18: "that background is
     part of the avatar!"). Same seven colours, by the same digit. */
  var AVATAR_GROUNDS = { 1: "#dcefdc", 2: "#dff0d8", 3: "#cfe3f4", 4: "#e3eef8", 5: "#e6f0dc", 6: "#f6dcec", 7: "#f8e7db", 8: "#dcd2f2" };
  var AVATAR_NAMES = { 1: "Turtle duck", 2: "Frog", 3: "Duck on water", 4: "Glider", 5: "Tree", 6: "Jellyfish", 7: "Mushroom", 8: "Dove" };

  var WORDS = {
    gone: "This room is not open any more.",
    locked: "This room is locked right now.",
    bad_name: "That name can’t be used here. Try another one.",
    too_fast: "Lots of people are joining. Try again in a moment.",
    full: "This room is full right now.",
    removed: "The team owner removed you from this room.",
    offline: "We couldn’t reach the room.",
    wrong: "That didn’t work. Try again."
  };
  var KNOWN_CODES = ["gone", "locked", "bad_name", "too_fast", "full", "removed", "ended", "bad_input"];
  var NAME_HINT = "One word, 2 to 16 characters.";
  var JOIN_WORDS = "Join Lock In session";
  var REPORT_REASONS = [
    { key: "name", label: "Their name" },
    { key: "behaviour", label: "How they are acting" },
    { key: "spam", label: "Spam" },
    { key: "other", label: "Something else" }
  ];

  /* THE TWO DOORS (2026-11-30, the owner: "check if that person does have a
     makullveny account so they can easily sign in, and just lock in
     straight in their browser"). The link's first screen shows the room and
     two buttons: "Join as a guest" and "I have a Makullveny account". The
     second goes to this site's OWN sign-in (account/#signin, the same TDG
     account as the app; no password box here) and comes straight back,
     joined. Someone already signed in on this site gets ONE button,
     "Join as <name>". STARTING a Lock In stays the app's job: where someone
     looks for it, one calm line and the App Store (a phone) or the download
     (a computer). */
  var RETURN_KEY = "makullveny.room.return";   // sessionStorage: { token, at } while they sign in
  var MINE_KEY = "makullveny.room.mine";       // sessionStorage: { token, joinedAt, team } for the end card
  var RETURN_MAX_MS = 30 * 60000;
  var APP_STORE_URL = "https://apps.apple.com/app/id6822058954";
  var DOWNLOAD_URL = "../#download";
  /* "Open in the Makullveny app" (2026-12-01): the app's own room link. The
     app shows this room and waits for one tap (Makullveny's src/roomLink.js).
     Tried ONLY when pressed: an automatic jump to a scheme the phone does not
     know shows an error, and a web page cannot tell whether the app is there.
     If the app has not come forward after APP_TRY_MS, one line points back at
     the doors on this page. */
  var APP_ROOM_BASE = "makullveny://room/";
  var APP_TRY_MS = 1500;
  /* Calm names a guest is offered, so the name step is one tap too. Every one
     passes the app's own name rule (tests/room-page.test.js checks). */
  var SUGGESTED_NAMES = ["Maple", "Fern", "Juniper", "Willow", "Robin", "Wren", "Sparrow", "Clover", "Hazel", "Aspen", "Cedar", "River"];

  /* SPANISH (every job here is English and Spanish). The site is English;
     this page follows the visitor's browser. The app's own words where the
     app has them (src/i18n.js: "sala", "Animar", "Lock In"). A string with no
     entry stays English. */
  var ES = {
    "This room is not open any more.": "Esta sala ya no está abierta.",
    "This room is locked right now.": "Esta sala está cerrada ahora mismo.",
    "That name can’t be used here. Try another one.": "Ese nombre no se puede usar aquí. Prueba con otro.",
    "Lots of people are joining. Try again in a moment.": "Se está uniendo mucha gente. Inténtalo en un momento.",
    "This room is full right now.": "Esta sala está llena ahora mismo.",
    "The team owner removed you from this room.": "El dueño del equipo te sacó de esta sala.",
    "We couldn’t reach the room.": "No pudimos conectar con la sala.",
    "That didn’t work. Try again.": "No funcionó. Inténtalo de nuevo.",
    "One word, 2 to 16 characters.": "Una palabra, de 2 a 16 caracteres.",
    "Join": "Unirme",
    "Join Lock In session": "Unirme al Lock In",
    "Joining…": "Uniéndote…",
    "Opening the room…": "Abriendo la sala…",
    "{team} is locking in here.": "{team} está haciendo Lock In aquí.",
    "Be the first one here.": "Sé la primera persona aquí.",
    "1 person studying now": "1 persona estudiando ahora",
    "{n} people studying now": "{n} personas estudiando ahora",
    "+{n} more here": "+{n} más aquí",
    "Already here": "Ya están aquí",
    "Guest": "Invitado",
    "{time} left": "Quedan {time}",
    "No timer: stay as long as you like": "Sin temporizador: quédate el tiempo que quieras",
    "Join as a guest": "Unirme como invitado",
    "I have a Makullveny account": "Tengo una cuenta de Makullveny",
    "Join as {name}": "Unirme como {name}",
    "Not you? Join as a guest": "¿No eres tú? Únete como invitado",
    "No account and no email needed.": "No hace falta cuenta ni correo.",
    "Signed in on this website. The room sees your name and picture.": "Sesión iniciada en este sitio. La sala ve tu nombre y tu foto.",
    "What name do you want to go by?": "¿Con qué nombre quieres aparecer?",
    "Pick a face": "Elige una cara",
    "Good name.": "Buen nombre.",
    "Back": "Atrás",
    "The room sees only this name and picture.": "La sala solo ve este nombre y esta foto.",
    "Ask whoever sent it for a new link.": "Pide un enlace nuevo a quien te lo envió.",
    "Start your own in the app.": "Empieza el tuyo en la app.",
    "Get it on the App Store": "Descárgala en el App Store",
    "Open in the Makullveny app": "Abrir en la app de Makullveny",
    "Don’t have the app? Join right here.": "¿No tienes la app? Únete aquí mismo.",
    "Download Makullveny": "Descargar Makullveny",
    "Check your connection and try again.": "Revisa tu conexión e inténtalo de nuevo.",
    "Try again": "Intentar de nuevo",
    "The team can open it again. Try in a little while.": "El equipo puede abrirla otra vez. Inténtalo en un rato.",
    "You left the room.": "Saliste de la sala.",
    "Come back any time while it is open.": "Vuelve cuando quieras mientras siga abierta.",
    "Join again": "Volver a unirme",
    "You locked in {minutes} minutes with {team}.": "Hiciste Lock In {minutes} minutos con {team}.",
    "You locked in 1 minute with {team}.": "Hiciste Lock In 1 minuto con {team}.",
    "You locked in with {team}.": "Hiciste Lock In con {team}.",
    "You locked in {minutes} minutes.": "Hiciste Lock In {minutes} minutos.",
    "You locked in 1 minute.": "Hiciste Lock In 1 minuto.",
    "Nice work.": "¡Buen trabajo!",
    "That session is over. Start your own in the app.": "Esa sesión terminó. Empieza la tuya en la app.",
    // The one offer after a room (2026-12-18).
    "Start your own Lock In": "Empieza tu propio Lock In",
    "Free on iPhone and iPad. Your own timer, your own friends.": "Gratis en iPhone y iPad. Tu propio temporizador, tus propios amigos.",
    "Free for Mac, Windows and Linux.": "Gratis para Mac, Windows y Linux.",
    "It runs on iPhone, iPad and computers.": "Funciona en iPhone, iPad y computadoras.",
    "Get it for your computer": "Descárgala en tu computadora",
    "Maybe later": "Quizás después",
    "Okay. Good work today.": "Vale. Buen trabajo hoy.",
    "That session is over.": "Esa sesión terminó.",
    "{team} ended it a little early.": "{team} lo terminó un poco antes.",
    "It was ended a little early.": "Se terminó un poco antes.",
    "You left a little early. Come back any time while it is open.": "Saliste un poco antes. Vuelve cuando quieras mientras siga abierta.",
    "High-five everyone": "Chocar los cinco con todos",
    "High-five sent": "Choque de cinco enviado",
    "Leave": "Salir",
    "People in this room": "Personas en esta sala",
    "Timer": "Temporizador",
    "Focus timer": "Temporizador de enfoque",
    "No timer": "Sin temporizador",
    "Tap someone to cheer them on.": "Toca a alguien para animarle.",
    "Send a reaction": "Enviar una reacción",
    "Report": "Reportar",
    "Close": "Cerrar",
    "Cancel": "Cancelar",
    "Report {name}": "Reportar a {name}",
    "What is wrong? The team owner will see it.": "¿Qué pasa? El dueño del equipo lo verá.",
    "Their name": "Su nombre",
    "How they are acting": "Cómo se comporta",
    "Spam": "Spam",
    "Something else": "Otra cosa",
    "Reconnecting…": "Reconectando…",
    "One at a time. Try again in a moment.": "De uno en uno. Inténtalo en un momento.",
    "Sent.": "Enviado.",
    "Reported. Thank you.": "Reportado. Gracias.",
    "with {team}": "con {team}",
    "Cheer": "Animar",
    "Kind": "Cariño",
    "On fire": "En racha",
    "{label} for {name}": "{label} para {name}",
    "Pick a name from 2 to 16 characters.": "Elige un nombre de 2 a 16 caracteres.",
    "One word, please: a first name or a nickname.": "Una sola palabra, por favor: un nombre o un apodo.",
    "Letters and numbers only.": "Solo letras y números.",
    "No phone numbers, please.": "Nada de números de teléfono, por favor.",
    "That name has a word we keep out. Try another one.": "Ese nombre tiene una palabra que no permitimos. Prueba con otro.",
    "The Cabin": "La Cabaña",
    "The Reading Room": "La Sala de Lectura",
    "The Night Train": "El Tren Nocturno",
    "The Rainy Café": "El Café Lluvioso",
    "The Lantern Study": "El Estudio de los Faroles",
    "Pick the name this room sees.": "Elige el nombre que verá esta sala.",
    "Back to the room": "Volver a la sala",
    "This room could not open. Refresh the page to try again.": "Esta sala no pudo abrirse. Recarga la página para intentarlo de nuevo.",
    "{name} (you)": "{name} (tú)",
    "just joined": "acaba de entrar",
    "Try again in a little while.": "Inténtalo de nuevo en un rato.",
    "{place} — a Study Place on Makullveny": "{place} — un lugar de estudio en Makullveny",
    "Turtle duck": "Pato tortuga",
    "Frog": "Rana",
    "Duck on water": "Pato en el agua",
    "Glider": "Avión de papel",
    "Tree": "Árbol",
    "Jellyfish": "Medusa",
    "Mushroom": "Hongo",
    "Dove": "Paloma"
  };

  function langOf(language) { return /^es(?:\b|[-_])/i.test(String(language || "")) ? "es" : "en"; }

  /* English words in, this visitor's words out, with {name} style holes. */
  function wordsFor(lang, english, vars) {
    var out = lang === "es" && Object.prototype.hasOwnProperty.call(ES, english) ? ES[english] : String(english);
    Object.keys(vars || {}).forEach(function (key) { out = out.split("{" + key + "}").join(String(vars[key])); });
    return out;
  }

  /* The one door out to the app: the App Store on an iPhone or an iPad
     (one app since 2.875.8, as ../download.js says), the
     download on a computer. An Android phone or tablet (2026-12-18) is
     "Get it for your computer", as the site's own hero says to it: the
     download section holds the one note written for it. ../#download lands
     ON the right button (../download.js landOnDownload). */
  function appDoorFor(userAgent, touchPoints) {
    var ua = String(userAgent || "").toLowerCase();
    /* iPad has the same App Store app since 2.875.8; iPadOS says "Macintosh", with a touch screen. */
    if (/iphone|ipod|ipad/.test(ua) || (/macintosh/.test(ua) && Number(touchPoints) > 1)) {
      return { kind: "iphone", href: APP_STORE_URL, words: "Get it on the App Store" };
    }
    if (/android/.test(ua)) {
      return { kind: "other", href: DOWNLOAD_URL, words: "Get it for your computer" };
    }
    return { kind: "computer", href: DOWNLOAD_URL, words: "Download Makullveny" };
  }

  /* The small line under the offer's door, by the door's kind. */
  var OFFER_SUB = {
    iphone: "Free on iPhone and iPad. Your own timer, your own friends.",
    computer: "Free for Mac, Windows and Linux.",
    other: "It runs on iPhone, iPad and computers."
  };

  /* An iPhone or an iPad: the only places "Open in the Makullveny app" is
     offered (the app is on the App Store). iPadOS asks for the desktop site,
     so a "Macintosh" with a touch screen is an iPad. */
  function canOpenApp(userAgent, touchPoints) {
    var ua = String(userAgent || "").toLowerCase();
    if (/iphone|ipod|ipad/.test(ua)) return true;
    return /macintosh/.test(ua) && Number(touchPoints) > 1;
  }

  /* The app's link for this room, or "" for anything that is not a token. */
  function appRoomLink(token) {
    return TOKEN_PATTERN.test(String(token || "")) ? APP_ROOM_BASE + token : "";
  }

  /* The room name a signed-in person goes by: their display name's first
     word, else their username, else the display name run together -- the
     first that passes the app's own rule. "" when none does (they pick one). */
  function nameForMe(me) {
    if (!me || typeof me !== "object" || !SP) return "";
    var display = String(me.displayName || "").replace(/\s+/g, " ").trim();
    var tries = [display.split(" ")[0], String(me.username || ""), display.replace(/\s+/g, "")];
    for (var i = 0; i < tries.length; i += 1) {
      if (!tries[i]) continue;
      var checked = SP.guestName(tries[i]);
      if (checked.ok) return checked.name;
    }
    return "";
  }

  /* The way back from the sign-in page: only to THIS page, only for a
     well-formed token, only for half an hour. */
  function readReturn(storage, nowMs) {
    var kept = readJson(storage, RETURN_KEY);
    if (!kept || typeof kept !== "object" || !TOKEN_PATTERN.test(String(kept.token || ""))) return null;
    if (!(Number(kept.at) > 0) || nowMs - Number(kept.at) > RETURN_MAX_MS || nowMs < Number(kept.at) - 60000) return null;
    return { token: String(kept.token), at: Number(kept.at) };
  }

  // ------------------------------------------------------------ pure parts ---

  function text(value, max) {
    return typeof value === "string"
      ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
  }

  function stamp(value) {
    var at = Date.parse(typeof value === "string" ? value : "");
    return Number.isFinite(at) ? at : 0;
  }

  function whole(value, max) {
    var n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), max) : 0;
  }

  function apiOriginAllowed(url) {
    var parsed;
    try { parsed = new URL(String(url || "")); } catch (error) { return false; }
    return parsed.protocol === "https:" && ALLOWED_API_ORIGINS.indexOf(parsed.origin) >= 0;
  }

  /* The one address every verb is posted to, or "" when the config names
     anything but <the one origin>/functions/v1/mak-room. */
  function apiAddress(config) {
    var url = config && typeof config.apiUrl === "string" ? config.apiUrl : "";
    if (!apiOriginAllowed(url)) return "";
    var parsed = new URL(url);
    return parsed.pathname === API_PATH && !parsed.search && !parsed.hash ? parsed.origin + API_PATH : "";
  }

  function tokenFromHash(hash) {
    var raw = String(hash == null ? "" : hash).replace(/^#/, "").replace(/\/+$/, "");
    return TOKEN_PATTERN.test(raw) ? raw : "";
  }

  function isDemo(search) {
    return /(?:^\?|&)demo=1(?:&|$)/.test(String(search || ""));
  }

  /* avatar_id 1..7 is that face. Anything else (0 = "never picked") still
     HAS a face: the dove (8), the app's own rule since 2026-12-08 (owner:
     "make dove (bird) default avatar"; src/avatarChoices.js defaultAvatarId).
     The dove is drawn, never stored or offered as a pick. Never a letter.
     The seed is kept so no caller changes. */
  var DEFAULT_FACE = 8;
  function faceId(avatarId, seed) {
    var n = Math.floor(Number(avatarId));
    if (n >= 1 && n <= 7) return n;
    return DEFAULT_FACE;
  }

  /* The same picture as WebP (tools/make-room-art.mjs writes one beside every
     JPEG and PNG). The <img> keeps the original as its src, so a browser that
     cannot read WebP, or a copy that is missing, still draws it. */
  function webpOf(src) { return String(src).replace(/\.(?:jpg|png)$/, ".webp"); }

  function avatarSrc(id, base) {
    return (base == null ? "./" : base) + "avatars/" + AVATAR_FILES[faceId(id, "")];
  }

  function artSrc(placeKey, portrait, base) {
    var place = SP.placeFor(placeKey);
    return place ? (base == null ? "./" : base) + "art/" + place.key + "-" + (portrait ? "portrait" : "landscape") + ".jpg" : "";
  }

  function shapePerson(raw) {
    var p = raw && typeof raw === "object" ? raw : {};
    var guest = p.guest === true;
    return {
      id: typeof p.id === "string" && TILE_ID.test(p.id) ? p.id : "",
      name: text(p.name, 40) || (guest ? "Guest" : "Teammate"),
      avatar: faceId(p.avatar_id, p.seed),
      guest: guest,
      joinedAt: typeof p.joined_at === "string" ? p.joined_at : "",
      left: p.left === true,
      me: false
    };
  }

  /* A STUDY ROOM'S CLASS BANNER (2026-12-18, owner N9): the host's GIF or
     picture for that class, as mak_open_room_peek sends it in study.banner.
     The SAME four hosts and path rule as the app (src/bannerLook.js
     shareLink) and this page's img-src: https only, no query, a picture
     path. Anything else is no banner. -> { link, still, moves } or null. */
  var BANNER_HOSTS = [/^([a-z0-9-]+\.)+giphy\.com$/, /^([a-z0-9-]+\.)+tenor\.com$/, /^i\.imgur\.com$/, /^upload\.wikimedia\.org$/];
  var BANNER_URL = /^https:\/\/([a-z0-9.-]+)(\/[A-Za-z0-9._~\/-]+\.(gif|jpg|jpeg|png|webp))$/;
  function bannerLink(value) {
    var raw = typeof value === "string" ? value : "";
    if (raw.length > 512) return "";
    var m = BANNER_URL.exec(raw);
    if (!m) return "";
    for (var i = 0; i < BANNER_HOSTS.length; i += 1) if (BANNER_HOSTS[i].test(m[1])) return raw;
    return "";
  }
  function bannerFrom(study) {
    var b = study && typeof study === "object" && study.banner && typeof study.banner === "object" ? study.banner : null;
    var link = b ? bannerLink(b.link) : "";
    if (!link) return null;
    var moving = /\.gif$/.test(link);
    // GIPHY's own still ("" for another host's GIF: it is shown moving, or
    // not at all, never as a GIF that moves when it should rest).
    var still = bannerLink(b.still) || (moving ? "" : link);
    var moves = moving && b.still_only !== true;
    if (!still && !moves) return null;
    return { link: link, still: still, moves: moves };
  }

  /* What the link's front door draws, or null (an unknown place is a room
     this page cannot show: the "not open" card). */
  function shapePeek(raw) {
    var r = raw && typeof raw === "object" ? raw : {};
    var place = r.ok === true ? SP.placeFor(r.place) : null;
    if (!place) return null;
    var people = (Array.isArray(r.people) ? r.people.slice(0, 60) : []).map(shapePerson)
      .filter(function (p) { return !p.left; });
    return {
      place: place,
      teamName: text(r.team_name, 40),
      locked: r.locked === true,
      endless: r.endless === true,
      endsAt: stamp(r.ends_at),
      serverNow: stamp(r.server_now),
      count: Math.max(whole(r.count, 100000), people.length),
      people: people,
      banner: bannerFrom(r.study)
    };
  }

  /* The room as a seated guest draws it, or null. People who left are not
     in it; I always am, first. */
  function shapeState(raw) {
    var r = raw && typeof raw === "object" ? raw : {};
    var place = r.ok === true ? SP.placeFor(r.place) : null;
    var me = r.me && typeof r.me === "object" ? r.me : null;
    if (!place || !me || typeof me.key !== "string" || !TILE_ID.test(me.key)) return null;
    var mine = {
      id: me.key,
      name: text(me.name, 40) || "Guest",
      avatar: faceId(me.avatar_id, me.key),
      guest: true,
      joinedAt: typeof me.joined_at === "string" ? me.joined_at : "",
      left: false,
      me: true
    };
    var seenIds = {};
    seenIds[mine.id] = true;
    var others = [];
    (Array.isArray(r.people) ? r.people.slice(0, 260) : []).forEach(function (row) {
      var p = shapePerson(row);
      if (!p.id || p.left || seenIds[p.id]) return;
      seenIds[p.id] = true;
      others.push(p);
    });
    return {
      place: place,
      teamName: text(r.team_name, 40),
      endless: r.endless === true,
      endsAt: stamp(r.ends_at),
      serverNow: stamp(r.server_now),
      me: mine,
      people: SP.orderPeople([mine].concat(others)),
      reactions: Array.isArray(r.reactions) ? r.reactions : []
    };
  }

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  /* "24:37", "1:02:03". Rounded DOWN, both ways, as the app's own clock
     (src/teamLockIn.js clockText): at the same instant the browser and the
     app show the same second (2026-12-07; it used to round a countdown up,
     one second ahead of the app). */
  function clockText(ms, down) {
    var total = Math.max(0, Number(ms) || 0) / 1000;
    var s = Math.floor(total);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    return (h ? h + ":" + pad(m) : String(m)) + ":" + pad(s % 60);
  }

  /* One answer's view of the server clock (the app's offsetFrom): how far
     ahead of this device the server is, taking out half the round trip. */
  function offsetFrom(serverNowMs, sentAt, receivedAt) {
    var server = Number(serverNowMs);
    var sent = Number(sentAt);
    var got = Number(receivedAt);
    if (!Number.isFinite(server) || !server || !Number.isFinite(sent) || !Number.isFinite(got) || got < sent) return null;
    var rtt = got - sent;
    if (rtt > MAX_RTT_MS) return null;
    return { offset: Math.round(server + rtt / 2 - got), rtt: rtt };
  }

  function bestOffset(samples) {
    var list = Array.isArray(samples) ? samples.filter(function (s) { return s && Number.isFinite(s.offset); }) : [];
    if (!list.length) return 0;
    return list.reduce(function (best, s) { return s.rtt < best.rtt ? s : best; }, list[0]).offset;
  }

  /* The kept samples, newest last. A device clock that was moved shows up
     as a sample far from the kept clock: start again from it. */
  function addSample(samples, sample) {
    var list = (Array.isArray(samples) ? samples : []).filter(function (s) { return s && Number.isFinite(s.offset); });
    if (!sample || !Number.isFinite(sample.offset)) return list;
    if (list.length && Math.abs(sample.offset - bestOffset(list)) > Math.max(CLOCK_JUMP_MS, sample.rtt)) return [sample];
    list.push(sample);
    return list.slice(-SAMPLES_KEPT);
  }

  /* How long until a clock showing `ms` (down: left, up: gone) shows a new
     second, plus the slack so the new second has surely turned. */
  function msToNextSecond(ms, down) {
    var n = Math.max(0, Number(ms) || 0);
    var part = down ? n % 1000 : 1000 - (n % 1000);
    return (part > 0 ? part : 1000) + TICK_SLACK_MS;
  }

  /* The right-hand timer. Not endless: the countdown to ends_at on the
     SERVER's clock. Endless: a count-up from when I sat down, "No timer". */
  function timerView(state, serverNowMs) {
    if (state.endless) {
      return { label: "No timer", clock: clockText(serverNowMs - stamp(state.me.joinedAt), false), over: false };
    }
    var left = state.endsAt - serverNowMs;
    return { label: "Focus timer", clock: clockText(left, true), over: left <= 0 };
  }

  function countWords(count) {
    if (count <= 0) return "Be the first one here.";
    return count === 1 ? "1 person studying now" : count + " people studying now";
  }

  /* One answer shape for everything the network can do: { ok:true, ... }
     as the server sent it, or { ok:false, code } with a code this page
     knows. 404 (the function is not deployed yet), a refused
     request and a malformed body are all "gone"; only a dead connection or
     a server fault is "offline" (the card with Try again). */
  function answerFor(status, said) {
    var body = said && typeof said === "object" && !Array.isArray(said) ? said : null;
    if (status >= 200 && status < 300) {
      if (!body || typeof body.ok !== "boolean") return { ok: false, code: "gone" };
      if (body.ok) return body;
      return { ok: false, code: KNOWN_CODES.indexOf(body.code) >= 0 ? body.code : "gone" };
    }
    if (status === 429) return { ok: false, code: "too_fast" };
    if (!status || status >= 500) return { ok: false, code: "offline" };
    return { ok: false, code: "gone" };
  }

  function createApi(options) {
    var o = options || {};
    var doFetch = o.fetch;
    var address = apiAddress(o.config);
    return function call(verb, fields) {
      if (VERBS.indexOf(verb) < 0 || !address || typeof doFetch !== "function") {
        return Promise.resolve({ ok: false, code: "gone" });
      }
      var body = { verb: verb };
      Object.keys(fields || {}).forEach(function (key) { if (key !== "verb") body[key] = fields[key]; });
      /* NO KEY, EVER: mak-room runs with verify_jwt off. Content-Type is the
         one header this page sends, whatever ./config.js says. */
      var init = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
        cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" };
      var timer = null;
      if (typeof AbortController === "function") {
        var stop = new AbortController();
        init.signal = stop.signal;
        timer = setTimeout(function () { stop.abort(); }, REQUEST_TIMEOUT_MS);
      }
      var sent;
      try { sent = Promise.resolve(doFetch(address, init)); } catch (error) { sent = Promise.reject(error); }
      return sent.then(function (response) {
        var status = response && Number(response.status) || 0;
        var read = response && typeof response.json === "function" ? response.json() : null;
        return Promise.resolve(read).catch(function () { return null; }).then(function (said) {
          return answerFor(status, said);
        });
      }, function () {
        return { ok: false, code: "offline" };
      }).then(function (answer) {
        if (timer) clearTimeout(timer);
        return answer;
      });
    };
  }

  // -------------------------------------------- what one tab remembers ---

  function readJson(storage, key) {
    try { return storage ? JSON.parse(storage.getItem(key) || "null") : null; } catch (error) { return null; }
  }

  function writeJson(storage, key, value) {
    try { if (storage) storage.setItem(key, JSON.stringify(value)); } catch (error) { /* private window */ }
  }

  function seatFrom(raw, token) {
    var r = raw && typeof raw === "object" ? raw : {};
    return typeof r.seat === "string" && UUID_PATTERN.test(r.seat)
      && typeof r.secret === "string" && SECRET_PATTERN.test(r.secret) && TOKEN_PATTERN.test(String(token || ""))
      ? { seat: r.seat, secret: r.secret, token: token } : null;
  }

  // The seat a reload keeps, and only for the link it was made with.
  function readSeat(storage, token) {
    var kept = readJson(storage, SEAT_KEY);
    return kept && kept.token === token ? seatFrom(kept, token) : null;
  }

  function writeSeat(storage, seat) { writeJson(storage, SEAT_KEY, seat); }

  function clearSeat(storage) {
    try { if (storage) storage.removeItem(SEAT_KEY); } catch (error) { /* private window */ }
  }

  function removedList(storage) {
    var list = readJson(storage, REMOVED_KEY);
    return Array.isArray(list) ? list.filter(function (t) { return typeof t === "string" && TOKEN_PATTERN.test(t); }) : [];
  }

  function wasRemoved(storage, token) { return removedList(storage).indexOf(token) >= 0; }

  function markRemoved(storage, token) {
    if (!TOKEN_PATTERN.test(String(token || ""))) return;
    var list = removedList(storage).filter(function (t) { return t !== token; });
    list.push(token);
    writeJson(storage, REMOVED_KEY, list.slice(-20));
  }

  // ------------------------------------------------------------ the demo ---

  var DEMO_TOKEN = "d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0";
  var DEMO_SEAT = "00000000-0000-4000-8000-0000000000aa";
  var DEMO_SECRET = "abababababababababababababababab";
  var DEMO_PEOPLE = [
    ["maya_r", 2, false, 41], ["Teammate", 0, false, 73], ["jonah", 5, false, 12], ["Sofi", 7, true, 6],
    ["Kai", 4, true, 2], ["lena.b", 6, false, 28], ["Noor", 1, true, 17], ["theo", 0, false, 55],
    ["Ines", 3, true, 9], ["wren", 5, false, 33], ["Abel", 2, true, 21], ["Juno", 7, true, 4]
  ];

  /* The same six verbs, answered from sample people. ONLY when the address
     says ?demo=1: &view=room sits down at once, &view=end is a finished
     session, &place=<key>, &endless=1, &people=<n>. Nothing leaves the tab. */
  function demoApi(options) {
    var o = options || {};
    var now = o.now || Date.now;
    var params = new URLSearchParams(String(o.search || ""));
    var place = SP.placeKey(params.get("place")) || "cabin";
    var endless = params.get("endless") === "1";
    var ended = params.get("view") === "end";
    /* ?demo=1&state=gone|locked|full|offline|removed draws that screen, for
       pictures of every state (2026-11-30). Still nothing is sent. */
    var DEMO_BANNER = { link: "https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif", still: "https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy_s.gif", still_only: false };
    var forced = ["gone", "locked", "full", "offline", "removed"].indexOf(params.get("state")) >= 0 ? params.get("state") : "";
    var wanted = params.get("people") === null ? 6 : Number(params.get("people"));
    var size = Number.isFinite(wanted) && wanted >= 0 ? Math.min(Math.floor(wanted), 80) : 6;
    var born = now();
    var endsAt = born + (24 * 60 + 37) * 1000;
    var me = null;
    var reactions = [];
    var nextReaction = 1;
    var asked = 0;

    function iso(ms) { return new Date(ms).toISOString(); }
    function uuid(i) { return "00000000-0000-4000-8000-" + ("000000000000" + (i + 1)).slice(-12); }

    function people(withIds) {
      var out = [];
      for (var i = 0; i < size; i += 1) {
        var row = DEMO_PEOPLE[i % DEMO_PEOPLE.length];
        var id = (row[2] ? "g:" : "u:") + uuid(i);
        var person = { name: i < DEMO_PEOPLE.length ? row[0] : row[0] + (Math.floor(i / DEMO_PEOPLE.length) + 1),
          avatar_id: row[1], seed: row[0] === "Teammate" ? "makullveny" : uuid(i), guest: row[2] };
        if (withIds) { person.id = id; person.joined_at = iso(born - row[3] * 60000); person.left = false; }
        out.push(person);
      }
      if (me) {
        var mine = { name: me.name, avatar_id: me.avatar_id, seed: DEMO_SEAT, guest: true };
        if (withIds) { mine.id = "g:" + DEMO_SEAT; mine.joined_at = me.joined_at; mine.left = false; }
        out.push(mine);
      }
      return out;
    }

    function sit(name, avatar) {
      me = { id: DEMO_SEAT, key: "g:" + DEMO_SEAT, name: name, avatar_id: avatar, joined_at: iso(now()) };
    }

    function state() {
      if (!me) sit("Robin", 3);
      asked += 1;
      // Every other read, someone in the room sends one preset reaction.
      if (asked > 1 && asked % 2 === 0 && size > 0) {
        var from = (asked / 2) % size;
        var kind = SP.REACTIONS[(asked / 2) % SP.REACTIONS.length].key;
        var row = DEMO_PEOPLE[from % DEMO_PEOPLE.length];
        reactions.push({ id: nextReaction++, from: (row[2] ? "g:" : "u:") + uuid(from),
          to: asked % 4 === 0 ? me.key : null, kind: kind, at: iso(now()) });
      }
      return { ok: true, place: place, team_name: "Night Owls", team_avatar: "team-lantern", locked: false,
        endless: endless, started_at: iso(born - 20 * 60000), ends_at: iso(endsAt), status: "live",
        server_now: iso(now()), me: me, people: people(true), reactions: reactions.slice(-60) };
    }

    function answer(verb, body) {
      if (forced === "gone" || forced === "offline") return { ok: false, code: forced };
      if (forced === "full" && verb === "join") return { ok: false, code: "full" };
      if (forced === "removed" && verb === "state") return { ok: false, code: "removed" };
      if (verb === "peek") {
        return { ok: true, place: place, team_name: "Night Owls", team_avatar: "team-lantern", locked: forced === "locked",
          endless: endless, ends_at: iso(endsAt), server_now: iso(now()), count: size, people: people(false),
          // &banner=1: a study room wearing its class's GIF (pictures of N9).
          study: params.get("banner") === "1" ? { code: "CHE 1150", exam: "Midterm", banner: DEMO_BANNER } : null };
      }
      if (verb === "join") {
        var named = SP.guestName(body.name);
        if (!named.ok) return { ok: false, code: "bad_name" };
        sit(named.name, SP.guestAvatar(body.avatar));
        return { ok: true, seat: DEMO_SEAT, secret: DEMO_SECRET, state: state() };
      }
      if (verb === "state" && ended) {
        // The first read is the room at its last second (sat down 25 minutes
        // ago), the next says it ended: the end card as a guest sees it.
        if (asked > 0) return { ok: false, code: "ended" };
        if (!me) sit("Robin", 3);
        me.joined_at = iso(now() - 25 * 60000);
        endsAt = now() - 1000;
        return state();
      }
      if (verb === "state") return state();
      if (verb === "react") {
        if (!me) sit("Robin", 3);
        reactions.push({ id: nextReaction++, from: me.key, to: body.to || null, kind: body.kind, at: iso(now()) });
        return { ok: true };
      }
      return { ok: true };
    }

    return function call(verb, body) {
      return Promise.resolve(VERBS.indexOf(verb) >= 0 ? answer(verb, body || {}) : { ok: false, code: "gone" });
    };
  }

  // ------------------------------------------------------------- the page ---

  function sessionStore() {
    try { return hasWindow ? window.sessionStorage : null; } catch (error) { return null; }
  }

  /* mount(root, deps) draws the whole page into `root` and returns
     { view(), poll(), tick(), destroy() }. Everything it touches can be
     handed in (fetch, storage, now, document, location, timers, viewport),
     which is how tests/room-page.test.js runs it with no browser. */
  function mount(root, deps) {
    var d = deps || {};
    var win = d.window || (hasWindow ? window : null);
    var doc = d.document || (hasWindow ? window.document : null);
    var loc = d.location || (win ? win.location : { hash: "", search: "" });
    var now = d.now || function () { return Date.now(); };
    var demo = isDemo(loc.search);
    var storage = demo ? null : (d.storage !== undefined ? d.storage : sessionStore());
    var base = typeof d.base === "string" ? d.base : "./";
    var config = d.config || (win && win.MAKULLVENY_ROOM_CONFIG) || {};
    var T = {
      setTimeout: d.setTimeout || function (fn, ms) { return setTimeout(fn, ms); },
      clearTimeout: d.clearTimeout || function (id) { clearTimeout(id); },
      setInterval: d.setInterval || function (fn, ms) { return setInterval(fn, ms); },
      clearInterval: d.clearInterval || function (id) { clearInterval(id); }
    };
    var rawCall = demo
      ? demoApi({ now: now, search: loc.search })
      : createApi({ fetch: d.fetch || (win && typeof win.fetch === "function" ? win.fetch.bind(win) : null), config: config });
    var samples = [];
    /* Every answer that carries the server's time is one more sample of the
       shared clock (a join's is inside its `state`). */
    function call(verb, fields) {
      var sent = now();
      return rawCall(verb, fields).then(function (answer) {
        var said = answer && answer.ok ? (answer.server_now || (answer.state && answer.state.server_now)) : "";
        var sample = said ? offsetFrom(stamp(said), sent, now()) : null;
        if (sample) { samples = addSample(samples, sample); offset = bestOffset(samples); }
        return answer;
      });
    }

    var view = "loading";
    var token = "";
    var seat = null;          // { seat, secret, token } while I hold a seat
    var state = null;         // the last shaped room
    var offset = 0;           // server clock minus this device's clock
    var artShown = "";
    var artPlace = "";
    var artWidth = 0;
    var pollTimer = null;
    var tickTimer = null;
    var polling = false;
    var ticks = 0;
    var askedAtZero = false;
    var firstState = true;
    var seen = new Set();
    var tiles = {};
    var lastOrder = "";
    var sheetFor = "";
    var busyReact = false;
    var dead = false;
    var room = null;          // the room's own nodes while it is drawn
    var doorTimer = null;     // the door's own 1 s clock
    var toastTimer = null;    // clears the room's last short message
    var doorClock = null;     // { node, peek } while the door shows a timer
    var lastPeek = null;      // the door last drawn (Back from the name step)
    var step = "";            // "door" | "name" while not seated
    var nav = win && win.navigator ? win.navigator : {};
    var lang = langOf(d.language !== undefined ? d.language : nav.language);
    var userAgent = d.userAgent !== undefined ? d.userAgent : nav.userAgent;
    var touchPoints = d.maxTouchPoints !== undefined ? d.maxTouchPoints : nav.maxTouchPoints;
    var appTry = null;        // { timer, left } while "Open in the app" waits
    var rand = d.random || Math.random;
    /* Who is signed in on THIS website (account/me.js keeps three public
       facts in localStorage). Re-checked here: storage is just input. */
    function getMe() {
      var raw = null;
      if (typeof d.me === "function") raw = d.me();
      else if (demo) raw = /(?:^\?|&)me=1(?:&|$)/.test(String(loc.search || "")) ? { username: "robin_k", displayName: "Robin K", avatarId: 3 } : null;
      else if (win && win.MakullvenyMe && typeof win.MakullvenyMe.get === "function") raw = win.MakullvenyMe.get();
      if (!raw || typeof raw !== "object") return null;
      var avatarId = Number(raw.avatarId);
      var me = {
        username: /^[A-Za-z0-9_]{3,20}$/.test(String(raw.username || "")) ? String(raw.username) : "",
        displayName: text(raw.displayName, 80),
        avatarId: avatarId >= 1 && avatarId <= 7 && Math.floor(avatarId) === avatarId ? avatarId : 0
      };
      return me.username || me.displayName ? me : null;
    }
    function say(english, vars) { return wordsFor(lang, english, vars); }

    // The page is written in English; a Spanish browser gets it named so, and
    // the footer's words (index.html data-es) with it.
    if (lang === "es" && doc && doc.documentElement && typeof doc.querySelectorAll === "function") {
      doc.documentElement.lang = "es";
      Array.prototype.forEach.call(doc.querySelectorAll("[data-es]"), function (node) {
        node.textContent = node.getAttribute("data-es");
      });
    }

    var art = el("div", "rm-art");
    art.setAttribute("aria-hidden", "true");
    var stage = el("div", "rm-stage");
    root.textContent = "";
    root.append(art, stage);
    if (demo) {
      var flag = el("p", "rm-demo", "Demo: sample people, nothing is sent");
      root.append(flag);
    }

    // ---- small builders ----

    function el(tag, className, words) {
      var node = doc.createElement(tag);
      if (className) node.className = className;
      if (words != null) node.textContent = String(words);
      return node;
    }

    // A step swapped in by keyboard (a click with no pointer) takes the focus
    // with it; a tap or a mouse click is left alone, so no keyboard pops up.
    var byKeys = false;
    function followKeys(box, selector) {
      if (!byKeys) return;
      byKeys = false;
      var next = typeof box.querySelector === "function" && box.querySelector(selector);
      if (next) next.focus();
    }

    function button(className, words, onClick) {
      var b = el("button", className, words);
      b.type = "button";
      b.addEventListener("click", onClick);
      return b;
    }

    function link(className, words, href) {
      var a = el("a", className, words);
      a.href = href;
      return a;
    }

    function face(avatar) {
      var disc = el("span", "rm-face");
      var ground = AVATAR_GROUNDS[faceId(avatar, "")];
      if (ground) disc.style.setProperty("--rm-face-ground", ground);
      var img = el("img");
      img.alt = "";
      img.width = 192;
      img.height = 192;
      img.draggable = false;
      disc.append(picture(img, avatarSrc(avatar, base)));
      return disc;
    }

    /* <picture> with the WebP first. The img goes in BEFORE its src is set, so
       the browser fetches one file, never both. */
    function picture(img, src) {
      var box = el("picture");
      var source = el("source");
      source.type = "image/webp";
      source.srcset = webpOf(src);
      box.append(source, img);
      img.src = src;
      return box;
    }

    function serverNow() { return now() + offset; }

    function viewport() {
      if (typeof d.viewport === "function") return d.viewport();
      return { width: win && win.innerWidth || 1200, height: win && win.innerHeight || 800 };
    }

    function hidden() { return Boolean(doc && doc.visibilityState === "hidden"); }

    function setView(name) {
      view = name;
      root.setAttribute("data-view", name);
      if (doc && doc.body && typeof doc.body.setAttribute === "function") doc.body.setAttribute("data-view", name);
    }

    function setTitle(placeName) {
      if (doc) doc.title = placeName ? say("{place} — a Study Place on Makullveny", { place: say(placeName) }) : "Makullveny — a Study Place";
    }

    /* The place's art, full page: landscape on a wide screen, portrait on a
       tall one. DECODED BEFORE IT IS SHOWN, so it never paints in strips. */
    function setArt(placeKey) {
      artPlace = placeKey || artPlace;
      var size = viewport();
      artWidth = size.width;
      var src = artSrc(placeKey, size.height > size.width, base);
      if (!src || src === artShown) return;
      artShown = src;
      var img = el("img", "rm-art-img");
      img.alt = "";
      var box = picture(img, src);
      var show = function () {
        if (artShown !== src || dead) return;
        art.textContent = "";
        art.append(box);
      };
      if (typeof img.decode === "function") img.decode().then(show, show); else show();
    }

    function show(name, node) {
      if (name !== "door" && name !== "join") stopDoorTick();
      setView(name);
      stage.textContent = "";
      stage.append(node);
    }

    /* A plain friendly card: a sentence, one more line, at most two doors. */
    function showCard(name, title, lead, doors) {
      stopRoom();
      var card = el("section", "rm-card rm-card--solo");
      var head = el("h1", "", title);
      head.tabIndex = -1;
      card.append(head);
      if (name !== "loading" && name !== "joining") step = "";
      if (lead) card.append(el("p", "rm-lead", lead));
      if (doors && doors.length) {
        var row = el("div", "rm-row");
        doors.forEach(function (door) { row.append(door); });
        card.append(row);
      }
      show(name, card);
      if (name !== "loading" && typeof head.focus === "function") head.focus();
      return card;
    }

    /* The ONE way out to the app: App Store on an iPhone, the download on a
       computer. Starting a Lock In is the app's job (owner, 2026-11-30). */
    function appDoor(className) {
      var door = appDoorFor(userAgent, touchPoints);
      var a = link(className || "rm-btn", say(door.words), door.href);
      a.setAttribute("data-door", door.kind);
      if (door.kind === "iphone") { a.target = "_blank"; a.rel = "noopener"; }
      return a;
    }

    /* The ONE offer after a room (2026-12-18): "Start your own Lock In",
       the one door for this device, one small line, and (after a Lock In) a
       quiet "Maybe later" that folds it away for good on this page. No
       sign-up, no email: the app asks for those, never this page. */
    function offer(className, foldable) {
      var door = appDoorFor(userAgent, touchPoints);
      var box = el("div", "rm-offer");
      box.setAttribute("data-offer", door.kind);
      box.append(el("p", "rm-offer-head", say("Start your own Lock In")), appDoor(className),
        el("p", "rm-offer-sub", say(OFFER_SUB[door.kind] || OFFER_SUB.computer)));
      if (foldable) {
        box.append(button("rm-linkbtn rm-later", say("Maybe later"), function () {
          box.textContent = "";
          box.className = "rm-offer is-folded";
          var calm = el("p", "rm-offer-sub", say("Okay. Good work today."));
          calm.tabIndex = -1;
          box.append(calm);
          if (typeof calm.focus === "function") calm.focus();
        }));
      }
      return box;
    }

    function showGone() {
      clearSeat(storage);
      seat = null;
      var card = showCard("gone", say(WORDS.gone), say("Ask whoever sent it for a new link."), []);
      card.append(offer("rm-ghost", false));
    }

    function showRemoved() {
      clearSeat(storage);
      markRemoved(storage, token);
      seat = null;
      var card = showCard("removed", say(WORDS.removed), "", []);
      card.append(offer("rm-ghost", false));
    }

    function showOffline() {
      showCard("offline", say(WORDS.offline), say("Check your connection and try again."),
        [button("rm-btn", say("Try again"), boot)]);
    }

    function showLocked(peek) {
      setArt(peek.place.key);
      setTitle(peek.place.name);
      showCard("locked", say(WORDS.locked), say("The team can open it again. Try in a little while."),
        [button("rm-btn", say("Try again"), boot)]);
    }

    function showBusy() {
      showCard("busy", say(WORDS.too_fast), "", [button("rm-btn", say("Try again"), boot)]);
    }

    function showFull() {
      showCard("full", say(WORDS.full), say("Try again in a little while."), [button("rm-btn", say("Try again"), boot)]);
    }

    // ---- before joining: the door, then (a guest) a name ----

    function personRow(p) {
      var row = el("li", "rm-person");
      var words = el("span", "rm-person-words");
      words.append(el("span", "rm-name", p.name));
      if (p.guest) words.append(el("span", "rm-tag", say("Guest")));
      row.append(face(p.avatar), words);
      return row;
    }

    function countLine(count) {
      if (count <= 0) return say("Be the first one here.");
      return count === 1 ? say("1 person studying now") : say("{n} people studying now", { n: count });
    }

    /* The room as the door shows it: the place, whose room, the timer, and
       everyone already there. */
    function hereBlock(peek, compact) {
      var here = el("div", compact ? "rm-here rm-here--compact" : "rm-here");
      here.append(el("h1", "rm-place", say(peek.place.name)));
      if (peek.banner) paintBanner(here, peek.banner);
      if (peek.teamName) here.append(el("p", "rm-team", say("{team} is locking in here.", { team: peek.teamName })));
      var timer = el("p", "rm-door-timer");
      timer.setAttribute("role", "timer");
      here.append(timer);
      doorClock = { node: timer, peek: peek };
      drawDoorClock();
      // The name step keeps the room in view but small, so Join stays in reach of a thumb.
      if (compact) return here;
      here.append(el("p", "rm-count", countLine(peek.count)));
      if (peek.people.length) {
        var list = el("ul", "rm-people");
        list.setAttribute("aria-label", say("Already here"));
        peek.people.forEach(function (p) { list.append(personRow(p)); });
        if (peek.count > peek.people.length) {
          list.append(el("li", "rm-person rm-person--more", say("+{n} more here", { n: peek.count - peek.people.length })));
        }
        here.append(list);
      }
      return here;
    }

    /* The class's banner BEHIND the room's words: one absolutely placed
       layer (no height added) under a dark veil, so the words stay as
       readable as on the room's own art. Its still first; a GIF moves only
       while the page is shown and motion is welcome; a dead link is just
       gone. */
    var bannerImg = null;
    function paintBanner(host, banner) {
      var layer = el("span", "rm-banner");
      layer.setAttribute("aria-hidden", "true");
      var img = doc.createElement("img");
      img.className = "rm-banner-still";
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.decoding = "async";
      img.draggable = false;
      img.addEventListener("error", function () { layer.remove(); host.className = host.className.replace(/ rm-here--banner\b/, ""); });
      img.bannerLook = banner;
      img.bannerLayer = layer;
      bannerImg = img;
      layer.append(img, el("span", "rm-banner-veil"));
      host.className += " rm-here--banner";
      host.append(layer);
      bannerMotion();
    }
    function bannerMotion() {
      if (!bannerImg || !bannerImg.bannerLook) return;
      var b = bannerImg.bannerLook;
      var calm = false;
      try { calm = Boolean(win && win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { calm = false; }
      var shown = !doc || doc.visibilityState !== "hidden";
      var want = b.moves && shown && !calm ? b.link : b.still;
      bannerImg.bannerLayer.hidden = !want;
      if (want && bannerImg.src !== want) bannerImg.src = want;
    }

    function drawDoorClock() {
      if (!doorClock) return;
      var p = doorClock.peek;
      if (p.endless || !p.endsAt) { doorClock.node.textContent = say("No timer: stay as long as you like"); return; }
      doorClock.node.textContent = say("{time} left", { time: clockText(p.endsAt - serverNow(), true) });
    }

    /* The door's clock ticks ON the second too: each tick is set for the
       moment the shown second turns (no 1 s interval drifting behind it). */
    function startDoorTick() {
      if (doorTimer != null || dead || !doorClock) return;
      var p = doorClock.peek;
      if (p.endless || !p.endsAt) return;
      doorTimer = T.setTimeout(function () {
        doorTimer = null;
        if ((view !== "door" && view !== "join") || dead) return;
        if (hidden()) return;
        drawDoorClock();
        startDoorTick();
      }, msToNextSecond(p.endsAt - serverNow(), true));
    }

    function stopDoorTick() {
      if (doorTimer != null) { T.clearTimeout(doorTimer); doorTimer = null; }
      doorClock = null;
    }

    function showDoor(peek) {
      lastPeek = peek;
      step = "door";
      setArt(peek.place.key);
      setTitle(peek.place.name);
      var me = getMe();
      var myName = nameForMe(me);
      var box = el("section", "rm-join rm-door");
      var card = el("div", "rm-card rm-card--door");
      var row = el("div", "rm-doors");
      if (me) {
        var mine = button("rm-btn rm-btn--big rm-btn--me", null, function () { joinAsMe(peek); });
        mine.append(face(me.avatarId || 1), el("span", "", say("Join as {name}", { name: myName || me.displayName || me.username })));
        row.append(mine);
        appDoorRow(row);
        card.append(row, el("p", "rm-fine", say("Signed in on this website. The room sees your name and picture.")),
          button("rm-linkbtn rm-guest-door", say("Not you? Join as a guest"), function (event) { byKeys = !!event && event.detail === 0; openName(peek, null); }));
      } else {
        row.append(button("rm-btn rm-btn--big rm-guest-door", say("Join as a guest"), function (event) { byKeys = !!event && event.detail === 0; openName(peek, null); }),
          button("rm-ghost rm-account-door", say("I have a Makullveny account"), goSignIn));
        appDoorRow(row);
        card.append(row, el("p", "rm-fine", say("No account and no email needed.")));
      }
      box.append(hereBlock(peek), card);
      show("door", box);
      startDoorTick();
      followKeys(box, ".rm-guest-door");
    }

    /* "Open in the Makullveny app", beside the doors, on an iPhone or iPad
       only. It never says the app is installed; it only offers. */
    function appDoorRow(row) {
      var href = appRoomLink(token);
      if (demo || !href || !canOpenApp(userAgent, touchPoints)) return;
      var line = el("p", "rm-app-line", "");
      line.hidden = true;
      line.setAttribute("aria-live", "polite");
      var door = button("rm-ghost rm-app-door", say("Open in the Makullveny app"), function () { tryApp(href, line); });
      row.append(door, line);
    }

    /* HIS press, never by itself: hand the room to the app. The app coming
       forward hides this page; if it is still in view after APP_TRY_MS, the
       app did not open (not installed, or he said no), and one line says the
       doors above work right here. No redirect, no loop, nothing in history. */
    function tryApp(href, line) {
      stopAppTry();
      line.hidden = true;
      line.textContent = "";
      appTry = { left: false, timer: T.setTimeout(function () {
        var tried = appTry;
        appTry = null;
        if (dead || !tried || tried.left || hidden() || view !== "door") return;
        line.textContent = say("Don’t have the app? Join right here.");
        line.hidden = false;
      }, APP_TRY_MS) };
      navigate(href);
    }

    function stopAppTry() {
      if (appTry) { T.clearTimeout(appTry.timer); appTry = null; }
    }

    /* "I have a Makullveny account": this site's own sign-in, and straight
       back here, joined. The token rides in sessionStorage (this tab only),
       never in an address. */
    function goSignIn() {
      if (!storage) { navigate("../account/#signin"); return; }
      writeJson(storage, RETURN_KEY, { token: token, at: now() });
      navigate("../account/#signin");
    }

    function navigate(href) {
      if (typeof d.navigate === "function") { d.navigate(href); return; }
      try { if (loc && typeof loc.assign === "function") loc.assign(href); } catch (error) { /* stay */ }
    }

    /* Signed in on this website: join with the name and face their friends
       see. The server seat is the guest seat (the browser holds no account
       session); counting the minutes for the account is PART 2 (the
       decision entry, G). A name the rule refuses: they pick one. */
    function joinAsMe(peek) {
      var me = getMe();
      var name = nameForMe(me);
      if (!me) { showDoor(peek); return; }
      if (!name) { openName(peek, { avatar: me.avatarId || 1, hint: say("Pick the name this room sees.") }); return; }
      showCard("joining", say("Joining…"), "", []);
      sendJoin(name, me.avatarId || 1).then(function (answer) {
        if (dead || answer.ok) return;
        if (answer.code === "bad_name") { openName(peek, { name: name, avatar: me.avatarId || 1, hint: say(WORDS.bad_name) }); return; }
        answerAtDoor(answer, peek);
      });
    }

    /* One join, from either door. Resolves the answer; on success the room
       is already drawn. */
    function sendJoin(name, avatar) {
      return call("join", { token: token, name: name, avatar: avatar }).then(function (answer) {
        if (dead) return answer;
        if (answer.ok) {
          var kept = seatFrom(answer, token);
          if (!kept || !shapeState(answer.state)) { showGone(); return { ok: false, code: "gone", drawn: true }; }
          seat = kept;
          writeSeat(storage, kept);
          enterRoom(answer.state);
        }
        return answer;
      });
    }

    function answerAtDoor(answer, peek) {
      if (answer.drawn) return;
      if (answer.code === "gone") showGone();
      else if (answer.code === "locked") showLocked(peek);
      else if (answer.code === "full") showFull();
      else if (answer.code === "too_fast") showBusy();
      else if (answer.code === "offline") showOffline();
      else showDoor(peek);
    }

    /* The guest's one step: a name (a calm one already offered) and a face.
       A history entry of its own, so Back returns to the door. */
    function openName(peek, preset) {
      if (win && win.history && typeof win.history.pushState === "function" && step === "door") {
        try { win.history.pushState({ makRoom: "name" }, ""); } catch (error) { /* no history here */ }
      }
      showName(peek, preset);
    }

    function showName(peek, preset) {
      var p = preset || {};
      step = "name";
      setArt(peek.place.key);
      setTitle(peek.place.name);
      var picked = SP.guestAvatar(p.avatar || SP.GUEST_AVATARS[Math.floor(rand() * SP.GUEST_AVATARS.length)]);
      var busy = false;
      var touched = Boolean(p.name);

      var box = el("section", "rm-join");
      var card = el("div", "rm-card");
      var back = button("rm-linkbtn rm-back", "← " + say("Back"), function (event) { byKeys = !!event && event.detail === 0; goBackToDoor(); });
      var ask = el("label", "rm-ask", say("What name do you want to go by?"));
      ask.setAttribute("for", "rmName");
      var input = el("input", "rm-input");
      input.id = "rmName";
      input.type = "text";
      input.maxLength = SP.GUEST_NAME_MAX;
      input.value = p.name != null ? String(p.name) : SUGGESTED_NAMES[Math.floor(rand() * SUGGESTED_NAMES.length)];
      input.setAttribute("autocomplete", "off");
      input.setAttribute("autocapitalize", "words");
      input.setAttribute("spellcheck", "false");
      input.setAttribute("enterkeyhint", "go");
      input.setAttribute("aria-describedby", "rmNameHint");
      var hint = el("p", "rm-hint", NAME_HINT);
      hint.id = "rmNameHint";
      hint.setAttribute("aria-live", "polite");

      function setHint(words, kind) {
        hint.textContent = words;
        hint.setAttribute("data-kind", kind || "");
        input.setAttribute("aria-invalid", kind === "error" ? "true" : "false");
      }

      // The SAME rule the app uses, as they type; its own message under the field.
      function check() {
        var value = String(input.value || "");
        if (!value.trim() && !touched) { setHint(say(NAME_HINT), ""); return null; }
        var result = SP.guestName(value);
        if (result.ok) setHint(say("Good name."), "ok"); else setHint(say(result.message), "error");
        return result;
      }

      var facesLabel = el("p", "rm-ask rm-ask--small", say("Pick a face"));
      facesLabel.id = "rmFacesLabel";
      var faces = el("div", "rm-faces");
      faces.setAttribute("role", "radiogroup");
      faces.setAttribute("aria-labelledby", "rmFacesLabel");
      var faceButtons = [];

      function pick(id, focusIt) {
        picked = id;
        faceButtons.forEach(function (entry) {
          var on = entry.id === id;
          entry.node.setAttribute("aria-checked", on ? "true" : "false");
          entry.node.tabIndex = on ? 0 : -1;
          if (on && focusIt && typeof entry.node.focus === "function") entry.node.focus();
        });
      }

      SP.GUEST_AVATARS.forEach(function (id, index) {
        var b = button("rm-pick", null, function () { pick(id, false); });
        b.setAttribute("role", "radio");
        b.setAttribute("aria-label", say(AVATAR_NAMES[id]));
        b.setAttribute("data-avatar", String(id));
        b.append(face(id));
        b.addEventListener("keydown", function (event) {
          var dir = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
            : (event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0);
          if (!dir) return;
          if (typeof event.preventDefault === "function") event.preventDefault();
          var all = SP.GUEST_AVATARS;
          pick(all[(index + dir + all.length) % all.length], true);
        });
        faceButtons.push({ id: id, node: b });
        faces.append(b);
      });
      pick(picked, false);

      var status = el("p", "rm-status");
      status.setAttribute("role", "status");
      var go = button("rm-btn rm-btn--big", say(JOIN_WORDS), join);

      function join() {
        if (busy) return;
        touched = true;
        var result = check();
        if (!result || !result.ok) {
          if (typeof input.focus === "function") input.focus();
          return;
        }
        busy = true;
        go.disabled = true;
        go.textContent = say("Joining…");
        status.textContent = "";
        sendJoin(result.name, picked).then(function (answer) {
          if (view !== "join" || dead || answer.ok) return;
          if (answer.code === "gone" || answer.code === "locked" || answer.code === "full") { answerAtDoor(answer, peek); return; }
          busy = false;
          go.disabled = false;
          go.textContent = say(JOIN_WORDS);
          if (answer.code === "bad_name") {
            setHint(say(WORDS.bad_name), "error");
            if (typeof input.focus === "function") input.focus();
          } else if (answer.code === "offline") {
            status.textContent = say(WORDS.offline) + " " + say("Check your connection and try again.");
          } else {
            status.textContent = say(WORDS[answer.code] || WORDS.wrong);
          }
        });
      }

      input.addEventListener("input", function () { touched = true; check(); });
      input.addEventListener("keydown", function (event) {
        if (event.key !== "Enter") return;
        if (typeof event.preventDefault === "function") event.preventDefault();
        join();
      });

      card.append(back, ask, input, hint, facesLabel, faces, status, go,
        el("p", "rm-fine", say("No account and no email needed.") + " " + say("The room sees only this name and picture.")));
      box.append(hereBlock(peek, true), card);
      show("join", box);
      startDoorTick();
      if (p.hint) setHint(p.hint, p.name ? "error" : ""); else check();
      followKeys(box, "#rmName");
    }

    function goBackToDoor() {
      if (win && win.history && typeof win.history.back === "function" && win.history.state && win.history.state.makRoom === "name") {
        try { win.history.back(); return; } catch (error) { /* draw it ourselves */ }
      }
      if (lastPeek) showDoor(lastPeek);
    }

    // ---- the room ----

    function stopRoom() {
      if (pollTimer != null) { T.clearTimeout(pollTimer); pollTimer = null; }
      if (tickTimer != null) { T.clearTimeout(tickTimer); tickTimer = null; }
      if (toastTimer != null) { T.clearTimeout(toastTimer); toastTimer = null; }
      room = null;
      tiles = {};
      lastOrder = "";
      sheetFor = "";
    }

    /* The next read: in 10 s while the tab is looked at, in a minute while
       it is hidden (so the host keeps my tile; see HIDDEN_POLL_MS). */
    function schedule() {
      if (pollTimer != null) { T.clearTimeout(pollTimer); pollTimer = null; }
      if (view !== "room" || dead) return;
      pollTimer = T.setTimeout(function () { pollTimer = null; poll(); }, hidden() ? HIDDEN_POLL_MS : POLL_MS);
    }

    /* ONE clock tick waiting, set for the moment the shown second turns on
       the server's clock. Nothing ticks while the tab is hidden. */
    function startTick() {
      if (tickTimer != null || view !== "room" || hidden() || dead || !state) return;
      var ms = state.endless ? serverNow() - stamp(state.me.joinedAt) : state.endsAt - serverNow();
      tickTimer = T.setTimeout(function () {
        tickTimer = null;
        tick();
        startTick();
      }, msToNextSecond(ms, !state.endless));
    }

    function restartTick() {
      if (tickTimer != null) { T.clearTimeout(tickTimer); tickTimer = null; }
      startTick();
    }

    function seatBody(extra) {
      var body = { seat: seat.seat, secret: seat.secret };
      Object.keys(extra || {}).forEach(function (key) { body[key] = extra[key]; });
      return body;
    }

    function poll() {
      if (view !== "room" || polling || !seat || dead) return Promise.resolve();
      polling = true;
      return call("state", seatBody()).then(function (answer) {
        polling = false;
        if (view !== "room" || dead) return;
        takeState(answer);
        schedule();
      });
    }

    // One place decides what an answer about my seat means.
    function takeState(answer) {
      if (answer.ok) { applyState(answer); return; }
      if (answer.code === "removed") { showRemoved(); return; }
      if (answer.code === "ended") { showEnd(); return; }
      if (answer.code === "offline" || answer.code === "too_fast") { toast(say("Reconnecting…"), true); return; }
      showGone();
    }

    function toast(words, keep) {
      if (toastTimer != null) { T.clearTimeout(toastTimer); toastTimer = null; }
      if (!room) return;
      room.toast.textContent = words || "";
      if (words && !keep) toastTimer = T.setTimeout(function () { toastTimer = null; toast(""); }, TOAST_MS);
    }

    function tileBox() {
      var size = viewport();
      var compact = size.width < 760;
      var rect = room && typeof room.grid.getBoundingClientRect === "function" ? room.grid.getBoundingClientRect() : null;
      if (rect && rect.width > 16 && rect.height > 16) {
        // The grid's own 4px padding each side, 12px under the last row.
        return { compact: compact, width: Math.floor(rect.width) - 8, height: Math.floor(rect.height) - 16 };
      }
      return compact
        ? { compact: true, width: Math.max(160, size.width - 32) }
        : { compact: false, width: Math.max(200, Math.min(size.width, 1240) - 96 - 372), height: Math.max(200, size.height - 190) };
    }

    function makeTile(p) {
      var node = p.me ? el("div", "rm-tile is-me") : button("rm-tile", null, function () { openSheet(p.id); });
      node.setAttribute("data-id", p.id);
      var name = el("span", "rm-name");
      var meta = el("span", "rm-meta");
      var tag = el("span", "rm-tag", say("Guest"));
      var time = el("span", "rm-time");
      meta.append(tag, time);
      node.append(face(p.avatar), name, meta);
      return { node: node, name: name, tag: tag, time: time, avatar: p.avatar, shownName: "", shownTime: null };
    }

    function updateTile(tile, p) {
      var words = p.me ? say("{name} (you)", { name: p.name }) : p.name;
      if (tile.shownName !== words) { tile.name.textContent = words; tile.shownName = words; }
      tile.tag.hidden = !p.guest;
      var time = SP.sessionTimeText(p.joinedAt, serverNow());
      if (time === "just joined") time = say(time);
      if (tile.shownTime !== time) { tile.time.textContent = time; tile.shownTime = time; }
    }

    /* The tiles, by key: a refresh updates the ones that stay, adds the new
       and takes out the ones who left. It never rebuilds the grid, so a
       bubble in flight and an open sheet survive a read. */
    function drawPeople() {
      if (!room || !state) return;
      var people = state.people;
      var layout = SP.tileLayout(people.length, tileBox());
      room.grid.style.setProperty("--tile", layout.tile + "px");
      room.grid.style.setProperty("--gap", layout.gap + "px");
      room.grid.style.setProperty("--cols", String(layout.columns));
      room.grid.setAttribute("data-size", layout.size);
      var shown = people.slice(0, layout.shown);
      var wanted = {};
      shown.forEach(function (p) { wanted[p.id] = true; });
      Object.keys(tiles).forEach(function (id) {
        if (wanted[id]) return;
        tiles[id].node.remove();
        delete tiles[id];
      });
      shown.forEach(function (p) {
        if (!tiles[p.id]) tiles[p.id] = makeTile(p);
        updateTile(tiles[p.id], p);
      });
      var order = shown.map(function (p) { return p.id; }).join("|") + "#" + layout.more;
      if (order !== lastOrder) {
        lastOrder = order;
        shown.forEach(function (p) { room.grid.append(tiles[p.id].node); });
        room.more.hidden = layout.more <= 0;
        room.more.textContent = layout.more > 0 ? say("+{n} more here", { n: layout.more }) : "";
        room.grid.append(room.more);
      }
      room.count.textContent = countLine(people.length);
      if (sheetFor && !wanted[sheetFor]) closeSheet();
    }

    function drawClock() {
      if (!room || !state) return;
      var t = timerView(state, serverNow());
      if (room.clock.textContent !== t.clock) room.clock.textContent = t.clock;
      if (room.label.textContent !== say(t.label)) room.label.textContent = say(t.label);
      // At zero, ask once: the team may have gone on, or it is over.
      if (t.over && !askedAtZero) { askedAtZero = true; poll(); }
    }

    function tick() {
      if (view !== "room" || !state) return;
      ticks += 1;
      drawClock();
      if (ticks % 15 === 0) state.people.forEach(function (p) { if (tiles[p.id]) updateTile(tiles[p.id], p); });
    }

    // A reaction floats up ONCE on its tile. No loop; CSS stills it for reduced motion.
    function bubble(reaction) {
      var tile = tiles[reaction.tile];
      if (!tile) return;
      var b = el("span", "rm-bubble", reaction.emoji);
      b.setAttribute("aria-hidden", "true");
      tile.node.append(b);
      T.setTimeout(function () { b.remove(); }, BUBBLE_MS);
    }

    function applyState(raw) {
      var shaped = shapeState(raw);
      if (!shaped) { showGone(); return; }
      state = shaped;
      keepMine(state);
      if (!state.endless && state.endsAt - serverNow() > 0) askedAtZero = false;
      setArt(state.place.key);
      setTitle(state.place.name);
      if (room) {
        room.place.textContent = say(state.place.name);
        room.team.textContent = state.teamName ? say("with {team}", { team: state.teamName }) : "";
        if (room.toast.textContent === say("Reconnecting…")) toast("");
      }
      drawPeople();
      drawClock();
      // The clock may have moved (a better sample): the next tick follows it.
      if (room && tickTimer != null) restartTick();
      // What was already in the air when I walked in is not replayed.
      var fresh = SP.freshReactions(state.reactions, seen);
      if (!firstState) fresh.forEach(bubble);
      firstState = false;
    }

    function enterRoom(rawState) {
      stopRoom();
      firstState = true;
      seen = new Set();
      askedAtZero = false;
      ticks = 0;

      var box = el("section", "rm-room");
      var bar = el("header", "rm-bar");
      var where = el("div", "rm-where");
      var place = el("h1", "rm-place rm-place--bar");
      var team = el("p", "rm-team");
      where.append(place, team);
      bar.append(where, button("rm-leave", say("Leave"), leave));

      var floor = el("div", "rm-floor");
      var seats = el("div", "rm-seats");
      var count = el("p", "rm-count");
      var grid = el("div", "rm-grid");
      grid.setAttribute("aria-label", say("People in this room"));
      var more = el("div", "rm-tile rm-tile--more");
      more.hidden = true;
      seats.append(count, grid);

      var timer = el("aside", "rm-timer");
      timer.setAttribute("aria-label", say("Timer"));
      var label = el("p", "rm-timer-label");
      var clock = el("p", "rm-clock");
      clock.setAttribute("role", "timer");
      timer.append(label, clock, el("p", "rm-fine", say("Tap someone to cheer them on.")));
      floor.append(seats, timer);

      var note = el("p", "rm-toast");
      note.setAttribute("role", "status");
      var sheet = el("div", "rm-sheet");
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-label", say("Send a reaction"));
      sheet.hidden = true;
      box.append(bar, floor, note, sheet);

      show("room", box);
      room = { box: box, place: place, team: team, seats: seats, count: count, grid: grid, more: more,
        label: label, clock: clock, toast: note, sheet: sheet };
      applyState(rawState);
      if (view !== "room") return;
      startTick();
      schedule();
    }

    // ---- a tile's three reactions and Report: presets only, no typing ----

    /* `back`: a person closed it, so the keyboard goes back to their tile. */
    function closeSheet(back) {
      var from = back && sheetFor ? tiles[sheetFor] : null;
      sheetFor = "";
      if (room) { room.sheet.hidden = true; room.sheet.textContent = ""; }
      if (from && typeof from.node.focus === "function") from.node.focus();
    }

    function personById(id) {
      var found = null;
      (state ? state.people : []).forEach(function (p) { if (p.id === id) found = p; });
      return found;
    }

    function openSheet(id) {
      var p = personById(id);
      if (!room || !p || p.me) return;
      sheetFor = id;
      var sheet = room.sheet;
      sheet.textContent = "";
      var head = el("h2", "rm-sheet-name", p.name);
      head.tabIndex = -1;
      var row = el("div", "rm-reacts");
      SP.REACTIONS.forEach(function (r) {
        var b = button("rm-react", null, function () { react(r.key, id); closeSheet(true); });
        b.setAttribute("aria-label", say("{label} for {name}", { label: say(r.label), name: p.name }));
        b.setAttribute("data-kind", r.key);
        b.append(el("span", "rm-react-emoji", r.emoji), el("span", "rm-react-word", say(r.label)));
        row.append(b);
      });
      var foot = el("div", "rm-sheet-foot");
      foot.append(button("rm-linkbtn", say("Report"), function () { openReport(id); }), button("rm-ghost rm-ghost--small", say("Close"), closeSheet));
      sheet.append(head, row, foot);
      sheet.hidden = false;
      if (typeof head.focus === "function") head.focus();
    }

    function openReport(id) {
      var p = personById(id);
      if (!room || !p) return;
      var sheet = room.sheet;
      sheet.textContent = "";
      var head = el("h2", "rm-sheet-name", say("Report {name}", { name: p.name }));
      head.tabIndex = -1;
      var list = el("div", "rm-reasons");
      REPORT_REASONS.forEach(function (reason) {
        var b = button("rm-reason", say(reason.label), function () { report(id, reason.key); closeSheet(true); });
        b.setAttribute("data-reason", reason.key);
        list.append(b);
      });
      var foot = el("div", "rm-sheet-foot");
      foot.append(button("rm-ghost rm-ghost--small", say("Cancel"), closeSheet));
      sheet.append(head, el("p", "rm-fine", say("What is wrong? The team owner will see it.")), list, foot);
      if (typeof head.focus === "function") head.focus();
    }

    function afterSeatVerb(answer, sentWords) {
      if (answer.ok) { toast(sentWords); return true; }
      if (answer.code === "removed") showRemoved();
      else if (answer.code === "ended") showEnd();
      else if (answer.code === "gone") showGone();
      else if (answer.code === "too_fast") toast(say("One at a time. Try again in a moment."));
      else if (answer.code === "offline") toast(say(WORDS.offline));
      else toast(say(WORDS.wrong));
      return false;
    }

    function react(kind, to) {
      if (busyReact || !seat || view !== "room") return;
      busyReact = true;
      call("react", seatBody({ kind: kind, to: to || null })).then(function (answer) {
        busyReact = false;
        if (view !== "room" || dead) return;
        if (afterSeatVerb(answer, say("Sent."))) poll();
      });
    }

    function report(target, reason) {
      if (!seat || view !== "room") return;
      call("report", seatBody({ target: target, reason: reason })).then(function (answer) {
        if (view !== "room" || dead) return;
        afterSeatVerb(answer, say("Reported. Thank you."));
      });
    }

    /* Leaving early (2026-12-18) still counts what they did: "You locked in
       12 minutes with Night Owls.", "Join again" first (the room is still
       open), and the same one offer under it. */
    function leave() {
      if (!seat || view !== "room") return;
      var body = seatBody();
      var mine = state ? { joinedAt: stamp(state.me.joinedAt), endsAt: 0, team: state.teamName } : readMine();
      if (mine && !mine.joinedAt) mine = readMine();
      clearSeat(storage);
      try { if (storage) storage.removeItem(MINE_KEY); } catch (error) { /* private window */ }
      seat = null;
      call("leave", body);
      var title = mine ? endLine(mine) : say("You left the room.");
      if (title === say("Nice work.")) title = say("You left the room.");
      var card = showCard("left", title, say("You left a little early. Come back any time while it is open."),
        [button("rm-btn", say("Join again"), boot)]);
      card.append(offer("rm-ghost", true));
    }

    // ---- when it ends: calm, one tap ----

    /* What the end card says after a refresh too: when I sat down, whose
       room. This tab only, and forgotten with the seat. */
    function keepMine(shaped) {
      var at = stamp(shaped.me.joinedAt);
      if (!at || !storage) return;
      writeJson(storage, MINE_KEY, { token: token, joinedAt: at, endsAt: shaped.endless ? 0 : shaped.endsAt, team: shaped.teamName });
    }

    function readMine() {
      var kept = readJson(storage, MINE_KEY);
      if (!kept || kept.token !== token || !(Number(kept.joinedAt) > 0)) return null;
      return { joinedAt: Number(kept.joinedAt), endsAt: Number(kept.endsAt) || 0, team: text(kept.team, 40) };
    }

    /* "You locked in 25 minutes with Night Owls." Minutes from my seat to
       the room's end (or now), on the server's clock. */
    function endLine(mine) {
      if (!mine) return say("Nice work.");
      var stop = mine.endsAt ? Math.min(mine.endsAt, serverNow()) : serverNow();
      var minutes = Math.max(0, Math.floor((stop - mine.joinedAt) / 60000));
      if (mine.team) {
        if (minutes >= 2) return say("You locked in {minutes} minutes with {team}.", { minutes: minutes, team: mine.team });
        if (minutes === 1) return say("You locked in 1 minute with {team}.", { team: mine.team });
        return say("You locked in with {team}.", { team: mine.team });
      }
      if (minutes >= 2) return say("You locked in {minutes} minutes.", { minutes: minutes });
      if (minutes === 1) return say("You locked in 1 minute.");
      return say("Nice work.");
    }

    // ---- when it ends: the invitation, one button ----

    /* The owner (2026-11-30): when the timer ends the guest sees "You locked
       in 25 minutes with <host>" and ONE button: the App Store on a phone,
       the download on a computer. No sign-up wall anywhere before it. The
       high-five stays, as a quiet text tap under it. */
    function showEnd() {
      var held = seat;
      var mine = state ? { joinedAt: stamp(state.me.joinedAt), endsAt: state.endless ? 0 : state.endsAt, team: state.teamName } : readMine();
      if (mine && !mine.joinedAt) mine = readMine();
      clearSeat(storage);
      try { if (storage) storage.removeItem(MINE_KEY); } catch (error) { /* private window */ }
      stopRoom();
      var five = SP.HIGH_FIVE;
      var sent = false;
      var tap = button("rm-linkbtn rm-five", five.emoji + " " + say("High-five everyone"), function () {
        if (sent || !held) return;
        sent = true;
        tap.disabled = true;
        tap.textContent = five.emoji + " " + say("High-five sent");
        call("react", { seat: held.seat, secret: held.secret, kind: five.key, to: null });
      });
      if (!held) tap.hidden = true;
      seat = null;
      /* Warm first (2026-12-18): "... with Night Owls. 🎉", then the high-five,
         then the ONE offer. A host who ended it before the timer is named. */
      var early = mine && mine.endsAt && serverNow() < mine.endsAt - 60000;
      var lead = !early ? say("That session is over.")
        : mine.team ? say("{team} ended it a little early.", { team: mine.team }) : say("It was ended a little early.");
      var card = showCard("ended", endLine(mine) + " \uD83C\uDF89", lead, []);
      card.append(tap, offer("rm-btn rm-btn--big", true));
    }

    // ---- the door ----

    function peek() {
      return call("peek", { token: token }).then(function (answer) {
        if (dead) return;
        if (answer.code === "offline") { showOffline(); return; }
        if (answer.code === "too_fast") { showBusy(); return; }
        var shaped = answer.ok ? shapePeek(answer) : null;
        if (!shaped) { showGone(); return; }
        if (shaped.locked) { showLocked(shaped); return; }
        // Back from "I have a Makullveny account", signed in: straight in.
        var back = readReturn(storage, now());
        if (back) { try { storage.removeItem(RETURN_KEY); } catch (error) { /* private window */ } }
        if (back && back.token === token && getMe()) { joinAsMe(shaped); return; }
        showDoor(shaped);
      });
    }

    function boot() {
      stopRoom();
      token = demo ? DEMO_TOKEN : tokenFromHash(loc.hash);
      if (!token) { showGone(); return Promise.resolve(); }
      // A removed guest never gets the form back for this link.
      if (wasRemoved(storage, token)) { showRemoved(); return Promise.resolve(); }
      var demoSeated = demo && /(?:^\?|&)view=(?:room|end)(?:&|$)/.test(String(loc.search || ""));
      var kept = demoSeated ? { seat: DEMO_SEAT, secret: DEMO_SECRET, token: token } : readSeat(storage, token);
      showCard("loading", say("Opening the room…"), "", []);
      if (!kept) return peek();
      seat = kept;
      return call("state", seatBody()).then(function (answer) {
        if (dead) return null;
        if (answer.ok && shapeState(answer)) { enterRoom(answer); return null; }
        if (answer.code === "removed") { showRemoved(); return null; }
        if (answer.code === "ended") { showEnd(); return null; }
        if (answer.code === "offline" || answer.code === "too_fast") { showOffline(); return null; }
        // The seat is gone (I left, or it never was): back to the front door.
        clearSeat(storage);
        seat = null;
        return peek();
      });
    }

    // ---- the tab: read only while it is looked at ----

    function onVisibility() {
      if (appTry && hidden()) appTry.left = true;
      if ((view === "door" || view === "join") && !hidden()) { drawDoorClock(); startDoorTick(); return; }
      if (view !== "room") return;
      if (hidden()) {
        if (tickTimer != null) { T.clearTimeout(tickTimer); tickTimer = null; }
        schedule();
        return;
      }
      startTick();
      drawClock();
      poll();
    }

    // The page going away (the app took over) counts as the app opening.
    function onPageHide() { if (appTry) appTry.left = true; }

    function onResize() {
      /* A phone's keyboard shrinks the height only; that must not swap the
         painting under the name field (and fetch a second one). */
      if (artPlace && viewport().width !== artWidth) setArt(artPlace);
      if (view === "room") drawPeople();
    }

    function onKey(event) {
      if (event && event.key === "Escape" && sheetFor) closeSheet(true);
    }
    if (doc && typeof doc.addEventListener === "function") doc.addEventListener("visibilitychange", function () { bannerMotion(); });

    if (doc && typeof doc.addEventListener === "function") {
      doc.addEventListener("visibilitychange", onVisibility);
      doc.addEventListener("keydown", onKey);
    }
    /* Back from the name step returns to the door (its own history entry);
       nothing else here touches history. */
    function onPop() {
      if (step === "name" && lastPeek && !seat) showDoor(lastPeek);
    }

    /* Signed in or out in another tab (a shared computer): the door is
       redrawn, so it never offers "Join as <someone else>". */
    function onMe(event) {
      if (event && event.type === "storage" && event.key && event.key !== "makullveny.me.v1") return;
      if (view === "door" && lastPeek) showDoor(lastPeek);
    }

    // The connection came back: read now rather than at the next turn.
    function onOnline() {
      if (view === "room") poll();
      else if (view === "offline") boot();
    }

    if (win && typeof win.addEventListener === "function") {
      win.addEventListener("online", onOnline);
      win.addEventListener("resize", onResize);
      win.addEventListener("pagehide", onPageHide);
      win.addEventListener("popstate", onPop);
      win.addEventListener("storage", onMe);
      win.addEventListener("makullveny-signout", onMe);
    }

    var ready = boot();

    return {
      ready: ready,
      view: function () { return view; },
      poll: poll,
      tick: tick,
      destroy: function () {
        dead = true;
        stopAppTry();
        stopRoom();
        if (doc && typeof doc.removeEventListener === "function") {
          doc.removeEventListener("visibilitychange", onVisibility);
          doc.removeEventListener("keydown", onKey);
        }
        stopDoorTick();
        if (win && typeof win.removeEventListener === "function") {
          win.removeEventListener("online", onOnline);
          win.removeEventListener("resize", onResize);
          win.removeEventListener("pagehide", onPageHide);
          win.removeEventListener("popstate", onPop);
          win.removeEventListener("storage", onMe);
          win.removeEventListener("makullveny-signout", onMe);
        }
      }
    };
  }

  /* start(): mount, and if anything throws while opening, one calm line in
     place of a blank page or a stuck "Opening the room…" (2026-11-30). */
  function start(root, deps) {
    var d = deps || {};
    try {
      return (d.mountWith || mount)(root, d);
    } catch (error) {
      var doc = d.document || (hasWindow ? window.document : null);
      var nav = hasWindow && window.navigator ? window.navigator : {};
      var lang = langOf(d.language !== undefined ? d.language : nav.language);
      if (doc && root) {
        var card = doc.createElement("section");
        card.className = "rm-card rm-card--solo";
        var line = doc.createElement("p");
        line.className = "rm-lead";
        line.textContent = wordsFor(lang, "This room could not open. Refresh the page to try again.");
        card.append(line);
        root.textContent = "";
        root.append(card);
      }
      return null;
    }
  }

  if (hasWindow && typeof document !== "undefined" && document.getElementById && document.getElementById("room")) {
    if (SP) start(document.getElementById("room"), {});
    else start(document.getElementById("room"), { mountWith: function () { throw new Error("rules missing"); } });
    // A new link pasted over this one is a new room.
    window.addEventListener("hashchange", function () { window.location.reload(); });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      ALLOWED_API_ORIGINS: ALLOWED_API_ORIGINS,
      VERBS: VERBS,
      POLL_MS: POLL_MS,
      HIDDEN_POLL_MS: HIDDEN_POLL_MS,
      MAX_RTT_MS: MAX_RTT_MS,
      TICK_SLACK_MS: TICK_SLACK_MS,
      offsetFrom: offsetFrom,
      addSample: addSample,
      bestOffset: bestOffset,
      msToNextSecond: msToNextSecond,
      SEAT_KEY: SEAT_KEY,
      REMOVED_KEY: REMOVED_KEY,
      AVATAR_FILES: AVATAR_FILES,
      AVATAR_GROUNDS: AVATAR_GROUNDS,
      WORDS: WORDS,
      REPORT_REASONS: REPORT_REASONS,
      RETURN_KEY: RETURN_KEY,
      MINE_KEY: MINE_KEY,
      APP_STORE_URL: APP_STORE_URL,
      SUGGESTED_NAMES: SUGGESTED_NAMES,
      ES: ES,
      langOf: langOf,
      wordsFor: wordsFor,
      appDoorFor: appDoorFor,
      canOpenApp: canOpenApp,
      appRoomLink: appRoomLink,
      APP_TRY_MS: APP_TRY_MS,
      nameForMe: nameForMe,
      readReturn: readReturn,
      apiOriginAllowed: apiOriginAllowed,
      apiAddress: apiAddress,
      tokenFromHash: tokenFromHash,
      isDemo: isDemo,
      faceId: faceId,
      avatarSrc: avatarSrc,
      artSrc: artSrc,
      shapePeek: shapePeek,
      bannerFrom: bannerFrom,
      shapeState: shapeState,
      clockText: clockText,
      timerView: timerView,
      countWords: countWords,
      answerFor: answerFor,
      createApi: createApi,
      readSeat: readSeat,
      wasRemoved: wasRemoved,
      demoApi: demoApi,
      mount: mount,
      start: start
    };
  }
})();
