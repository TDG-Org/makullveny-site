/*
  A SHARED STUDY GUIDE (guide/, 2026-12-16).

  A student makes a Study Guide in Makullveny and shares it:
  https://www.makullveny.com/guide/#<token>. The token lives in the
  fragment, so it never reaches a server log; /guide/<token> is moved here by
  404.html. Anyone can study it here with no account: Learn, Cards, Quiz,
  Mix-ups, Memorize. What they do stays in THIS browser (localStorage, under
  a hash of the token, never the token itself).

  TOP LEFT, the person who made it ("Made by ..."), linked to their public
  profile only when they have one. TOP RIGHT, the reader when signed in on
  this website (account/me.js), else a quiet "Sign in".

  SAVE TO MY GUIDES. This website keeps no session (account/me.js), so Save
  asks for the password once and sends ONE request to mak-guide's "save"
  action (the app repo's supabase/functions/mak-guide): it checks the
  password, saves AS the student, ends the session and answers the student's
  public card, which this page keeps exactly like a website sign-in. Signed
  out, the same sheet asks who you are too: the reader signs in and the save
  is done in the same step, without leaving the guide.

  A SHARED GUIDE IS A STRANGER'S TEXT. Nothing from it is ever parsed as
  HTML: every node is made with createElement and filled with textContent,
  nothing becomes a link, the response is refused past a strict size, and
  every field is re-shaped (shapeGuide) before anything is drawn.

  ?demo=1 shows the Story of Ruth sample (guide/demo.js) with no server.
*/
(function () {
  "use strict";

  // ── the contract ─────────────────────────────────────────────────────
  var API_ORIGIN = "https://ddbksawvchsauiuiwvrl.supabase.co";
  var GUIDE_URL = API_ORIGIN + "/functions/v1/mak-guide";
  var SIGNIN_URL = API_ORIGIN + "/functions/v1/mak-web-signup";
  var TOKEN = /^[A-Za-z0-9_-]{43}$/;
  var DEEP_LINK_BASE = "makullveny://guide/";
  var MAX_RESPONSE_CHARS = 700 * 1024;
  var USERNAME = /^[A-Za-z0-9_]{3,20}$/;
  var UNIT_SLOTS = 8;

  function tokenFromHash(hash) {
    var raw = String(hash || "").replace(/^#/, "").replace(/^\/+/, "").trim();
    return TOKEN.test(raw) ? raw : "";
  }
  var APP_STORE_URL = "https://apps.apple.com/app/id6822058954";
  var DOWNLOAD_URL = "../#download";
  /* No app yet: the App Store on an iPhone or iPad, the download on a computer, and
     the site's own note on an Android phone or tablet (as room/room.js). */
  function getApp(userAgent, touchPoints) {
    var ua = String(userAgent || "").toLowerCase();
    if (/iphone|ipod|ipad/.test(ua) || (/macintosh/.test(ua) && Number(touchPoints) > 1)) return { href: APP_STORE_URL, words: "Get it on the App Store" };
    if (/android/.test(ua)) return { href: DOWNLOAD_URL, words: "Get it for your computer" };
    return { href: DOWNLOAD_URL, words: "Download it free" };
  }
  function deepLink(token) {
    return TOKEN.test(String(token || "")) ? DEEP_LINK_BASE + token : "";
  }

  // ── shaping a stranger's guide ───────────────────────────────────────
  function str(value, max) {
    if (typeof value !== "string" && typeof value !== "number") return "";
    var s = String(value).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim();
    if (s.length > max) {
      s = s.slice(0, max);
      if (/[\uD800-\uDBFF]$/.test(s)) s = s.slice(0, -1);
    }
    return s;
  }
  function arr(value, max) {
    return Array.isArray(value) ? value.slice(0, max) : [];
  }
  function objs(value, max) {
    return arr(value, max).filter(function (v) { return v && typeof v === "object" && !Array.isArray(v); });
  }
  function strs(value, maxLen, maxCount) {
    return arr(value, maxCount).map(function (v) { return str(v, maxLen); }).filter(Boolean);
  }
  function id(value) {
    return str(value, 80).replace(/[^A-Za-z0-9._:-]/g, "");
  }

  function shapeGuide(raw) {
    var g = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    var units = [];
    objs(g.units, 8).forEach(function (u, i) {
      var title = str(u.title, 120);
      if (!title) return;
      var color = Number(u.color);
      units.push({
        id: id(u.id) || "u" + i,
        title: title,
        emoji: str(u.emoji, 16),
        color: color >= 0 && color < UNIT_SLOTS && Math.floor(color) === color ? color : i % UNIT_SLOTS,
        label: str(u.label, 60),
        purpose: str(u.purpose, 240)
      });
    });
    var unitIds = {};
    units.forEach(function (u) { unitIds[u.id] = true; });
    var inUnit = function (v) { var u = id(v); return unitIds[u] ? u : ""; };

    var concepts = objs(g.concepts, 600).map(function (c) {
      return {
        id: id(c.id), unitId: inUnit(c.unitId), term: str(c.term, 120),
        definition: str(c.definition, 600), plain: str(c.plain, 500), details: str(c.details, 1500),
        examples: strs(c.examples, 300, 8), refs: strs(c.refs, 120, 12)
      };
    }).filter(function (c) { return c.term; });

    var cards = objs(g.cards, 1500).map(function (k, i) {
      return {
        id: id(k.id) || "k" + i, unitId: inUnit(k.unitId),
        question: str(k.question, 400), answer: str(k.answer, 600),
        details: str(k.details, 1200), hook: str(k.hook, 240), refs: strs(k.refs, 120, 8)
      };
    }).filter(function (k) { return k.question && k.answer; });

    var quiz = objs(g.quiz, 1000).map(function (q, i) {
      return {
        id: id(q.id) || "q" + i, unitId: inUnit(q.unitId),
        stem: str(q.stem, 500), correct: str(q.correct, 300), whyRight: str(q.whyRight, 600),
        wrong: objs(q.wrong, 8).map(function (w) {
          return { text: str(w.text, 300), whyWrong: str(w.whyWrong, 500) };
        }).filter(function (w) { return w.text; })
      };
    }).filter(function (q) { return q.stem && q.correct; });

    var contrasts = objs(g.contrasts, 200).map(function (x) {
      return {
        unitId: inUnit(x.unitId), name: str(x.name, 160),
        sideA: str(x.sideA, 80) || "A", sideB: str(x.sideB, 80) || "B",
        statements: objs(x.statements, 12).map(function (s) {
          return { text: str(s.text, 300), side: s.side === "A" || s.side === "B" ? s.side : "", why: str(s.why, 400) };
        }).filter(function (s) { return s.text && s.side; })
      };
    }).filter(function (x) { return x.name && x.statements.length; });

    var memorize = objs(g.memorize, 60).map(function (m) {
      var versions = objs(m.versions, 4).map(function (v, vi) {
        return { label: str(v.label, 60) || "Version " + (vi + 1), lines: strs(v.lines, 400, 60) };
      }).filter(function (v) { return v.lines.length; });
      var tiers = arr(m.tiers, 4).map(function (ver) {
        return arr(ver, 60).map(function (line) {
          return arr(line, 120).map(function (n) { var t = Number(n); return t >= 0 && t <= 3 && Math.floor(t) === t ? t : 0; });
        });
      });
      return { title: str(m.title, 160), why: str(m.why, 300), versions: versions, tiers: tiers };
    }).filter(function (m) { return m.title && m.versions.length; });

    var lessons = {};
    objs(g.lessons, 8).forEach(function (l) {
      var u = inUnit(l.unitId);
      if (!u || lessons[u]) return;
      lessons[u] = {
        bigPicture: str(l.bigPicture, 400), analogy: str(l.analogy, 500), analogyWarning: str(l.analogyWarning, 400),
        steps: objs(l.steps, 12).map(function (s) {
          return { title: str(s.title, 120), line: str(s.line, 400), ref: str(s.ref, 120) };
        }).filter(function (s) { return s.title; }),
        traps: strs(l.traps, 300, 4), checkYourself: str(l.checkYourself, 300)
      };
    });

    // A part's ideas in order (2026-12-16): what the app's Learn draws as a line
    // of numbered steps. One with no part, or under two steps, has no order.
    var timelines = objs(g.timelines, 24).map(function (t) {
      return {
        unitId: inUnit(t.unitId), name: str(t.name, 120),
        steps: objs(t.steps, 12).map(function (s) {
          return { title: str(s.title, 160), line: str(s.line, 300) };
        }).filter(function (s) { return s.title; })
      };
    }).filter(function (t) { return t.unitId && t.steps.length >= 2; });

    return {
      title: str(g.title, 120) || "Study Guide",
      className: str(g.className, 120),
      units: units, concepts: concepts, cards: cards, quiz: quiz,
      contrasts: contrasts, memorize: memorize, lessons: lessons, timelines: timelines,
      art: shapeArt(g.cover)
    };
  }

  // ── the cover's art (2026-12-18) ─────────────────────────────────────
  // cover-art.js is the app's src/coverArt.js copied BYTE FOR BYTE (the app
  // repo's tests/coverArtSiteParity.test.js notices a drift). Its normalize()
  // keeps only {kind, colour hex} or {kind: "theme", design key}; anything
  // else is null and the page draws its old brown cover, as before.
  function artApi() {
    if (typeof window !== "undefined" && window.MakullvenyCoverArt) return window.MakullvenyCoverArt;
    if (typeof require === "function") { try { return require("./cover-art.js"); } catch (e) { return null; } }
    return null;
  }
  function shapeArt(cover) {
    var api = artApi();
    if (!api || !cover || typeof cover !== "object" || Array.isArray(cover)) return null;
    return api.normalize(cover.art);
  }
  // How many different people opened it: a whole number, shown from 3 up.
  function viewCount(value) {
    var n = Number(value);
    return n > 0 && Math.floor(n) === n && n < 1e9 ? n : 0;
  }
  function viewsLine(n) {
    return viewCount(n) >= 3 ? "\uD83D\uDC41 Opened by " + viewCount(n) + " people" : "";
  }
  // This browser's own random id for counting a reader once. Never sent with
  // anything that names the reader; the server stores only a hash of it.
  var VIEWER_KEY = "makullveny:guide-viewer";
  function viewerId() {
    try {
      var got = window.localStorage.getItem(VIEWER_KEY) || "";
      if (/^[A-Za-z0-9_-]{22}$/.test(got)) return got;
      var bytes = new Uint8Array(22);
      window.crypto.getRandomValues(bytes);
      var abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
      got = Array.prototype.map.call(bytes, function (b) { return abc[b & 63]; }).join("");
      window.localStorage.setItem(VIEWER_KEY, got);
      return got;
    } catch (e) { return ""; }
  }
  // The guide's own author never counts. Signed in here with the author's
  // username: not counted. A Private profile hides the author's username, so
  // a signed-in visitor might BE the author; asking the server "is this me?"
  // would tell anyone with the link who wrote it, so they are not counted
  // either. Nobody signed in: counted with the read itself (the site keeps no
  // session, so a signed-out author cannot be told from a stranger; their one
  // browser counts once, ever).
  function mayCount(who, author) {
    if (!who || !who.username) return true;
    if (!author || !author.username) return false;
    return who.username !== author.username;
  }


  function shapeAuthor(raw) {
    var a = raw && typeof raw === "object" ? raw : {};
    // Refuse a bad username, never clean it: "../../admin" cleaned is
    // "admin", and that would link to somebody else.
    var username = str(a.username, 40);
    if (!USERNAME.test(username)) username = "";
    var avatar = a.avatar && typeof a.avatar === "object" ? Number(a.avatar.id) : 0;
    return {
      name: str(a.name, 60) || (username ? "@" + username : "a Makullveny student"),
      // An old guide, or a maker the server names no more: no person at all
      // at the top, only "Made with Makullveny" (2026-12-18).
      known: Boolean(str(a.name, 60) || username),
      username: USERNAME.test(username) ? username : "",
      avatarId: avatar >= 1 && avatar <= 7 && Math.floor(avatar) === avatar ? avatar : 0,
      profile: a.profile === true && USERNAME.test(username)
    };
  }

  // ── what the reader is told ──────────────────────────────────────────
  var OPEN_WORDS = {
    missing: { title: "This link is missing its guide", line: "Ask whoever sent it to copy the link again." },
    not_found: { title: "This guide is not shared any more", line: "Whoever made it may have stopped sharing it." },
    not_open: { title: "Shared guides are not open yet", line: "Try this link again soon." },
    rate_limited: { title: "This guide is busy", line: "Too many people opened it at once. Try again in a few minutes." },
    unavailable: { title: "Could not reach Makullveny", line: "Check your connection, then try again." }
  };
  function openProblem(status, body) {
    if (status === 404) return body && body.error === "not_found" ? "not_found" : "not_open";
    if (status === 429) return "rate_limited";
    return "unavailable";
  }
  var ACT_WORDS = {
    invalid_credentials: "That password does not match. Try again.",
    email_not_confirmed: "Confirm your email first (the link is in your inbox), then try again.",
    rate_limited: "Too many tries. Wait a few minutes, then try again.",
    own: "This is your own guide. It is already in Made by me.",
    too_many: "You have 30 saved guides. Remove one in Makullveny first.",
    busy: "Too many in a row. Try again in a little while.",
    not_found: "This guide is not shared any more.",
    bad_request: "Type your username or email and your password.",
    forbidden: "Open this page on makullveny.com to do that.",
    server_error: "That did not work just now. Try again."
  };
  function actWords(code) {
    return ACT_WORDS[code] || ACT_WORDS.server_error;
  }

  // ── small pure helpers the views use ─────────────────────────────────
  function hash(value) {
    var h = 0x811c9dc5;
    var s = String(value);
    for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36);
  }
  function progressKey(token) {
    return "makullveny.guide.v1." + (token ? hash(token) + hash(token.split("").reverse().join("")) : "demo");
  }
  // The same order every time for the same question (no reshuffle on redraw).
  function quizOptions(item) {
    var options = [{ text: item.correct, right: true, why: item.whyRight }]
      .concat(item.wrong.slice(0, 3).map(function (w) { return { text: w.text, right: false, why: w.whyWrong }; }));
    return options
      .map(function (o, i) { return { o: o, k: hash(item.id + "|" + i + "|" + o.text) }; })
      .sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : 0; })
      .map(function (x) { return x.o; });
  }
  // End a line for a screen reader with one stop, never "pleasant"..
  function sentence(text) {
    var t = String(text == null ? "" : text).trim();
    return /[.!?]["')\u201d\u2019]*$/.test(t) ? t : t + ".";
  }
  // Level 0 shows every word; 1 hides the key words; 2 the important ones
  // too; 3 every word that has a tier.
  function maskLine(line, tiers, level) {
    return String(line).split(/\s+/).filter(Boolean).map(function (word, i) {
      var t = Number((tiers || [])[i]) || 0;
      return { word: word, hidden: level > 0 && t > 0 && t <= level };
    });
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  var api = {
    TOKEN: TOKEN, GUIDE_URL: GUIDE_URL, SIGNIN_URL: SIGNIN_URL, API_ORIGIN: API_ORIGIN, DEEP_LINK_BASE: DEEP_LINK_BASE,
    MAX_RESPONSE_CHARS: MAX_RESPONSE_CHARS, tokenFromHash: tokenFromHash, deepLink: deepLink, getApp: getApp,
    shapeGuide: shapeGuide, shapeAuthor: shapeAuthor, openProblem: openProblem, OPEN_WORDS: OPEN_WORDS,
    actWords: actWords, progressKey: progressKey, quizOptions: quizOptions, maskLine: maskLine, sentence: sentence,
    viewCount: viewCount, viewsLine: viewsLine, mayCount: mayCount
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window === "undefined" || typeof document === "undefined") return;

  // ═══════════════════════════════════════════════════════════ the page

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null && text !== "") n.textContent = text;
    return n;
  }
  function button(cls, text, onClick) {
    var b = el("button", cls, text);
    b.type = "button";
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  var $ = function (id) { return document.getElementById(id); };

  var demo = /(?:^|[?&])demo=1(?:&|$)/.test(window.location.search);
  var token = demo ? "" : tokenFromHash(window.location.hash);
  var state = { guide: null, author: null, tab: "learn", unit: "", saved: null, views: 0 };

  // ── progress in this browser ─────────────────────────────────────────
  var store = (function () {
    var key = progressKey(token);
    var data = {};
    try { data = JSON.parse(window.localStorage.getItem(key) || "{}") || {}; } catch (_e) { data = {}; }
    if (typeof data !== "object" || Array.isArray(data)) data = {};
    return {
      get: function (name) { var v = data[name]; return v && typeof v === "object" ? v : {}; },
      set: function (name, value) {
        data[name] = value;
        try { window.localStorage.setItem(key, JSON.stringify(data)); } catch (_e) { /* kept for this visit */ }
      }
    };
  })();

  // ── faces ────────────────────────────────────────────────────────────
  var Me = window.MakullvenyMe || null;
  function face(person, size) {
    if (Me && typeof Me.disc === "function") {
      var d = Me.disc({ avatarId: person.avatarId || 0, displayName: person.displayName || person.name || "", username: person.username || "" }, size);
      return d;
    }
    var span = el("span", "me-disc");
    span.appendChild(el("span", "me-initial", (person.name || "?").charAt(0).toUpperCase()));
    return span;
  }

  /* TOP LEFT (2026-12-18): the maker's face and "Made by @username" (the
     name the server gives when a Private profile hides the username), then
     a small "with Makullveny" that lands on this reader's own download
     button (../download.js). A guide with no maker says only "Made with
     Makullveny". Never an email: the server never sends one. */
  var DOWNLOAD_HREF = "../#download";

  function madeWith() {
    var link = el("a", "gd-made-with");
    link.href = DOWNLOAD_HREF;
    link.appendChild(el("span", "gd-person-kicker", "with"));
    link.appendChild(el("span", "gd-made-with-name", "Makullveny"));
    return link;
  }

  function paintAuthor() {
    var box = $("gdAuthor");
    clear(box);
    if (!state.author) return;
    var a = state.author;
    if (!a.known) {
      var only = el("a", "gd-person gd-made-only");
      only.href = DOWNLOAD_HREF;
      var mark = el("img", "gd-made-mark");
      mark.src = "../assets/site/mark-96.webp";
      mark.alt = "";
      mark.width = 30;
      mark.height = 30;
      only.appendChild(mark);
      var says = el("span", "gd-person-words");
      says.appendChild(el("span", "gd-person-kicker", "Made with"));
      says.appendChild(el("span", "gd-person-name", "Makullveny"));
      only.appendChild(says);
      box.appendChild(only);
      return;
    }
    var inner = a.profile ? el("a", "gd-person") : el("span", "gd-person");
    if (a.profile) {
      inner.href = "../profile/" + a.username;
      inner.title = "Their profile";
    }
    inner.appendChild(face({ avatarId: a.avatarId, name: a.name, username: a.username }));
    var words = el("span", "gd-person-words");
    words.appendChild(el("span", "gd-person-kicker", "Made by"));
    words.appendChild(el("span", "gd-person-name", a.username ? "@" + a.username : a.name));
    inner.appendChild(words);
    box.appendChild(inner);
    box.appendChild(madeWith());
  }

  function me() { return Me && typeof Me.get === "function" ? Me.get() : null; }

  function paintViewer() {
    var box = $("gdViewer");
    clear(box);
    var who = me();
    if (who) {
      var chip = el("a", "gd-person gd-person-me");
      chip.href = typeof Me.profileUrl === "function" ? Me.profileUrl(who) : "../profile/";
      chip.setAttribute("data-me-keep", "");
      chip.title = "Your profile";
      var words = el("span", "gd-person-words");
      words.appendChild(el("span", "gd-person-kicker", "You"));
      words.appendChild(el("span", "gd-person-name", who.username ? "@" + who.username : who.displayName));
      chip.appendChild(words);
      chip.appendChild(face({ avatarId: who.avatarId, name: who.displayName, username: who.username, displayName: who.displayName }));
      box.appendChild(chip);
    } else {
      var signIn = button("gd-signin", "Sign in", function () { openSheet("signin"); });
      box.appendChild(signIn);
    }
    paintFooter();
  }

  // ── the cover ────────────────────────────────────────────────────────
  function paintCover() {
    var g = state.guide;
    document.title = g.title + " · a Study Guide on Makullveny";
    $("gdTitle").textContent = g.title;
    var subject = $("gdSubject");
    subject.textContent = g.className;
    subject.hidden = !g.className;
    var counts = [];
    if (g.units.length) counts.push(plural(g.units.length, "part", "parts"));
    if (g.cards.length) counts.push(plural(g.cards.length, "card", "cards"));
    if (g.quiz.length) counts.push(plural(g.quiz.length, "question", "questions"));
    $("gdCounts").textContent = counts.join(" · ");
    $("gdCoverBy").textContent = "A study guide by " + state.author.name;
    // A computer has room beside the cover: the title again, big, like a
    // bookshop page. aria-hidden in the page; the cover's h1 is the heading.
    $("gdSideTitle").textContent = g.title;
    $("gdSideMeta").textContent = (g.className ? g.className + " · " : "") + "made by " + state.author.name;
    var marks = $("gdCoverMarks");
    clear(marks);
    g.units.forEach(function (u) { if (u.emoji) marks.appendChild(el("span", "", u.emoji)); });
    marks.hidden = !marks.firstChild;
    paintArt();
    paintSave();
  }

  function paintArt() {
    var box = $("gdCoverArt");
    var cover = $("gdCover");
    clear(box);
    var art = state.guide.art;
    var api = artApi();
    cover.classList.toggle("gd-has-art", !!(art && api));
    if (!art || !api) { cover.removeAttribute("data-tone"); return; }
    cover.setAttribute("data-tone", api.toneOf(art));
    // Built by cover-art.js from a checked kind + colour or design key only:
    // parsed as SVG (never as HTML) and imported, so nothing from the guide's
    // text ever reaches markup.
    var svg = new DOMParser().parseFromString(api.svg(art, { id: "gd", scale: 0.9 }), "image/svg+xml").documentElement;
    if (svg && svg.nodeName === "svg") box.appendChild(document.importNode(svg, true));
  }

  function paintViews() {
    var line = $("gdViews");
    var words = viewsLine(state.views);
    line.textContent = words;
    line.hidden = !words;
  }

  function paintSave() {
    var row = $("gdSaveRow");
    clear(row);
    if (state.saved) {
      var line = el("p", "gd-saved", state.saved.already ? "Already in your guides" : "Saved to your guides");
      line.tabIndex = -1;
      row.appendChild(line);
      paintApp(row);
      return;
    }
    row.appendChild(button("gd-btn gd-btn-primary", "Save to my guides", function () { openSheet("save"); }));
    paintApp(row);
  }
  // THE APP, SHOWN AT ONCE (2026-12-23): it opens this guide in Makullveny.
  // A page cannot know whether the app is there, so the way to get it stands
  // beside it in plain words, always.
  function paintApp(row) {
    if (demo) return;
    var open = el("a", "gd-btn gd-btn-quiet", "Open in Makullveny");
    open.href = deepLink(token);
    row.appendChild(open);
    var get = getApp(navigator.userAgent, navigator.maxTouchPoints);
    var line = el("p", "gd-get", "No app yet? ");
    var link = el("a", null, get.words);
    link.href = get.href;
    if (get.href === APP_STORE_URL) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
    line.appendChild(link);
    row.appendChild(line);
  }

  // ── what is inside ───────────────────────────────────────────────────
  function paintInside() {
    var list = $("gdInside");
    clear(list);
    var g = state.guide;
    $("gdInsideWrap").hidden = !g.units.length;
    g.units.forEach(function (u, i) {
      var li = el("li", "gd-part");
      var b = button("gd-part-btn", null, function () { state.unit = u.id; setTab("learn", true); });
      b.setAttribute("data-slot", String(u.color));
      b.appendChild(el("span", "gd-part-emoji", u.emoji || String(i + 1)));
      var words = el("span", "gd-part-words");
      words.appendChild(el("span", "gd-part-title", u.title));
      if (u.purpose) words.appendChild(el("span", "gd-part-line", u.purpose));
      b.appendChild(words);
      if (u.label) b.appendChild(el("span", "gd-part-label", u.label));
      li.appendChild(b);
      list.appendChild(li);
    });
  }

  // ── tabs ─────────────────────────────────────────────────────────────
  var TABS = [
    { key: "learn", label: "Learn", has: function (g) { return g.units.length && (Object.keys(g.lessons).length || g.concepts.length || g.timelines.length); } },
    { key: "cards", label: "Cards", has: function (g) { return g.cards.length; } },
    { key: "quiz", label: "Quiz", has: function (g) { return g.quiz.length; } },
    { key: "mixups", label: "Mix-ups", has: function (g) { return g.contrasts.length; } },
    { key: "memorize", label: "Memorize", has: function (g) { return g.memorize.length; } }
  ];
  function paintTabs() {
    var bar = $("gdTabs");
    clear(bar);
    var shown = TABS.filter(function (t) { return t.has(state.guide); });
    if (!shown.some(function (t) { return t.key === state.tab; }) && shown.length) state.tab = shown[0].key;
    shown.forEach(function (t) {
      var b = button("gd-tab", t.label, function () { setTab(t.key); });
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(t.key === state.tab));
      b.tabIndex = t.key === state.tab ? 0 : -1;
      b.id = "gdTab-" + t.key;
      bar.appendChild(b);
    });
    bar.style.setProperty("--tabs", String(shown.length || 1));
    $("gdStudy").hidden = !shown.length;
  }
  function setTab(key, scroll) {
    var bar = $("gdTabs");
    var held = bar.contains(document.activeElement);
    state.tab = key;
    paintTabs();
    paintView();
    var on = held && bar.querySelector('[aria-selected="true"]');
    if (on) on.focus({ preventScroll: true });
    if (scroll) {
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      $("gdStudy").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }

  // Arrow keys move between the tabs; Tab leaves them for the page.
  function tabKeys(event) {
    var tabs = Array.prototype.slice.call($("gdTabs").children);
    var at = tabs.indexOf(document.activeElement);
    if (at < 0) return;
    var to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setTab(tabs[(to + tabs.length) % tabs.length].id.slice("gdTab-".length));
  }

  // A view is redrawn after most taps. Put the keyboard back where it was, or
  // on what comes next when that control is gone or used up.
  function repaint() {
    paintView();
    var view = $("gdView");
    for (var i = 0; i < arguments.length; i += 1) {
      var next = view.querySelector(arguments[i]);
      if (next && !next.disabled) { next.focus({ preventScroll: true }); return; }
    }
  }
  function pickUnit(unit) { state.unit = unit; repaint('.gd-chip[aria-pressed="true"]'); }
  function indexIn(selector, node) {
    return Array.prototype.indexOf.call($("gdView").querySelectorAll(selector), node);
  }

  // Unit filter chips shared by the views ("" = all).
  function unitChips(withAll, onPick) {
    var g = state.guide;
    var row = el("div", "gd-chips");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Parts");
    if (g.units.length < 2) return row;
    if (withAll) {
      var all = button("gd-chip", "All", function () { onPick(""); });
      all.setAttribute("aria-pressed", String(!state.unit));
      row.appendChild(all);
    }
    g.units.forEach(function (u) {
      var b = button("gd-chip", (u.emoji ? u.emoji + " " : "") + u.title, function () { onPick(u.id); });
      b.setAttribute("aria-pressed", String(state.unit === u.id));
      b.setAttribute("data-slot", String(u.color));
      row.appendChild(b);
    });
    return row;
  }
  function inPick(item) { return !state.unit || item.unitId === state.unit; }
  // A part can have cards and no quiz: say so, never "0 of 0, every one right".
  function nothingHere(view, what) {
    view.appendChild(el("p", "gd-count", "No " + what + " in this part yet. Choose All, or another part."));
  }

  function paintView() {
    var view = $("gdView");
    clear(view);
    view.setAttribute("aria-labelledby", "gdTab-" + state.tab);
    ({ learn: viewLearn, cards: viewCards, quiz: viewQuiz, mixups: viewMixups, memorize: viewMemorize }[state.tab] || viewLearn)(view);
  }

  // ── Learn ────────────────────────────────────────────────────────────
  // "Explain it simpler": one choice for every guide opened in this browser.
  var SIMPLER_KEY = "makullveny.guide.simpler";
  var simpler = (function () {
    try { return window.localStorage.getItem(SIMPLER_KEY) === "1"; } catch (_e) { return false; }
  })();
  function simplerSwitch() {
    var b = button("gd-switch", null, function () {
      simpler = !simpler;
      try { window.localStorage.setItem(SIMPLER_KEY, simpler ? "1" : "0"); } catch (_e) { /* kept for this visit */ }
      paintView();
      var next = document.querySelector(".gd-switch");
      if (next) next.focus({ preventScroll: true });
    });
    b.setAttribute("role", "switch");
    b.setAttribute("aria-checked", String(simpler));
    b.appendChild(el("span", "gd-switch-track"));
    b.appendChild(el("span", "", "Explain it simpler"));
    return b;
  }
  function timelineBlock(t, unit) {
    var box = el("section", "gd-timeline-box");
    box.appendChild(el("h4", "gd-sub", t.name || "In order"));
    var ol = el("ol", "gd-timeline");
    ol.setAttribute("data-slot", String(unit.color));
    t.steps.forEach(function (s, i) {
      var li = el("li", "gd-tl-step");
      var dot = el("span", "gd-tl-dot", String(i + 1));
      dot.setAttribute("aria-hidden", "true");
      li.appendChild(dot);
      var words = el("span", "gd-tl-words");
      words.appendChild(el("span", "gd-tl-title", s.title));
      if (s.line) words.appendChild(el("span", "gd-tl-line", s.line));
      li.appendChild(words);
      ol.appendChild(li);
    });
    box.appendChild(ol);
    return box;
  }
  function viewLearn(view) {
    var g = state.guide;
    if (!state.unit || !g.units.some(function (u) { return u.id === state.unit; })) state.unit = g.units[0].id;
    view.appendChild(unitChips(false, pickUnit));
    var unit = g.units.filter(function (u) { return u.id === state.unit; })[0];
    var lesson = g.lessons[unit.id];
    var page = el("article", "gd-page");
    var head = el("header", "gd-page-head");
    head.setAttribute("data-slot", String(unit.color));
    head.appendChild(el("h3", "gd-page-title", (unit.emoji ? unit.emoji + " " : "") + unit.title));
    if (unit.label) head.appendChild(el("p", "gd-eyebrow", unit.label));
    page.appendChild(head);
    if (lesson && lesson.bigPicture) page.appendChild(el("p", "gd-lead", lesson.bigPicture));
    else if (unit.purpose) page.appendChild(el("p", "gd-lead", unit.purpose));
    g.timelines.forEach(function (t) { if (t.unitId === unit.id) page.appendChild(timelineBlock(t, unit)); });
    if (lesson && lesson.steps.length) {
      var ol = el("ol", "gd-steps");
      lesson.steps.forEach(function (s) {
        var li = el("li", "gd-step");
        li.appendChild(el("span", "gd-step-title", s.title));
        if (s.line) li.appendChild(el("span", "gd-step-line", s.line));
        if (s.ref) li.appendChild(el("span", "gd-ref", s.ref));
        ol.appendChild(li);
      });
      page.appendChild(ol);
    }
    if (lesson && lesson.analogy) {
      var like = el("aside", "gd-note gd-note-like");
      like.appendChild(el("p", "gd-note-kicker", "Think of it like this"));
      like.appendChild(el("p", "", lesson.analogy));
      if (lesson.analogyWarning) like.appendChild(el("p", "gd-note-small", lesson.analogyWarning));
      page.appendChild(like);
    }
    if (lesson && lesson.traps.length) {
      var trap = el("aside", "gd-note gd-note-trap");
      trap.appendChild(el("p", "gd-note-kicker", "Watch out"));
      var ul = el("ul", "gd-traps");
      lesson.traps.forEach(function (t) { ul.appendChild(el("li", "", t)); });
      trap.appendChild(ul);
      page.appendChild(trap);
    }
    var words = g.concepts.filter(function (c) { return c.unitId === unit.id; });
    if (words.length) {
      page.appendChild(el("h4", "gd-sub", "Key words"));
      // Only a guide that carries plain words has the switch.
      if (g.concepts.some(function (c) { return c.plain; })) page.appendChild(simplerSwitch());
      var dl = el("div", "gd-terms");
      words.forEach(function (c) {
        var d = el("details", "gd-term");
        var s = el("summary", "gd-term-head");
        s.appendChild(el("span", "gd-term-word", c.term));
        var meaning = simpler && c.plain ? c.plain : c.definition;
        if (meaning) s.appendChild(el("span", "gd-term-def", meaning));
        d.appendChild(s);
        var more = el("div", "gd-term-more");
        if (c.details) more.appendChild(el("p", "", c.details));
        c.examples.forEach(function (x) { more.appendChild(el("p", "gd-term-example", x)); });
        if (c.refs.length) more.appendChild(el("p", "gd-ref", c.refs.join(" · ")));
        if (more.firstChild) d.appendChild(more);
        else d.classList.add("gd-term-short");
        dl.appendChild(d);
      });
      page.appendChild(dl);
    }
    if (lesson && lesson.checkYourself) {
      var check = el("aside", "gd-note gd-note-check");
      check.appendChild(el("p", "gd-note-kicker", "Check yourself"));
      check.appendChild(el("p", "", lesson.checkYourself));
      page.appendChild(check);
    }
    view.appendChild(page);
  }

  // ── Cards ────────────────────────────────────────────────────────────
  var deck = { index: 0, flipped: false, onlyLearning: false, sig: "" };
  function viewCards(view) {
    var g = state.guide;
    var known = store.get("known");
    var cards = g.cards.filter(inPick).filter(function (k) { return !deck.onlyLearning || !known[k.id]; });
    var sig = state.unit + "|" + deck.onlyLearning;
    if (deck.sig !== sig) { deck.sig = sig; deck.index = 0; deck.flipped = false; }
    view.appendChild(unitChips(true, pickUnit));
    var knownCount = g.cards.filter(inPick).filter(function (k) { return known[k.id]; }).length;
    if (!g.cards.filter(inPick).length) { nothingHere(view, "cards"); return; }
    if (deck.index >= cards.length) {
      var done = el("div", "gd-done");
      done.appendChild(el("p", "gd-done-big", cards.length ? "Done!" : "You knew every card here."));
      done.appendChild(el("p", "gd-done-line", "You know " + knownCount + " of " + g.cards.filter(inPick).length + "."));
      var again = el("div", "gd-row");
      again.appendChild(button("gd-btn gd-btn-primary", "Go again", function () { deck.onlyLearning = false; deck.sig = ""; repaint(".gd-card"); }));
      if (knownCount < g.cards.filter(inPick).length) {
        again.appendChild(button("gd-btn gd-btn-quiet", "Only the ones still learning", function () { deck.onlyLearning = true; deck.sig = ""; repaint(".gd-card"); }));
      }
      done.appendChild(again);
      view.appendChild(done);
      return;
    }
    var card = cards[deck.index];
    view.appendChild(el("p", "gd-count", "Card " + (deck.index + 1) + " of " + cards.length + " · " + knownCount + " known"));
    var flip = button("gd-card" + (deck.flipped ? " is-flipped" : ""), null, function () {
      deck.flipped = !deck.flipped;
      flip.classList.toggle("is-flipped", deck.flipped);
      flip.setAttribute("aria-label", deck.flipped ? "Answer: " + sentence(card.answer) + " Tap for the question." : "Question: " + sentence(card.question) + " Tap to see the answer.");
      actions.hidden = !deck.flipped;
    });
    flip.setAttribute("aria-label", "Question: " + sentence(card.question) + " Tap to see the answer.");
    var inner = el("span", "gd-card-inner");
    var front = el("span", "gd-card-face gd-card-front");
    front.appendChild(el("span", "gd-card-kicker", "Question"));
    front.appendChild(el("span", "gd-card-text", card.question));
    front.appendChild(el("span", "gd-card-hint", "Tap to flip"));
    var back = el("span", "gd-card-face gd-card-back");
    back.appendChild(el("span", "gd-card-kicker", "Answer"));
    back.appendChild(el("span", "gd-card-text", card.answer));
    if (card.details) back.appendChild(el("span", "gd-card-more", card.details));
    if (card.hook) back.appendChild(el("span", "gd-card-hook", card.hook));
    inner.appendChild(front);
    inner.appendChild(back);
    flip.appendChild(inner);
    view.appendChild(flip);
    var actions = el("div", "gd-row gd-card-actions");
    actions.hidden = !deck.flipped;
    function mark(knew) {
      var k = store.get("known");
      if (knew) k[card.id] = 1; else delete k[card.id];
      store.set("known", k);
      if (!deck.onlyLearning || !knew) deck.index += 1;
      deck.flipped = false;
      repaint(".gd-card", ".gd-done .gd-btn");
    }
    actions.appendChild(button("gd-btn gd-btn-quiet", "Still learning", function () { mark(false); }));
    actions.appendChild(button("gd-btn gd-btn-primary", "I knew it", function () { mark(true); }));
    view.appendChild(actions);
  }

  // ── Quiz ─────────────────────────────────────────────────────────────
  var quiz = { index: 0, right: 0, picked: -1, sig: "" };
  function viewQuiz(view) {
    var g = state.guide;
    var items = g.quiz.filter(inPick);
    if (quiz.sig !== state.unit) { quiz.sig = state.unit; quiz.index = 0; quiz.right = 0; quiz.picked = -1; }
    view.appendChild(unitChips(true, pickUnit));
    if (!items.length) { nothingHere(view, "questions"); return; }
    if (quiz.index >= items.length) {
      var best = store.get("quizBest");
      var bestKey = state.unit || "all";
      if (!best[bestKey] || quiz.right > best[bestKey]) { best[bestKey] = quiz.right; store.set("quizBest", best); }
      var done = el("div", "gd-done");
      done.appendChild(el("p", "gd-done-big", quiz.right + " of " + items.length));
      done.appendChild(el("p", "gd-done-line", quiz.right === items.length ? "Every one right." : "Your best here: " + best[bestKey] + " of " + items.length + "."));
      var row = el("div", "gd-row");
      row.appendChild(button("gd-btn gd-btn-primary", "Try again", function () { quiz.sig = "x"; repaint(".gd-option"); }));
      done.appendChild(row);
      view.appendChild(done);
      return;
    }
    var item = items[quiz.index];
    var options = quizOptions(item);
    view.appendChild(el("p", "gd-count", "Question " + (quiz.index + 1) + " of " + items.length + " · " + quiz.right + " right"));
    var box = el("div", "gd-question");
    box.appendChild(el("p", "gd-question-stem", item.stem));
    var list = el("div", "gd-options");
    options.forEach(function (o, i) {
      var b = button("gd-option", o.text, function () {
        if (quiz.picked >= 0) return;
        quiz.picked = i;
        if (o.right) quiz.right += 1;
        repaint(".gd-next");
      });
      if (quiz.picked >= 0) {
        b.disabled = true;
        if (o.right) b.classList.add("is-right");
        else if (i === quiz.picked) b.classList.add("is-wrong");
      }
      list.appendChild(b);
    });
    box.appendChild(list);
    if (quiz.picked >= 0) {
      var chosen = options[quiz.picked];
      var why = el("div", "gd-why " + (chosen.right ? "is-right" : "is-wrong"));
      why.setAttribute("role", "status");
      why.appendChild(el("p", "gd-why-head", chosen.right ? "Right." : "Not quite."));
      if (!chosen.right && chosen.why) why.appendChild(el("p", "", chosen.why));
      if (!chosen.right) why.appendChild(el("p", "gd-why-answer", "The answer: " + item.correct));
      if (item.whyRight) why.appendChild(el("p", "", item.whyRight));
      box.appendChild(why);
      var next = el("div", "gd-row");
      next.appendChild(button("gd-btn gd-btn-primary gd-next", quiz.index + 1 < items.length ? "Next" : "See my score", function () {
        quiz.index += 1;
        quiz.picked = -1;
        repaint(".gd-option", ".gd-done .gd-btn");
      }));
      box.appendChild(next);
    }
    view.appendChild(box);
  }

  // ── Mix-ups ──────────────────────────────────────────────────────────
  var mix = {};
  function viewMixups(view) {
    var g = state.guide;
    view.appendChild(unitChips(true, pickUnit));
    if (!g.contrasts.filter(inPick).length) { nothingHere(view, "mix-ups"); return; }
    view.appendChild(el("p", "gd-count", "Which one is it? Tap a side."));
    g.contrasts.filter(inPick).forEach(function (x, xi) {
      var card = el("section", "gd-mix");
      card.appendChild(el("h3", "gd-mix-name", x.name));
      x.statements.forEach(function (s, si) {
        var key = xi + "." + si + "." + x.name;
        var row = el("div", "gd-mix-row");
        row.appendChild(el("p", "gd-mix-text", s.text));
        var sides = el("div", "gd-mix-sides");
        ["A", "B"].forEach(function (side) {
          var label = side === "A" ? x.sideA : x.sideB;
          var b = button("gd-side", label, function () {
            var at = indexIn(".gd-mix-row", row);
            mix[key] = side;
            paintView();
            var rows = $("gdView").querySelectorAll(".gd-mix-row");
            for (var r = at + 1; r < rows.length; r += 1) {
              var next = rows[r].querySelector(".gd-side:not(:disabled)");
              if (next) { next.focus({ preventScroll: true }); return; }
            }
          });
          if (mix[key]) {
            b.disabled = true;
            if (side === s.side) b.classList.add("is-right");
            else if (mix[key] === side) b.classList.add("is-wrong");
          }
          sides.appendChild(b);
        });
        row.appendChild(sides);
        if (mix[key] && s.why) row.appendChild(el("p", "gd-mix-why", s.why));
        card.appendChild(row);
      });
      view.appendChild(card);
    });
  }

  // ── Memorize ─────────────────────────────────────────────────────────
  var mem = { which: 0, version: 0, level: 0, shown: {} };
  var LEVELS = ["Read it", "Hide a few", "Hide more", "Hide all"];
  function viewMemorize(view) {
    var g = state.guide;
    if (mem.which >= g.memorize.length) mem.which = 0;
    var m = g.memorize[mem.which];
    if (mem.version >= m.versions.length) mem.version = 0;
    if (g.memorize.length > 1) {
      var pick = el("div", "gd-chips");
      g.memorize.forEach(function (x, i) {
        var b = button("gd-chip", x.title, function () { mem.which = i; mem.version = 0; mem.shown = {}; repaint('.gd-chip[aria-pressed="true"]'); });
        b.setAttribute("aria-pressed", String(i === mem.which));
        pick.appendChild(b);
      });
      view.appendChild(pick);
    }
    var page = el("article", "gd-page gd-verse");
    page.appendChild(el("h3", "gd-page-title", m.title));
    if (m.why) page.appendChild(el("p", "gd-lead", m.why));
    var controls = el("div", "gd-segment");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "How much to hide");
    LEVELS.forEach(function (label, level) {
      var b = button("gd-seg", label, function () { mem.level = level; mem.shown = {}; repaint('.gd-seg[aria-pressed="true"]'); });
      b.setAttribute("aria-pressed", String(level === mem.level));
      controls.appendChild(b);
    });
    page.appendChild(controls);
    if (m.versions.length > 1) {
      var vers = el("div", "gd-chips gd-chips-small");
      m.versions.forEach(function (v, i) {
        var b = button("gd-chip", v.label, function () { mem.version = i; mem.shown = {}; repaint('.gd-chips-small [aria-pressed="true"]'); });
        b.setAttribute("aria-pressed", String(i === mem.version));
        vers.appendChild(b);
      });
      page.appendChild(vers);
    }
    var version = m.versions[mem.version];
    var tiers = m.tiers[mem.version] || [];
    var lines = el("div", "gd-lines");
    version.lines.forEach(function (line, li) {
      var p = el("p", "gd-line");
      maskLine(line, tiers[li], mem.level).forEach(function (w, wi) {
        var key = li + "." + wi;
        if (w.hidden && !mem.shown[key]) {
          var blank = button("gd-blank", null, function () {
            var at = indexIn(".gd-blank", blank);
            mem.shown[key] = 1;
            paintView();
            var left = $("gdView").querySelectorAll(".gd-blank");
            var next = left[Math.min(at, left.length - 1)] || $("gdView").querySelector('.gd-seg[aria-pressed="true"]');
            if (next) next.focus({ preventScroll: true });
          });
          blank.setAttribute("aria-label", "Hidden word. Tap to show it.");
          blank.style.width = Math.min(14, Math.max(2.4, w.word.length * 0.62)) + "em";
          p.appendChild(blank);
        } else {
          p.appendChild(el("span", w.hidden ? "gd-word is-revealed" : "gd-word", w.word));
        }
        p.appendChild(document.createTextNode(" "));
      });
      lines.appendChild(p);
    });
    page.appendChild(lines);
    page.appendChild(el("p", "gd-ref", version.label));
    view.appendChild(page);
  }

  // ── the footer: report (signed in) ───────────────────────────────────
  function paintFooter() {
    var box = $("gdReport");
    if (!box) return;
    clear(box);
    if (!state.guide || demo || !me()) return;
    box.appendChild(button("gd-link", "Report this guide", function () { openSheet("report"); }));
  }

  // ── the sheet: sign in, save, report ─────────────────────────────────
  var REASONS = [["spam", "Spam or ads"], ["unkind", "Unkind or unsafe"], ["wrong", "Wrong on purpose"], ["copied", "Copied from someone"], ["other", "Something else"]];
  var sheetMode = "";
  function openSheet(mode) {
    sheetMode = mode;
    var who = me();
    var sheet = $("gdSheet");
    $("gdSheetTitle").textContent = mode === "save" ? "Save to your guides" : mode === "report" ? "Report this guide" : "Sign in";
    $("gdSheetLine").textContent = mode === "save"
      ? (who ? "Type your password to save it. This website never keeps it." : "Sign in with your Makullveny account. It saves in the same step.")
      : mode === "report"
        ? "A person at Makullveny will look at it. Type your password to send."
        : "Your Makullveny account. This website never keeps your password.";
    $("gdIdentRow").hidden = Boolean(who) && mode !== "signin";
    $("gdIdent").value = who && mode !== "signin" ? (who.username || "") : "";
    $("gdPass").value = "";
    $("gdReasonRow").hidden = mode !== "report";
    $("gdNoteRow").hidden = mode !== "report";
    $("gdNote").value = "";
    $("gdSheetSubmit").textContent = mode === "save" ? "Save" : mode === "report" ? "Send report" : "Sign in";
    $("gdSheetSubmit").hidden = false;
    $("gdNoAccount").hidden = Boolean(who);
    sheetMessage("", "");
    var reasons = $("gdReasons");
    clear(reasons);
    REASONS.forEach(function (r, i) {
      var label = el("label", "gd-reason");
      var input = el("input");
      input.type = "radio";
      input.name = "reason";
      input.value = r[0];
      if (i === 0) input.checked = true;
      label.appendChild(input);
      label.appendChild(el("span", "", r[1]));
      reasons.appendChild(label);
    });
    if (typeof sheet.showModal === "function") sheet.showModal();
    else sheet.setAttribute("open", "");
    (who && mode !== "signin" ? $("gdPass") : $("gdIdent")).focus();
  }
  function closeSheet() {
    var sheet = $("gdSheet");
    if (typeof sheet.close === "function" && sheet.open) sheet.close();
    else sheet.removeAttribute("open");
  }
  // The button that opened the sheet has just been painted over, so closing
  // it would drop the keyboard at the top of the page: hand it what took
  // the button's place.
  function closeSheetOnto(selector) {
    closeSheet();
    var next = document.querySelector(selector);
    if (next) next.focus({ preventScroll: true });
  }
  function sheetMessage(text, tone) {
    var m = $("gdSheetMsg");
    m.textContent = text;
    m.hidden = !text;
    m.setAttribute("data-tone", tone || "");
  }

  function post(url, body) {
    return window.fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit",
      referrerPolicy: "no-referrer"
    }).then(function (res) {
      return res.text().then(function (text) {
        var parsed = null;
        if (text.length <= MAX_RESPONSE_CHARS) { try { parsed = JSON.parse(text); } catch (_e) { parsed = null; } }
        return { status: res.status, body: parsed && typeof parsed === "object" ? parsed : null };
      });
    });
  }

  function keepMe(card) {
    if (!card || !Me || typeof Me.save !== "function") return;
    if (!card.username && !card.displayName) return;
    Me.save({ username: card.username, displayName: card.displayName, avatarId: card.avatarId });
    paintViewer();
  }

  function submitSheet(event) {
    event.preventDefault();
    var who = me();
    var identifier = $("gdIdent").value.trim() || (who && who.username) || "";
    var password = $("gdPass").value;
    if (!identifier || !password) { sheetMessage(actWords("bad_request"), "bad"); return; }
    var submit = $("gdSheetSubmit");
    submit.disabled = true;
    sheetMessage("One moment…", "");
    var done = function () { submit.disabled = false; $("gdPass").value = ""; };

    if (demo) {
      done();
      if (sheetMode === "save") { state.saved = { already: false }; paintSave(); closeSheetOnto(".gd-saved"); }
      else sheetMessage("This is a sample: nothing is sent.", "");
      return;
    }
    if (sheetMode === "signin") {
      post(SIGNIN_URL, { action: "signin", identifier: identifier, password: password }).then(function (r) {
        done();
        if (r.body && r.body.ok && r.body.profile) { keepMe(r.body.profile); closeSheetOnto(".gd-person-me"); return; }
        sheetMessage(actWords(r.body && r.body.error), "bad");
      }, function () { done(); sheetMessage(actWords("server_error"), "bad"); });
      return;
    }
    var body = { action: sheetMode, token: token, identifier: identifier, password: password };
    if (sheetMode === "report") {
      var picked = document.querySelector('#gdReasons input[name="reason"]:checked');
      body.reason = picked ? picked.value : "other";
      body.note = $("gdNote").value.slice(0, 600);
    }
    post(GUIDE_URL, body).then(function (r) {
      done();
      var b = r.body || {};
      if (b.me) keepMe(b.me);
      if (b.ok === true) {
        if (sheetMode === "save") {
          state.saved = { already: b.already === true };
          paintSave();
          closeSheetOnto(".gd-saved");
        } else {
          sheetMessage("Thank you. It was sent.", "ok");
          $("gdSheetSubmit").hidden = true;
        }
        return;
      }
      sheetMessage(actWords(b.error), "bad");
    }, function () { done(); sheetMessage(actWords("server_error"), "bad"); });
  }

  // ── opening the guide ────────────────────────────────────────────────
  function showProblem(code) {
    var words = OPEN_WORDS[code] || OPEN_WORDS.unavailable;
    $("gdLoading").hidden = true;
    $("gdGuide").hidden = true;
    $("gdProblem").hidden = false;
    $("gdProblemTitle").textContent = words.title;
    $("gdProblemLine").textContent = words.line;
    $("gdRetry").hidden = code !== "unavailable" && code !== "rate_limited";
  }

  function show(payload) {
    state.guide = shapeGuide(payload.guide);
    state.author = shapeAuthor(payload.author);
    state.views = viewCount(payload.views);
    $("gdLoading").hidden = true;
    $("gdProblem").hidden = true;
    $("gdGuide").hidden = false;
    paintAuthor();
    paintCover();
    paintInside();
    paintTabs();
    paintView();
    paintFooter();
    paintViews();
  }

  function load() {
    $("gdLoading").hidden = false;
    $("gdProblem").hidden = true;
    if (demo) {
      var s = document.createElement("script");
      s.src = "./demo.js";
      s.onload = function () {
        var sample = window.MakullvenyGuideDemo;
        if (!sample) { showProblem("unavailable"); return; }
        // The sample has no maker ("Made with Makullveny"); ?demo=1&by=maple
        // shows one, to see "Made by @maple · with Makullveny" with no server.
        var by = /(?:^|[?&])by=([A-Za-z0-9_]{3,20})(?:&|$)/.exec(window.location.search);
        var author = by ? { name: by[1], username: by[1], avatar: { id: 3 }, profile: false } : {};
        show(Object.assign({}, sample, { author: author }));
      };
      s.onerror = function () { showProblem("unavailable"); };
      document.body.appendChild(s);
      return;
    }
    if (!token) { showProblem("missing"); return; }
    // A visitor nobody is signed in as is counted with the read itself. A
    // signed-in one reads first, and is counted after only if they are not
    // the guide's author, so the owner opening their own link never counts.
    var who = me();
    var viewer = viewerId();
    var ask = { token: token };
    if (viewer && !(who && who.username)) ask.viewer = viewer;
    post(GUIDE_URL, ask).then(function (r) {
      if (r.status === 200 && r.body && r.body.ok === true && r.body.guide && typeof r.body.guide === "object") {
        show(r.body);
        if (viewer && !ask.viewer && mayCount(who, state.author)) {
          post(GUIDE_URL, { token: token, viewer: viewer }).then(function (again) {
            if (again.status === 200 && again.body && again.body.ok === true) { state.views = viewCount(again.body.views); paintViews(); }
          }, function () {});
        }
      } else showProblem(openProblem(r.status, r.body));
    }, function () { showProblem("unavailable"); });
  }

  function start() {
    $("gdSheetForm").addEventListener("submit", submitSheet);
    $("gdSheetClose").addEventListener("click", closeSheet);
    $("gdRetry").addEventListener("click", load);
    $("gdTabs").addEventListener("keydown", tabKeys);
    paintViewer();
    load();
    window.addEventListener("hashchange", function () {
      if (demo) return;
      var next = tokenFromHash(window.location.hash);
      if (next !== token) window.location.reload();
    });
    window.addEventListener("storage", function () { paintViewer(); });
    window.addEventListener("makullveny-signout", function () { paintViewer(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
