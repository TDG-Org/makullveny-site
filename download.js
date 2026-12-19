/*
  Makullveny downloads.

  WHAT CHANGED, AND WHY IT MATTERS. This file used to clear #download-panel and
  build the whole download card from the releases feed. It does not any more.
  The download section is real HTML now -- a numbered trail through the install,
  with a working link to the releases page in every step-one button and the
  platform picker driven by radio inputs and a CSS sibling selector. All of it
  reads and switches with this script blocked.

  So this file only fills in what the markup CANNOT know on its own:

    - the direct URL of the file for the reader's own system
    - its name, its size, and the version they are about to get
    - which platform trail to open first
    - and, on a phone or a tablet, the right word for it: an iPhone is sent
      to the App Store first (the iPhone app went live on 2026-11-19); an
      Android phone or a tablet is told, truthfully, what Makullveny runs on

  Every one of those is an ENHANCEMENT of markup that already said something
  true. A blocked script costs the reader the file name; it never costs them
  the way in.

  Rules this file keeps:
    - one network call per page load, never a poll
    - a missing release (HTTP 404) is a normal state, not an error
    - never point a button at a file that is not in the release
    - never show updater plumbing (.blockmap, latest*.yml, the mac .zip)
*/
(function () {
  "use strict";

  var RELEASES_PAGE = "https://github.com/TDG-Org/makullveny-releases/releases";
  /* The iPhone app's App Store page. The same address is written into every
     App Store button in the HTML, so a blocked script loses nothing. */
  var APP_STORE_URL = "https://apps.apple.com/app/id6822058954";
  var LATEST_API = "https://api.github.com/repos/TDG-Org/makullveny-releases/releases/latest";
  var REQUEST_TIMEOUT_MS = 9000;

  /*
    THE LAST RELEASE THIS PAGE KNOWS, WRITTEN DOWN (owner, 2026-12-07: "it
    takes them to github ... make it easy"). The buttons used to become a
    direct file only after api.github.com answered, and that feed allows 60
    reads an hour per network: on a campus Wi-Fi it is often spent, the read
    fails, and the button stayed a link to the releases PAGE. So the page
    starts from this table (a direct file, at once, with no network), and the
    live feed only moves it forward when a newer release answers.

    Refresh it after a release: node tools/refresh-known-release.mjs
    (it rewrites what is between the two markers, nothing else).
  */
  /* KNOWN-RELEASE:BEGIN */
  var KNOWN_RELEASE = {
    tag_name: "v2.450.15",
    published_at: "2026-12-09T10:17:54Z",
    assets: [
      { name: "Makullveny-2.450.15-arm64.dmg", size: 540366130, browser_download_url: "https://github.com/TDG-Org/makullveny-releases/releases/download/v2.450.15/Makullveny-2.450.15-arm64.dmg" },
      { name: "Makullveny-2.450.15.AppImage", size: 529428471, browser_download_url: "https://github.com/TDG-Org/makullveny-releases/releases/download/v2.450.15/Makullveny-2.450.15.AppImage" },
      { name: "Makullveny-2.450.15.exe", size: 511425893, browser_download_url: "https://github.com/TDG-Org/makullveny-releases/releases/download/v2.450.15/Makullveny-2.450.15.exe" },
      { name: "Makullveny-Setup-2.450.15.exe", size: 511936812, browser_download_url: "https://github.com/TDG-Org/makullveny-releases/releases/download/v2.450.15/Makullveny-Setup-2.450.15.exe" }
    ]
  };
  /* KNOWN-RELEASE:END */

  /* Middle dot, built from its code point so this file stays plain ASCII. */
  var META_SEPARATOR = " " + String.fromCharCode(183) + " ";

  /* ---------------------------------------------------------------- data */

  /*
    electron-builder names its files from a template and the version, so the
    exact strings change every release. Match on shape, not on a remembered
    filename.

    The two Mac builds are told apart here rather than lumped together: the
    page offers Apple Silicon only (since 2026-10-13), and it can only keep
    that promise if an Intel file lands in a slot of its own.
  */
  function classifyAsset(name) {
    var lower = String(name || "").toLowerCase();

    if (!lower) {
      return null;
    }
    if (/\.blockmap$/.test(lower)) {
      return null;
    }
    if (/\.ya?ml$/.test(lower)) {
      return null;
    }
    if (/\.zip$/.test(lower)) {
      return null;
    }
    if (/\.exe$/.test(lower)) {
      return lower.indexOf("setup") === -1 ? "windowsPortable" : "windowsInstaller";
    }
    if (/\.dmg$/.test(lower)) {
      if (/arm64|aarch64|apple[-_.]?silicon/.test(lower)) {
        return "macosArm";
      }
      if (/x64|x86[-_]?64|intel/.test(lower)) {
        return "macosIntel";
      }
      return "macos";
    }
    if (/\.appimage$/.test(lower)) {
      return "linux";
    }
    return null;
  }

  function isSafeDownloadUrl(url) {
    return typeof url === "string" && url.indexOf("https://") === 0;
  }

  function groupAssets(assets) {
    var groups = {
      windowsInstaller: null,
      windowsPortable: null,
      macosArm: null,
      macosIntel: null,
      macos: null,
      linux: null
    };

    if (!assets || typeof assets.length !== "number") {
      return groups;
    }

    for (var i = 0; i < assets.length; i += 1) {
      var asset = assets[i];
      if (!asset || !isSafeDownloadUrl(asset.browser_download_url)) {
        continue;
      }
      var slot = classifyAsset(asset.name);
      if (slot && !groups[slot]) {
        groups[slot] = {
          slot: slot,
          name: String(asset.name),
          url: asset.browser_download_url,
          size: typeof asset.size === "number" ? asset.size : null
        };
      }
    }

    return groups;
  }

  /*
    A release that does not carry the exact build a button asked for is a
    normal thing -- an untagged .dmg instead of an arm64 one, a portable .exe
    in a release with no installer. Each slot names what it will accept
    instead, in order, before the button gives up and stays pointed at the
    releases page.
  */
  var FALLBACK = {
    windowsInstaller: ["windowsInstaller", "windowsPortable"],
    windowsPortable: ["windowsPortable", "windowsInstaller"],
    // APPLE SILICON ONLY (2026-10-13): the signed Mac build is arm64 and
    // there is no Intel one. An Intel .dmg in some old release must never be
    // what the Mac button hands out, so nothing falls back to it.
    macosArm: ["macosArm", "macos"],
    macosIntel: ["macosIntel"],
    macos: ["macos", "macosArm"],
    linux: ["linux"]
  };

  function resolveSlot(groups, slot) {
    var chain = FALLBACK[slot] || [slot];
    for (var i = 0; i < chain.length; i += 1) {
      if (groups[chain[i]]) {
        return groups[chain[i]];
      }
    }
    return null;
  }

  function detectPlatform(nav) {
    var agentData = nav && nav.userAgentData;
    var userAgent = (nav && typeof nav.userAgent === "string" ? nav.userAgent : "").toLowerCase();
    var touchPoints = nav && typeof nav.maxTouchPoints === "number" ? nav.maxTouchPoints : 0;
    var hinted = "";

    if (agentData && typeof agentData.platform === "string") {
      hinted = agentData.platform.toLowerCase();
    }

    if (hinted) {
      if (/android/.test(hinted)) {
        return agentData.mobile === true ? "android" : "tablet";
      }
      if (/iphone|ios/.test(hinted)) {
        return "iphone";
      }
      if (/ipad/.test(hinted)) {
        return "tablet";
      }
      if (agentData.mobile === true) {
        return "tablet";
      }
      if (/win/.test(hinted)) {
        return "windows";
      }
      if (/mac/.test(hinted)) {
        return "macos";
      }
      if (/linux/.test(hinted)) {
        return "linux";
      }
      return "unknown";
    }

    if (!userAgent) {
      return agentData && agentData.mobile === true ? "tablet" : "unknown";
    }
    /* The iPhone app is for iPhone only (TARGETED_DEVICE_FAMILY = 1), so an
       iPad is a tablet here, never an "iphone". */
    if (/iphone|ipod/.test(userAgent)) {
      return "iphone";
    }
    if (/ipad/.test(userAgent)) {
      return "tablet";
    }
    /* Android phones say "Mobile"; Android tablets leave it out. */
    if (/android/.test(userAgent)) {
      return /mobile/.test(userAgent) ? "android" : "tablet";
    }
    if (agentData && agentData.mobile === true) {
      return "tablet";
    }
    /* iPadOS reports a desktop Macintosh string; the touch points give it away. */
    if (/macintosh/.test(userAgent) && touchPoints > 1) {
      return "tablet";
    }
    if (/windows|win32|win64/.test(userAgent)) {
      return "windows";
    }
    if (/macintosh|mac os x/.test(userAgent)) {
      return "macos";
    }
    if (/cros/.test(userAgent)) {
      return "unknown";
    }
    if (/linux|x11|freebsd/.test(userAgent)) {
      return "linux";
    }
    return "unknown";
  }

  /* The picker's three trails, keyed the way the markup keys them. */
  var TRAIL_FOR = { windows: "win", macos: "mac", linux: "lin" };
  var TRAIL_NAME = { win: "Windows", mac: "macOS", lin: "Linux" };

  function formatSize(bytes) {
    if (typeof bytes !== "number" || !isFinite(bytes) || bytes <= 0) {
      return "";
    }
    var megabytes = bytes / (1024 * 1024);
    if (megabytes < 1) {
      return Math.max(1, Math.round(bytes / 1024)) + " KB";
    }
    return megabytes.toFixed(1) + " MB";
  }

  function formatDate(value) {
    if (typeof value !== "string" || !value) {
      return "";
    }
    var parsed = new Date(value);
    if (isNaN(parsed.getTime())) {
      return "";
    }
    try {
      return parsed.toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric"
      });
    } catch (error) {
      return parsed.toISOString().slice(0, 10);
    }
  }

  /* --------------------------------------------------------------- filling */

  function setText(root, selector, text) {
    var node = root.querySelector(selector);
    if (node) {
      node.textContent = text;
    }
  }

  /*
    The file name is drawn inside the illustration of the browser's download
    list and inside the SmartScreen App: line, because a reader comparing the
    picture to their own screen should be comparing the same string. Those are
    <text> nodes, so this is a text swap, not an image swap.
  */
  function nameTheShots(scope, fileName) {
    var shots = scope.querySelectorAll("[data-dl-shotfile]");
    for (var i = 0; i < shots.length; i += 1) {
      shots[i].textContent = fileName;
    }
  }

  function fillButton(button, groups, versionLabel) {
    var stop = button.closest ? button.closest(".dl-stop") : null;
    var scope = stop || button.parentNode;
    var asset = resolveSlot(groups, button.getAttribute("data-dl-slot"));

    if (!asset) {
      /* Leave the releases-page link exactly as the HTML shipped it. */
      button.classList.add("is-missing");
      setText(scope, "[data-dl-file]", "Not in the latest release");
      setText(scope, "[data-dl-size]", "");
      setText(scope, "[data-dl-ver]", versionLabel);
      return;
    }

    button.classList.remove("is-missing");
    button.setAttribute("href", asset.url);
    button.setAttribute("download", "");
    /* The markup opens the releases PAGE in a new tab, which is right for a
       page. For the file itself it is wrong: the browser jumps to a new tab
       while site.js opens the install guide on this one, behind it. A direct
       file downloads in place, so the reader stays where the guide is. */
    button.removeAttribute("target");
    setText(scope, "[data-dl-file]", asset.name);
    setText(scope, "[data-dl-size]", formatSize(asset.size));
    setText(scope, "[data-dl-ver]", versionLabel);

    var trail = button.closest ? button.closest(".dl-trail") : null;
    if (trail) {
      nameTheShots(trail, asset.name);
    }
  }

  /*
    THE SECOND BUILD IS OFFERED ONLY IF IT EXISTS. Releases do not all carry
    both: v1.20.3 shipped an Apple Silicon disk image and no Intel one. A line
    reading "Using an Intel Mac? Intel build" beside a release that has no
    Intel build is a promise this page cannot keep, so when the feed does not
    have it, the offer and its separator are taken away rather than left
    pointing hopefully at the releases page.
  */
  function fillAlternate(link, groups) {
    var asset = resolveSlot(groups, link.getAttribute("data-dl-alt"));
    var wrap = link.closest ? link.closest("[data-dl-altwrap]") : null;

    if (!asset) {
      if (wrap) {
        wrap.hidden = true;
        var separator = wrap.nextElementSibling;
        if (separator && separator.hasAttribute("data-dl-altsep")) {
          separator.hidden = true;
        }
      }
      return;
    }

    link.setAttribute("href", asset.url);
    link.setAttribute("download", "");
  }

  /*
    THE MAC BUILD IS SIGNED FROM THE FIRST RELEASE AFTER v2.94.2 (2026-10-13).
    The page went live before that release, so the page says what is true of
    the file it hands out: until the latest tag is newer than v2.94.2 it shows
    the old "blocked once -> Open Anyway" path (the fold opens), never the
    one-click promise. An unreadable tag counts as signed: every later build is.
  */
  var LAST_UNSIGNED_MAC = [2, 94, 2];
  function macBuildIsSigned(tag) {
    var match = /^v?(\d+)\.(\d+)\.(\d+)/i.exec(String(tag || "").trim());
    if (!match) return true;
    for (var i = 0; i < 3; i += 1) {
      var have = Number(match[i + 1]);
      if (have !== LAST_UNSIGNED_MAC[i]) return have > LAST_UNSIGNED_MAC[i];
    }
    return false;
  }
  function markMacSigning(tag) {
    if (typeof document === "undefined" || !document.documentElement) return;
    var signed = macBuildIsSigned(tag);
    document.documentElement.setAttribute("data-mac-signed", signed ? "true" : "false");
    if (!signed) {
      var folds = document.querySelectorAll("details.dl-before");
      for (var i = 0; i < folds.length; i += 1) folds[i].open = true;
    }
  }

  function applyRelease(root, release, groups) {
    var tag = release && typeof release.tag_name === "string" ? release.tag_name.trim() : "";
    markMacSigning(tag);
    var published = formatDate(release && release.published_at);
    var versionLabel = "";

    if (tag) {
      versionLabel = /^v/i.test(tag) ? tag.replace(/^v/i, "Version ") : "Version " + tag;
    }
    if (versionLabel && published) {
      versionLabel += META_SEPARATOR + published;
    }

    var buttons = root.querySelectorAll("[data-dl-get]");
    for (var i = 0; i < buttons.length; i += 1) {
      fillButton(buttons[i], groups, versionLabel);
    }

    var alts = root.querySelectorAll("[data-dl-alt]");
    for (var j = 0; j < alts.length; j += 1) {
      fillAlternate(alts[j], groups);
    }
  }

  /* Nothing published yet. Expected today, and not a failure. */
  function applyNoRelease(root) {
    var buttons = root.querySelectorAll("[data-dl-get]");
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].classList.add("is-missing");
      buttons[i].setAttribute("href", RELEASES_PAGE);
      var stop = buttons[i].closest ? buttons[i].closest(".dl-stop") : root;
      setText(stop, "[data-dl-file]", "No public build yet");
      setText(stop, "[data-dl-size]", "");
      setText(stop, "[data-dl-ver]", "Watching the releases page is the quietest way to hear");
    }
  }

  /*
    Open the trail that matches this computer. The markup ships with Windows
    checked, which is a guess; this makes it an observation.

    A phone or a tablet gets no trail opened for it. The section says on
    which family the reader is (data-dl-family, for the styles), and shows
    the one note written for it: an iPhone's says the App Store is the way
    in (the iPhone card is already first in the section); an Android
    phone's and a tablet's say what Makullveny runs on, and nothing more.
  */
  var NOTE_FOR = { iphone: "iphone", android: "android", tablet: "tablet" };

  function openTrailFor(root, family) {
    if (root.setAttribute) {
      root.setAttribute("data-dl-family", family);
    }
    if (NOTE_FOR[family]) {
      var note = root.querySelector('[data-dl-mobile="' + NOTE_FOR[family] + '"]');
      if (note) {
        note.hidden = false;
      }
      return;
    }

    var key = TRAIL_FOR[family];
    if (!key) {
      return;
    }

    /* On a computer the iPhone card folds to one row, so the computer's own
       steps are what the reader meets (owner, 2026-12-07). It ships open. */
    var phoneCard = root.querySelector("[data-dl-iphone]");
    if (phoneCard) {
      phoneCard.open = false;
    }

    var radio = root.querySelector('[data-dl-plat="' + key + '"]');
    if (radio && !radio.checked) {
      radio.checked = true;
    }

    var hint = root.querySelector("[data-dl-hint]");
    if (hint) {
      hint.textContent = "";
      hint.appendChild(document.createTextNode("We think you are on "));
      var strong = document.createElement("b");
      strong.textContent = TRAIL_NAME[key];
      hint.appendChild(strong);
      hint.appendChild(
        document.createTextNode(" " + String.fromCharCode(8212) + " press another if that is wrong.")
      );
      hint.hidden = false;
    }
  }

  /* ----------------------------------------------------------------- flow */

  /* "v2.328.4" -> [2, 328, 4]; anything unreadable -> null (never "older"). */
  function versionParts(tag) {
    var match = /^v?(\d+)\.(\d+)\.(\d+)/i.exec(typeof tag === "string" ? tag.trim() : "");
    return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
  }

  function olderThan(a, b) {
    if (!a || !b) {
      return false;
    }
    for (var i = 0; i < 3; i += 1) {
      if (a[i] !== b[i]) {
        return a[i] < b[i];
      }
    }
    return false;
  }

  function start(options) {
    var settings = options || {};
    var root = settings.root;

    if (!root || !root.querySelector) {
      return null;
    }

    var family = detectPlatform(settings.nav);
    openTrailFor(root, family);

    /* A direct file from the first moment: the release this page knows. The
       feed below replaces it only with a NEWER one. */
    var knownVersion = versionParts(KNOWN_RELEASE.tag_name);
    if (typeof root.querySelectorAll === "function") {
      applyRelease(root, KNOWN_RELEASE, groupAssets(KNOWN_RELEASE.assets));
    }

    var fetchImpl = settings.fetchImpl;
    if (typeof fetchImpl !== "function") {
      /* No fetch: the links the HTML shipped with are already correct. */
      return null;
    }

    var settled = false;
    var timer = null;

    function finish(apply) {
      if (settled) {
        return;
      }
      settled = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      apply();
    }

    /* The feed being unreadable leaves the markup alone, which already works. */
    function giveUp() {
      finish(function () {});
    }

    timer = setTimeout(
      giveUp,
      typeof settings.timeoutMs === "number" ? settings.timeoutMs : REQUEST_TIMEOUT_MS
    );

    return fetchImpl(LATEST_API, {
      headers: { Accept: "application/vnd.github+json" }
    })
      .then(function (response) {
        if (!response) {
          giveUp();
          return null;
        }
        if (response.status === 404) {
          /* No release in the feed. While this page knows one, its direct
             file stays; only a page that knows none says so. */
          if (knownVersion) {
            giveUp();
            return null;
          }
          finish(function () {
            applyNoRelease(root);
          });
          return null;
        }
        if (!response.ok) {
          giveUp();
          return null;
        }
        return response.json();
      })
      .then(function (data) {
        if (settled) {
          return;
        }
        if (!data || typeof data !== "object") {
          giveUp();
          return;
        }
        /* An older answer (a cached feed, a release taken back) never moves
           the buttons backwards from the release this page knows. */
        if (olderThan(versionParts(data.tag_name), knownVersion)) {
          giveUp();
          return;
        }
        finish(function () {
          applyRelease(root, data, groupAssets(data.assets));
        });
      })
      .catch(giveUp);
  }

  /*
    The hero's Download button names the reader's own system. The markup
    ships a neutral label, so a blocked script or an unrecognised system
    still reads correctly. On an iPhone the big button IS the App Store
    button (and the second App Store button beside it steps aside, so the
    hero never offers the same thing twice); an Android phone or a tablet
    is pointed at the download section, which says what Makullveny runs on.
  */
  var HERO_LABEL = {
    windows: "Download for Windows",
    macos: "Download for macOS",
    linux: "Download for Linux",
    iphone: "Download on the App Store",
    android: "Get it for your computer",
    tablet: "Get it for your computer"
  };

  function labelHero(doc, family) {
    var label = doc.querySelector("[data-dl-hero-label]");
    var text = HERO_LABEL[family];
    if (label && text) {
      label.textContent = text;
    }
    var hero = doc.querySelector("[data-dl-hero]");
    if (family !== "iphone") {
      /* A computer's Download lands on the computer's own steps, never on
         the iPhone card above them (owner, 2026-12-07). */
      if (hero && TRAIL_FOR[family]) {
        hero.setAttribute("href", "#download-computer");
      }
      return;
    }
    if (hero) {
      hero.setAttribute("href", APP_STORE_URL);
      hero.setAttribute("data-dl-hero-store", "");
    }
    var second = doc.querySelector("[data-dl-hero-appstore]");
    if (second) {
      second.hidden = true;
    }
  }

  /*
    LANDING ON THE BUTTON (2026-12-18). Every "Download" -- the bar's, the
    hero's, and ../#download from a page deeper in the site or from a room
    or an invite -- lands ON this reader's own download button, not on the
    section's heading: the App Store button on an iPhone (its card opened),
    the computer's own Download on Windows, macOS or Linux, and on an
    Android phone or a tablet the one note written for it. The button is
    scrolled to the middle of the screen and given focus, so a keyboard or a
    screen reader starts there too. Reduced motion jumps instead of gliding.
  */
  var LANDING_HASHES = { "#download": true, "#download-computer": true };

  function landingTarget(doc, family) {
    if (family === "iphone") {
      var card = doc.querySelector("[data-dl-iphone]");
      if (card) {
        card.open = true;
      }
      return doc.querySelector(".dl-iphone-go");
    }
    if (TRAIL_FOR[family]) {
      /* The trail showing: the reader's own, or the one they picked since. */
      var picked = doc.querySelector("input[data-dl-plat]:checked");
      var key = (picked && picked.getAttribute("data-dl-plat")) || TRAIL_FOR[family];
      return doc.querySelector('.dl-trail[data-plat="' + key + '"] [data-dl-get]');
    }
    return NOTE_FOR[family] ? doc.querySelector('[data-dl-mobile="' + NOTE_FOR[family] + '"]') : null;
  }

  function landOnDownload(doc, win, family, instant) {
    var target = landingTarget(doc, family);
    if (!target) {
      return null;
    }
    var still =
      instant === true ||
      Boolean(win && win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (typeof target.scrollIntoView === "function") {
      /* The page's own scroll-behavior is smooth, and "auto" obeys it, so a
         jump turns it off for the one call (older Safari has no "instant"). */
      var page = still && doc.documentElement && doc.documentElement.style;
      var before = page ? page.scrollBehavior : "";
      if (page) {
        page.scrollBehavior = "auto";
      }
      target.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
      if (page) {
        page.scrollBehavior = before;
      }
    }
    if (target.tagName !== "A" && !target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
    }
    if (typeof target.focus === "function") {
      target.focus({ preventScroll: true });
    }
    return target;
  }

  function wireLanding(doc, win, family) {
    doc.addEventListener("click", function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
      if (!link || !LANDING_HASHES[link.getAttribute("href")] || !landingTarget(doc, family)) {
        return;
      }
      event.preventDefault();
      if (win.history && typeof win.history.pushState === "function" && win.location.hash !== "#download") {
        win.history.pushState(null, "", "#download");
      }
      landOnDownload(doc, win, family, false);
    });
    if (!LANDING_HASHES[win.location.hash]) {
      return;
    }
    /* Arriving with #download (a deep page, a room, an invite): the browser
       has jumped to the section; settle on the button, then once more when
       the pictures above have loaded, unless the reader has moved by then. */
    var moved = false;
    var stop = function () {
      moved = true;
    };
    ["wheel", "touchstart", "keydown"].forEach(function (name) {
      win.addEventListener(name, stop, { passive: true, once: true });
    });
    var land = function () {
      if (!moved && LANDING_HASHES[win.location.hash]) {
        landOnDownload(doc, win, family, true);
      }
    };
    (win.requestAnimationFrame || win.setTimeout).call(win, land);
    /* Safari makes its own jump to #download after the load event, so the
       landing is made once more a moment after it (2026-12-18, measured:
       without it a Mac in Safari stopped at the section's heading). */
    var settle = function () {
      land();
      if (typeof win.setTimeout === "function") {
        win.setTimeout(land, 400);
      }
    };
    if (doc.readyState !== "complete") {
      win.addEventListener("load", settle, { once: true });
    } else {
      settle();
    }
  }

  function boot() {
    labelHero(document, detectPlatform(typeof navigator === "undefined" ? null : navigator));
    if (typeof window !== "undefined") {
      wireLanding(document, window, detectPlatform(typeof navigator === "undefined" ? null : navigator));
    }
    var root = document.getElementById("download");
    if (!root) {
      return;
    }
    start({
      root: root,
      nav: typeof navigator === "undefined" ? null : navigator,
      fetchImpl:
        typeof window !== "undefined" && typeof window.fetch === "function"
          ? window.fetch.bind(window)
          : null
    });
  }

  if (typeof document !== "undefined" && typeof window !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  }

  if (typeof module === "object" && module && module.exports) {
    module.exports = {
      RELEASES_PAGE: RELEASES_PAGE,
      APP_STORE_URL: APP_STORE_URL,
      openTrailFor: openTrailFor,
      LATEST_API: LATEST_API,
      KNOWN_RELEASE: KNOWN_RELEASE,
      classifyAsset: classifyAsset,
      groupAssets: groupAssets,
      resolveSlot: resolveSlot,
      macBuildIsSigned: macBuildIsSigned,
      detectPlatform: detectPlatform,
      labelHero: labelHero,
      landingTarget: landingTarget,
      landOnDownload: landOnDownload,
      wireLanding: wireLanding,
      formatSize: formatSize,
      formatDate: formatDate,
      start: start
    };
  }
})();
