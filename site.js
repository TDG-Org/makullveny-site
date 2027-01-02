// Everything on this site that moves.
//
// The pages were designed on a canvas where a DCLogic class held this
// behaviour and re-rendered from state. A plain browser has no such thing, so
// the same six jobs are done here directly, against the markup
// tools/build-site.mjs emits. One file, one listener per job, and every one of
// them a no-op on a page that does not contain its markup -- so the same
// script is safe on all three pages.
//
//   1. the hero rotator, and the caption that changes with it
//   2. the lightbox over any screenshot
//   3. the parallax bands, and the lamplight that follows the pointer
//   4. the reveals, which wait until you have scrolled to them
//   5. the top bar's ground, which fades in once the page moves
//   6. the download controls, which light the first-launch panel
//   7. the home mark: the cross that turns into a sword and says Jesus Loves You
//
// Nothing here is required to READ the page: with this file blocked every
// picture, every word and every link still works, the reveals simply play on
// load, and the bar keeps its ground.

(function () {
  "use strict";

  var reduce =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canHover = !window.matchMedia || window.matchMedia("(hover: hover)").matches;

  // ── dragging the window's edge ────────────────────────────────────────────
  // Every step of a resize makes the browser lay out, style and paint the whole
  // page again, and most of it is off the screen (the owner, 2027-01-02: "when
  // I'm changing the size of the windows, it's so laggy"). So while the edge
  // moves, the parts far from the window are left alone (bless.css, .is-far):
  // they keep the height they had, and are laid out once when the hand stops.
  // Nothing is ever hidden that could be seen: a part is far only when it is
  // outside the window.
  (function () {
    if (!("IntersectionObserver" in window) || !window.CSS || !CSS.supports("content-visibility", "hidden")) return;
    var all = [].slice.call(document.querySelectorAll("body section, body main, body footer"));
    var parts = all.filter(function (el) {
      return !el.closest("dialog, [data-grow]") && !all.some(function (o) { return o !== el && el.contains(o); });
    });
    // the Selah scene's height is the page's, so only what it holds is left out
    var pin = document.querySelector("[data-grow] .glade-pin");
    if (pin) parts.push(pin);
    if (!parts.length) return;
    var root = document.documentElement;
    var timer = 0;
    var width = window.innerWidth;
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle("is-far", !e.isIntersecting); });
    }, { rootMargin: "4%" });
    parts.forEach(function (el) { el.classList.add("is-part"); seen.observe(el); });

    // What the reader has in front of them stays in front of them: the parts
    // above get taller as the window gets narrower, and would push it away.
    var hold = null;
    function look() {
      var el = null;
      // words first: a picture or a whole part says less about the place
      [0.2, 0.5, 0.8].some(function (x) {
        return [0.35, 0.5, 0.25].some(function (y) {
          var at = document.elementFromPoint(window.innerWidth * x, window.innerHeight * y);
          if (!at || at.closest(".topbar, dialog, .lightbox")) return false;
          var got = at.closest("[data-grow]") || at.closest("h1, h2, h3, p, li, label, figure, img, video");
          el = el || got || at.closest("section, main");
          if (got) el = got;
          return Boolean(got);
        });
      });
      hold = el && window.scrollY > 40 ? { el: el, top: el.getBoundingClientRect().top } : null;
    }
    function keep() {
      if (!hold || !hold.el.isConnected) return;
      var off = hold.el.getBoundingClientRect().top - hold.top;
      if (Math.abs(off) > 1) window.scrollBy({ top: off, behavior: "instant" });
    }
    var still = 0;
    window.addEventListener("scroll", function () {
      if (timer) return;
      clearTimeout(still);
      still = setTimeout(look, 120);
    }, { passive: true });
    window.addEventListener("resize", function () {
      // a phone's address bar sliding away changes the height only
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      if (!timer) root.classList.add("is-resizing");
      clearTimeout(timer);
      timer = setTimeout(function () {
        timer = 0;
        root.classList.remove("is-resizing");
        keep();
        look();
      }, 160);
      keep();
    });
  })();

  // ── everything that opens, opens smoothly ─────────────────────────────────
  // A fold (<details>) grows and shrinks between its two real heights, and can
  // be turned round halfway. A picker (tabs, flowers, tools, systems) glides to
  // the height of what was picked, its labels slide to their new places, and
  // the label under the finger stays under the finger. Without this script, or
  // with reduced motion, they are the browser's own and simply switch.
  var GLIDE = "cubic-bezier(.32,.72,0,1)";
  function glideMs(px) { return Math.round(Math.min(520, 240 + Math.abs(px) * 0.22)); }

  (function () {
    var opened = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (opened && opened.tagName === "DETAILS") opened.open = true;
    if (reduce || !Element.prototype.animate) return;

    document.addEventListener("click", function (e) {
      var sum = e.target.closest && e.target.closest("summary");
      if (!sum || e.defaultPrevented || e.target.closest("a, button")) return;
      var fold = sum.parentElement;
      if (!fold || fold.tagName !== "DETAILS") return;
      e.preventDefault();
      glideFold(fold, !fold.open || fold.classList.contains("is-closing"));
    });

    function glideFold(fold, open) {
      // the browser would move the page to follow what is under the fold
      document.documentElement.style.overflowAnchor = document.body.style.overflowAnchor = "none";
      var place = window.scrollY;
      var from = fold.getBoundingClientRect().height;
      var body = [].slice.call(fold.children).filter(function (c) { return c.tagName !== "SUMMARY"; });
      if (fold.glide) fold.glide.cancel();
      fold.classList.remove("is-closing");
      fold.open = open;
      var to = fold.getBoundingClientRect().height;
      if (!open) { fold.open = true; fold.classList.add("is-closing"); }
      if (fold.offsetHeight && window.scrollY !== place) window.scrollTo({ top: place, behavior: "instant" });
      var ms = glideMs(to - from);
      fold.style.overflow = "clip";
      fold.style.boxSizing = "border-box";
      var run = fold.glide = fold.animate({ height: [from + "px", to + "px"] }, { duration: ms, easing: GLIDE });
      body.forEach(function (c) {
        c.animate(open ? { opacity: [0, 1] } : { opacity: [1, 0] },
          { duration: open ? ms : ms * 0.6, easing: "ease-out", fill: open ? "none" : "forwards", id: "glide" });
      });
      run.onfinish = function () {
        if (!open) fold.open = false;
        fold.classList.remove("is-closing");
        fold.style.overflow = fold.style.boxSizing = "";
        document.documentElement.style.overflowAnchor = document.body.style.overflowAnchor = "";
        body.forEach(function (c) {
          c.getAnimations().forEach(function (a) { if (a.id === "glide") a.cancel(); });
        });
        fold.glide = null;
      };
    }
    window.glideFold = glideFold;
  })();

  (function () {
    var boxes = [].slice.call(document.querySelectorAll(".tabs, .garden, .daynight, .bench, .dl-plat"));
    boxes.forEach(function (box) {
      var radios = [].slice.call(box.querySelectorAll("input[type=radio]"));
      var labels = [].slice.call(box.querySelectorAll("label"));
      var was = null;

      // the pictures behind a label are fetched when the pointer reaches it
      function fetchFor(e) {
        var label = e.target.closest && e.target.closest("label");
        var panel = label && label.nextElementSibling;
        if (!panel || panel.tagName === "INPUT" || panel.tagName === "LABEL") return;
        [].forEach.call(panel.querySelectorAll("img[loading=lazy]"), function (img) { img.loading = "eager"; });
      }
      box.addEventListener("pointerover", fetchFor);
      box.addEventListener("focusin", function (e) {
        if (e.target.id) fetchFor({ target: box.querySelector('label[for="' + e.target.id + '"]') || box });
      });
      if (reduce || !box.animate) return;

      function look() {
        was = { h: box.getBoundingClientRect().height, tops: labels.map(function (l) { return l.getBoundingClientRect().top; }) };
      }
      box.addEventListener("click", function (e) { if (e.target.closest("label")) look(); }, true);
      box.addEventListener("keydown", look, true);
      box.addEventListener("change", function (e) {
        if (!was || radios.indexOf(e.target) < 0) return;
        var then = was;
        was = null;
        labels.concat(box).forEach(function (el) { if (el.glide) { el.glide.cancel(); el.glide = null; } });
        var mine = labels.findIndex(function (l) { return l.htmlFor === e.target.id; });
        var tops = labels.map(function (l) { return l.getBoundingClientRect().top; });
        // a panel above closed: keep the pressed label where the finger is
        var slip = mine < 0 ? 0 : tops[mine] - then.tops[mine];
        if (Math.abs(slip) > 1) {
          window.scrollBy({ top: slip, behavior: "instant" });
          tops = labels.map(function (l) { return l.getBoundingClientRect().top; });
        }
        var now = box.getBoundingClientRect().height;
        var ms = glideMs(now - then.h);
        labels.forEach(function (l, k) {
          var off = then.tops[k] - tops[k];
          if (Math.abs(off) > 1) l.glide = l.animate({ translate: ["0 " + off + "px", "0 0"] }, { duration: ms, easing: GLIDE });
        });
        if (Math.abs(now - then.h) > 1) {
          // what does not fit yet is clipped below, its shadows at the sides are not
          box.glide = box.animate({ height: [then.h + "px", now + "px"], clipPath: ["inset(-60px -60px 0 -60px)", "inset(-60px -60px 0 -60px)"] }, { duration: ms, easing: GLIDE });
        }
        [].forEach.call(box.querySelectorAll(".panel, .dl-trail"), function (p) {
          if (p.offsetParent) p.animate({ opacity: [0, 1], translate: ["0 10px", "0 0"] }, { duration: 320, easing: GLIDE });
        });
      });
    });
  })();

  // The hero's headline is ONE sentence, agreed with the owner on 2026-12-18:
  // "Every hour you focus grows your own cozy world. Bring your friends." It
  // used to be swapped at load for one of six older lines; it is not any more,
  // so the page, its search title and its share card all say the same thing.

  // ── 1. the rotator ────────────────────────────────────────────────────────
  // Every slide, caption, dot and window title shares ONE index, so the picture
  // and the words about it can never disagree. Add a slide in design/Main.dc.html
  // and you must add a title here AND in build-site.mjs, or the new picture
  // borrows an older one's name. Six seconds, and a dot takes over when pressed.
  (function () {
    var stage = document.querySelector(".rotator");
    if (!stage) return;
    var slides = [].slice.call(stage.querySelectorAll(".rot"));
    var caps = [].slice.call(document.querySelectorAll(".rc"));
    var dots = [].slice.call(document.querySelectorAll(".rot-dot"));
    var title = document.querySelector(".win-title");
    var TITLES = [
      "Selah: Study Grounds · golden hour",
      "Makullveny — Today",
      "Study Hall — Plan",
      "Classes — Calendar",
      "Makullveny — Friends",
      "Selah — Your collection",
      "Selah: Study Grounds · night",
      "Import Desk — Connect a calendar"
    ];
    var i = 0;
    var timer;

    // The page ships only the first picture. The rest are named in data-src and
    // fetched one ahead of the reader; a slide is turned to once it can be
    // drawn, so a slow line never shows an empty window.
    function fetchSlide(n) {
      var el = slides[((n % slides.length) + slides.length) % slides.length];
      if (el.hasAttribute("data-srcset")) {
        el.srcset = el.getAttribute("data-srcset");
        el.removeAttribute("data-srcset");
      }
      if (el.hasAttribute("data-src")) {
        el.src = el.getAttribute("data-src");
        el.removeAttribute("data-src");
      }
      return el;
    }
    var asked = 0;
    function show(n) {
      var el = fetchSlide(n);
      var turn = ++asked;
      var go = function () {
        if (turn !== asked) return;
        paint(n);
      };
      if (el.complete || !el.decode) go();
      else el.decode().then(go, go);
    }
    function paint(n) {
      i = ((n % slides.length) + slides.length) % slides.length;
      slides.forEach(function (el, k) {
        el.style.opacity = k === i ? "1" : "0";
        // marks the slide the lightbox should open: the stacked slides all
        // receive the click regardless of which one is showing.
        if (k === i) el.setAttribute("data-current", "");
        else el.removeAttribute("data-current");
        el.tabIndex = k === i ? 0 : -1;
      });
      caps.forEach(function (el, k) {
        el.style.opacity = k === i ? "1" : "0";
      });
      dots.forEach(function (el, k) {
        el.setAttribute("data-on", k === i ? "true" : "false");
      });
      if (title) title.textContent = TITLES[i] || "";
    }
    // It holds still while it is being looked at closely (a pointer on it, the
    // keyboard in it) and while it is off the screen or in a hidden tab.
    var held = false;
    var away = false;
    function start() {
      clearInterval(timer);
      if (reduce) return;
      timer = setInterval(function () {
        if (!held && !away && !document.hidden) show(i + 1);
      }, 6000);
    }
    var frame = stage.closest(".stage") || stage;
    frame.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") held = true; });
    frame.addEventListener("pointerleave", function () { held = false; });
    frame.addEventListener("focusin", function () { held = true; });
    frame.addEventListener("focusout", function () { held = false; });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        away = !entries[entries.length - 1].isIntersecting;
      }).observe(frame);
    }
    dots.forEach(function (el, k) {
      el.addEventListener("click", function () {
        show(k);
        start();
      });
    });
    // The arrows step one either way, and restart the clock like a dot does,
    // so a reader looking at a slide is not moved on the instant they arrive.
    [].slice.call(document.querySelectorAll("[data-rot-step]")).forEach(function (el) {
      el.addEventListener("click", function () {
        show(i + (Number(el.getAttribute("data-rot-step")) || 1));
        if (!reduce) start();
      });
    });
    // A sideways swipe on a touch screen does the same. Mostly-horizontal and
    // at least 40px, so a vertical scroll that starts on the picture still
    // scrolls, and a tap still opens the lightbox.
    var x0 = null;
    var y0 = null;
    stage.addEventListener("touchstart", function (e) {
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
    }, { passive: true });
    stage.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      var dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      show(i + (dx < 0 ? 1 : -1));
      if (!reduce) start();
    }, { passive: true });
    paint(0);
    start();
    // the next picture, once the page itself has everything it needs
    if (document.readyState === "complete") fetchSlide(1);
    else window.addEventListener("load", function () { fetchSlide(1); });
  })();

  // ── 1b. the Lock In loop ──────────────────────────────────────────────────
  // A muted <video> in place of a 2.9 MB GIF. Under reduced motion it holds
  // still on its poster; otherwise it only plays while it is on screen.
  (function () {
    var videos = [].slice.call(document.querySelectorAll("video[data-motion-video]"));
    if (!videos.length) return;
    videos.forEach(function (v) {
      if (reduce) {
        v.removeAttribute("autoplay");
        v.pause();
      }
    });
    if (reduce || !("IntersectionObserver" in window)) return;
    var watch = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { var p = e.target.play(); if (p && p.catch) p.catch(function () {}); }
        else e.target.pause();
      });
    }, { threshold: 0.15 });
    videos.forEach(function (v) { watch.observe(v); });
  })();

  // ── 2. the lightbox ───────────────────────────────────────────────────────
  // Every screenshot on the site opens full size on a shaded ground. One
  // delegated listener rather than a handler per image, so it also covers the
  // theme panels that are swapped in and out.
  (function () {
    var box = document.querySelector(".lightbox");
    if (!box) return;
    var shot = box.querySelector("img");
    var shut = box.querySelector(".lightbox-close");
    var OPENS = ".win img, .ill img, .room img, .peek img, .opens img, .phone img";
    var from = null;
    box.setAttribute("aria-modal", "true");
    // The keyboard opens them too: each is a tab stop that says it is a button.
    // In the rotator only the slide on show is one (paint, above).
    [].forEach.call(document.querySelectorAll(OPENS), function (img) {
      if (!img.alt || img.closest("a, button, label, [aria-hidden='true']")) return;
      img.setAttribute("role", "button");
      img.setAttribute("aria-haspopup", "dialog");
      img.setAttribute("data-opens", "");
      if (!img.closest(".rotator")) img.tabIndex = 0;
    });
    // The markup ships the <img> with `hidden` on it so a script-less page never
    // flashes a broken-image icon. Once we take over, the box's own `hidden` is
    // what shows and hides the overlay -- so the image must be un-hidden when we
    // open, or the ground shades in over a picture that is still display:none.
    // It leaves as softly as it came.
    var turn = 0;
    function close(now) {
      if (now !== true && !reduce && box.animate && !box.hidden) {
        var mine = ++turn;
        var out = { duration: 190, easing: "ease-in", fill: "forwards" };
        box.leaving = [box.animate({ opacity: [1, 0] }, out), shot.animate({ transform: ["none", "scale(.97)"] }, out)];
        box.style.pointerEvents = "none";
        box.leaving[0].onfinish = function () { if (mine === turn) close(true); };
        return;
      }
      (box.leaving || []).forEach(function (a) { a.cancel(); });
      box.leaving = null;
      box.style.pointerEvents = "";
      box.hidden = true;
      shot.hidden = true;
      shot.removeAttribute("src");
      // the keyboard goes back to the picture it came from
      if (from) from.focus({ preventScroll: true });
      from = null;
    }
    function open(img) {
      turn += 1;
      if (box.leaving) close(true);
      // The copy the page already has is there at once, at the size the original
      // will be; the original takes its place when it has arrived.
      var full = img.src || img.currentSrc;
      var w = +img.getAttribute("width") || img.naturalWidth;
      var h = +img.getAttribute("height") || img.naturalHeight;
      shot.style.aspectRatio = w + " / " + h;
      shot.style.height = "auto";
      shot.style.width = "min(100%, " + w + "px, calc((100vh - 88px) * " + (w / h).toFixed(4) + "))";
      shot.src = img.currentSrc || full;
      if (shot.src !== full) {
        var big = new Image();
        var here = turn;
        big.src = full;
        big.decode().then(function () { if (here === turn && !box.hidden) shot.src = full; }, function () {});
      }
      shot.alt = img.alt || "";
      shot.hidden = false;
      box.hidden = false;
      if (shut) shut.focus({ preventScroll: true });
    }
    close(true);
    document.addEventListener("click", function (e) {
      if (box.contains(e.target)) {
        close();
        return;
      }
      var img =
        e.target.closest && e.target.closest(OPENS);
      if (!img) return;
      // The rotator stacks all five slides on top of each other and only moves
      // opacity, so a click always lands on the last one in the DOM regardless
      // of which is showing. Redirect to the slide the rotator marked current.
      var rotator = img.closest(".rotator");
      if (rotator) {
        img = rotator.querySelector(".rot[data-current]") || img;
      }
      e.preventDefault();
      open(img);
    });
    document.addEventListener("keydown", function (e) {
      if (!box.hidden) {
        if (e.key === "Escape") close();
        // Close is the only control in there, so Tab has nowhere else to go
        else if (e.key === "Tab") e.preventDefault();
        return;
      }
      if (e.key !== "Enter" && e.key !== " ") return;
      if (!e.target.hasAttribute || !e.target.hasAttribute("data-opens")) return;
      e.preventDefault();
      open(e.target);
      from = e.target;
    });
  })();

  // ── ambient motion rests when nobody can see it ───────────────────────────
  // The drifting art runs forever, and off the screen it still costs a frame's
  // work and a laptop's battery. A section marked data-ambient (or the download scene) gets .is-away
  // while it is out of view, and the CSS pauses everything inside it.
  (function () {
    var parts = document.querySelectorAll("[data-ambient], .download");
    if (!parts.length || !("IntersectionObserver" in window)) return;
    var watch = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        e.target.classList.toggle("is-away", !e.isIntersecting);
      });
    }, { rootMargin: "120px" });
    [].forEach.call(parts, function (el) { watch.observe(el); });
  })();

  // ── the clearing that grows ───────────────────────────────────────────────
  // The scene is held while the page scrolls past it, and the scroll itself
  // moves it: the camera draws back, the building gets bigger, the flowers come
  // up, the bars fill and night falls. Every one of those is an animation of
  // transform or opacity whose clock is the scroll position (a ViewTimeline),
  // so the browser plays it beside the scroll itself, off the main thread: it
  // can not lag, and up is down played backwards. It used to chase the finger
  // from a frame loop that repainted the whole scene for each step of the
  // night (the owner, 2027-01-02: "a little choppy ... flawless and flowing").
  // A browser without ViewTimeline gets the same animations, held still and set
  // to the place the page is at. Only the words and which building stands are
  // timed, because half a house is nothing to stop on.
  (function () {
    var scene = document.querySelector("[data-grow]");
    if (!scene || !("IntersectionObserver" in window) || !scene.animate) return;
    var pin = scene.querySelector(".glade-pin");
    var world = scene.querySelector(".glade-world");
    var home = scene.querySelector(".glade-home");
    var night = scene.querySelector(".glade-night");
    var dusk = scene.querySelector(".glade-dusk");
    if (!pin || !world || !home || !night || !dusk) return;
    var libs = [].slice.call(home.querySelectorAll(".glade-lib"));
    var flowers = [].slice.call(scene.querySelectorAll(".glade-flower"));
    var buttons = [].slice.call(scene.querySelectorAll("[data-grow-to]"));
    var portrait = window.matchMedia("(max-aspect-ratio: 1/1)");
    var STARTS = [0, 0.24, 0.5, 0.75, 1];      // where each of the four parts begins
    var REST = [0, 0.37, 0.62, 0.95];          // where its button takes you
    var NIGHT = [0.66, 0.92];                  // full size and every flower up by the first
    var ready = { 1: true };
    var step = 0, shown = 0, p = 0, frame = 0, near = false;

    function clamp(n) { return n < 0 ? 0 : n > 1 ? 1 : n; }
    function ease(n) { n = clamp(n); return n * n * (3 - 2 * n); }
    // a curve, as keyframes: `n` straight pieces between two places of the scroll
    function curve(from, to, n, frameAt) {
      var out = from > 0 ? [Object.assign(frameAt(0), { offset: 0 })] : [];
      for (var k = 0; k <= n; k++) out.push(Object.assign(frameAt(k / n), { offset: from + (to - from) * k / n }));
      if (to < 1) out.push(Object.assign(frameAt(1), { offset: 1 }));
      return out;
    }

    var timeline = null;
    if (!reduce && "ViewTimeline" in window) {
      try { timeline = new window.ViewTimeline({ subject: scene, axis: "block" }); } catch (e) { timeline = null; }
    }
    var held = [];                              // without a timeline: set by hand
    function play(el, frames, bar) {
      var how = { fill: "both", easing: "linear" };
      if (timeline) {
        how.timeline = timeline;
        how.rangeStart = "contain 0%";
        how.rangeEnd = "contain 100%";
        return el.animate(frames, how);
      }
      how.duration = 1000;
      var a = el.animate(frames, how);
      a.pause();
      a.currentTime = (reduce && !bar ? REST[Math.max(0, step - 1)] : p) * 1000;
      held.push({ a: a, bar: !!bar });
      return a;
    }

    // the camera leaves and arrives at rest, so nothing jerks where the scene
    // is caught or let go, whichever way the page is going
    var camera = null;
    function aim() {
      if (reduce) return;
      var far = portrait.matches ? 0.2 : 0.28;
      if (camera) {
        camera.cancel();
        held = held.filter(function (h) { return h.a !== camera; });
      }
      camera = play(world, curve(0, 1, 24, function (k) {
        return { transform: "scale(" + (1 + far * (1 + Math.cos(Math.PI * k)) / 2).toFixed(5) + ")" };
      }));
    }

    function where() {
      var r = scene.getBoundingClientRect(), way = r.height - pin.offsetHeight;
      return way > 0 ? clamp(-r.top / way) : 0;
    }
    function draw() {
      var now = 1;
      while (now < 4 && p >= STARTS[now]) now++;
      var stage = Math.min(now, 3);
      while (stage > 1 && !ready[stage]) stage--;
      if (stage !== shown) {
        home.classList.toggle("is-back", stage < shown);
        libs.forEach(function (img) { img.classList.toggle("is-on", +img.getAttribute("data-stage") === stage); });
        shown = stage;
      }
      if (now !== step) {
        step = now;
        scene.setAttribute("data-step", String(now));
        buttons.forEach(function (b, k) {
          if (k + 1 === now) b.setAttribute("aria-current", "step");
          else b.removeAttribute("aria-current");
        });
      }
      held.forEach(function (h) { h.a.currentTime = (reduce && !h.bar ? REST[now - 1] : p) * 1000; });
    }
    function run() {
      if (!near || frame) return;
      frame = window.requestAnimationFrame(function () { frame = 0; p = where(); draw(); });
    }

    // the later stages, their flowers and the night: fetched at the first
    // scroll, so they are ready before the reader reaches them and cost
    // nothing to a reader who never moves. Each is decoded before it is used:
    // until then the scene keeps the building, and the hour, it has.
    function wake() {
      window.removeEventListener("scroll", wake);
      [].forEach.call(scene.querySelectorAll("[data-srcset]"), function (el) {
        el.srcset = el.getAttribute("data-srcset");
        el.removeAttribute("data-srcset");
      });
      [].forEach.call(scene.querySelectorAll("[data-src]"), function (el) {
        el.src = el.getAttribute("data-src");
        el.removeAttribute("data-src");
      });
      libs.concat(night).forEach(function (img) {
        var key = img === night ? "night" : img.getAttribute("data-stage");
        if (ready[key]) return;
        function done() {
          if (!img.naturalWidth || ready[key]) return;
          ready[key] = true;
          if (key === "night") [night, dusk].forEach(function (el) {
            play(el, curve(NIGHT[0], NIGHT[1], 16, function (k) { return { opacity: ease(k).toFixed(4) }; }));
          });
          run();
        }
        if (img.decode) img.decode().then(done, function () { if (img.complete) done(); else img.onload = done; });
        else if (img.complete) done(); else img.onload = done;
      });
    }
    window.addEventListener("scroll", wake, { passive: true });

    scene.classList.add("is-live");             // first: it gives the scene its height
    p = where();
    draw();
    aim();
    if (portrait.addEventListener) portrait.addEventListener("change", aim);
    play(home, curve(0, NIGHT[0], 20, function (k) { return { transform: "scale(" + (0.54 + 0.46 * ease(k)).toFixed(5) + ")" }; }));
    flowers.forEach(function (f) {
      var at = +f.getAttribute("data-at");
      if (at > 0) play(f, curve(at, at + 0.07, 8, function (k) { return { transform: "scale(" + (1 - Math.pow(1 - k, 2)).toFixed(4) + ")" }; }));
    });
    buttons.forEach(function (b, k) {
      play(b.querySelector("i"), curve(STARTS[k], STARTS[k + 1], 1, function (n) { return { transform: "scaleX(" + (k ? n : Math.max(0.06, n)) + ")" }; }), true);
    });

    new IntersectionObserver(function (entries) {
      var now = entries[entries.length - 1].isIntersecting;
      if (now === near) return;
      near = now;
      if (near) {
        window.addEventListener("scroll", run, { passive: true });
        window.addEventListener("resize", run);
        if (where() > 0) wake();                // arrived by a link, past the start
        run();
      } else {
        window.removeEventListener("scroll", run);
        window.removeEventListener("resize", run);
        p = where();                            // a fast flick past it still ends at its end
        draw();
      }
    }, { rootMargin: "300px" }).observe(scene);
    buttons.forEach(function (b, k) {
      b.addEventListener("click", function () {
        var r = scene.getBoundingClientRect();
        window.scrollTo({ top: window.scrollY + r.top + REST[k] * (r.height - pin.offsetHeight) + 1, behavior: reduce ? "auto" : "smooth" });
      });
    });
  })();

  // ── 5. the top bar ────────────────────────────────────────────────────────
  // Its ground is legibility, not decoration, so this runs whatever the motion
  // setting is. At the very top of the page there is nothing behind the links;
  // the moment it moves, a brown fade comes in under them.
  (function () {
    var bar = document.querySelector(".topbar");
    if (!bar) return;
    function stick() {
      bar.classList.toggle("is-stuck", window.scrollY > 8);
    }
    window.addEventListener("scroll", stick, { passive: true });
    stick();
  })();

  // ── the phone menu ─────────────────────────────────────────────────────────
  // A menu button toggles `.nav-open` on .topbar; the CSS turns the nav from a
  // horizontal row into a drawer under the bar only below its own breakpoint.
  // This has to work with no regard for reduced motion -- it is how a phone
  // reaches the rest of the page, not decoration -- so it runs unconditionally.
  (function () {
    var bar = document.querySelector(".topbar");
    var toggle = bar && bar.querySelector(".nav-toggle");
    var nav = bar && bar.querySelector("nav");
    if (!bar || !toggle || !nav) return;
    function setOpen(open) {
      bar.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    }
    toggle.addEventListener("click", function () {
      setOpen(!bar.classList.contains("nav-open"));
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") setOpen(false);
    });
    document.addEventListener("click", function (e) {
      if (bar.classList.contains("nav-open") && !bar.contains(e.target)) setOpen(false);
    });
    // A drawer left open while resizing past the breakpoint would otherwise
    // stay stuck open (or invisibly "open") once the CSS drops the drawer rules.
    // 980 is where the CSS swaps the drawer back for the horizontal row.
    window.addEventListener("resize", function () {
      if (window.innerWidth > 980) setOpen(false);
    });
  })();

  // ── 7. the home mark ──────────────────────────────────────────────────────
  // Press the Home button and the cross at the end of the brand turns into a
  // sword and a sparkle writes "Jesus Loves You" — the TDG site's own
  // flourish, the same one, so pressing Home here and there cannot be told
  // apart. Its look and its clock are bless.css, copied byte for byte from
  // TDG-Site's src/components/Nav.css; this is the part that plays Nav.tsx,
  // written again for a page with no React. The reasons behind each step are
  // in Nav.tsx on the TDG side, and they hold here unchanged:
  //
  //   - THE SWORD NOW, THE WORDS A BEAT LATER. The press mounts only the
  //     sword (a dozen pieces), the words 150ms later and the glitter at
  //     320ms, so the press itself is cheap and the heavy mounts land while
  //     the sword is already turning on the compositor.
  //   - ONE CLOCK. Everything is started on the sword's own start time
  //     (`joinClock`), so a late mount lands in step, never behind.
  //   - ALL READS, THEN ALL WRITES, and each letter's timing is measured once
  //     and kept, so later presses mount with their timing already on.
  //   - THE ROOM IS MEASURED. Beside the link row the row dims for the words
  //     if they would have to shrink below reading size; beside the menu
  //     button the words shrink instead, because that is a control.
  //
  // The subpages link home with a whole page load, which would cut a
  // flourish off after a frame. So there the press only leaves a note for the
  // front page, and the flourish plays when home arrives: the button does the
  // same thing from every page — takes you home and says it there.
  (function () {
    var brand = document.querySelector(".topbar .brand");
    var wrap = brand && brand.querySelector(".nav__markwrap");
    var mark = wrap && wrap.querySelector(".nav__mark");
    var body = mark && mark.querySelector(".nav__mark-body");
    if (!wrap || !mark || !body) return;
    var bar = document.querySelector(".topbar");
    var FLAG = "mk-bless-arrive";
    var plain = function (e) {
      return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
    };

    if (brand.getAttribute("href") !== "#top") {
      // A subpage. The note carries a time, so a navigation that never
      // happened cannot surprise somebody who wanders home an hour later.
      brand.addEventListener("click", function (e) {
        if (!plain(e)) return;
        try {
          sessionStorage.setItem(FLAG, String(Date.now()));
        } catch (err) {
          /* storage off: home simply arrives without the flourish */
        }
      });
      return;
    }

    // The words' own face, asked for once the page is done loading, and only
    // the letters the three words use.
    window.addEventListener("load", function () {
      var link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500&text=JesuLovY&display=swap";
      document.head.appendChild(link);
    });

    var BLESSING = ["Jesus", "Loves", "You"];
    // Nav.tsx's numbers, which bless.css's clock is written against.
    var BLESS_MS = 5400 + 250;
    var WORDS_LATE_MS = 150;
    var GLITTER_LATE_MS = 320;
    var BLESS_SIZE = 17;
    var MIN_BESIDE_LINKS = 13;
    var MIN_BESIDE_ACTIONS = 10;
    // The same eighteen stars, by the same recipe, as TDG's SPARKS.
    var rand = function (i, salt) {
      var v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    var SPARKS = [];
    for (var i = 0; i < 18; i++) {
      SPARKS.push({
        x: Math.min(0.99, Math.max(0.01, (i + 0.2 + rand(i, 1) * 0.6) / 18)),
        y: (rand(i, 2) < 0.5 ? -1 : 1) * (0.5 + rand(i, 3) * 0.32),
        s: 0.24 + rand(i, 4) * 0.36,
        h: rand(i, 5)
      });
    }

    var timing = {};
    var presses = 0;
    var pressedAt = 0;
    var timers = [];
    var strip = null;
    var mounted = [];

    var el = function (cls, parent, tag) {
      var n = document.createElement(tag || "span");
      if (cls) n.className = cls;
      if (parent) parent.appendChild(n);
      return n;
    };
    var hidden = function (n) {
      n.setAttribute("aria-hidden", "true");
      return n;
    };

    // A centre across in the line's coordinates, up the offset chain.
    var lineCentre = function (line, n) {
      var x = n.offsetWidth / 2;
      for (var m = n; m && m !== line; m = m.offsetParent) x += m.offsetLeft;
      return x;
    };
    // When the sparkle crosses each of `els`, as the fraction of its
    // ease-in-out-sine run CSS reads as --t. Reads only.
    var sparkleTimes = function (s, els) {
      var line = s.querySelector(".nav__bless-line");
      var text = s.querySelector(".nav__bless-text");
      var head = s.querySelector(".nav__bless-head");
      if (!line || !text || !head) return [];
      var span = text.offsetWidth;
      var lead = span - lineCentre(line, head);
      return els.map(function (n) {
        var f = Math.min(1, Math.max(0, (lineCentre(line, n) + lead) / span));
        return (Math.acos(1 - 2 * f) / Math.PI).toFixed(4);
      });
    };
    var joinClock = function (part) {
      if (!part.getAnimations) return;
      var turn = mark.getAnimations()[0];
      var start = turn && turn.startTime != null ? turn.startTime : pressedAt;
      part.getAnimations({ subtree: true }).forEach(function (a) {
        a.startTime = start;
      });
    };
    var keep = function (key, times) {
      if (times.length && (!document.fonts || document.fonts.status === "loaded")) timing[key] = times;
    };

    function mountSword() {
      mounted.push(hidden(el("nav__sword-glow", null)));
      el("nav__sword-glow-light", mounted[0]);
      mounted.push(hidden(el("nav__sword-flash")));
      mounted.push(hidden(el("nav__sword-flash nav__sword-flash--home")));
      mounted.forEach(function (n) {
        wrap.insertBefore(n, mark);
      });
      var cross = hidden(el("nav__mark-cross", body));
      el("nav__mark-bar", cross, "i");
      el("nav__mark-bar", cross, "i");
      var sword = hidden(el("nav__sword", body));
      var sb = el("nav__sword-body", sword);
      var blade = el("nav__sword-blade", el("nav__sword-draw", el("nav__sword-well", sb)));
      el("nav__sword-shine", blade);
      el("nav__sword-shine nav__sword-shine--hold", blade);
      el("nav__sword-grip", sb);
      el("nav__sword-pommel", sb);
      el("nav__sword-guard", sb);
      el("nav__sword-pearl", sb);
      mounted.push(cross, sword);
      mounted.push(hidden(el("nav__glint", wrap)));
      mounted.push(hidden(el("nav__glint nav__glint--home", wrap)));
    }

    function mountWords() {
      var s = hidden(el("nav__bless"));
      el("nav__bless-aura-light", el("nav__bless-aura", s));
      var line = el("nav__bless-line", s);
      var text = el("nav__bless-text", el("nav__bless-hold", el("nav__bless-window-home", el("nav__bless-window", line))));
      var k = 0;
      BLESSING.forEach(function (word) {
        var w = el("nav__bless-word", text);
        word.split("").forEach(function (ch) {
          var letter = el("nav__bless-letter", w);
          letter.setAttribute("data-ch", ch);
          letter.style.setProperty("--k", String(k));
          if (timing.letters) letter.style.setProperty("--t", timing.letters[k]);
          var glyph = el("nav__bless-glyph", letter);
          glyph.setAttribute("data-ch", ch);
          glyph.textContent = ch;
          k++;
        });
      });
      ["write", "home"].forEach(function (leg) {
        var head = el("nav__bless-head", el("nav__bless-runner nav__bless-runner--" + leg, line));
        el("nav__bless-tail", head);
        el("nav__bless-core", head);
        el("nav__bless-star", head);
      });
      wrap.appendChild(s);
      strip = s;

      // ALL READS, THEN ALL WRITES; the size reset and the clock are the only
      // writes the reads may follow.
      wrap.style.removeProperty("--bless-size");
      joinClock(s);
      var letters = [].slice.call(s.querySelectorAll(".nav__bless-letter"));
      var times = timing.letters ? [] : sparkleTimes(s, letters);

      var nav = bar && bar.querySelector("#siteNav");
      var toggle = bar && bar.querySelector(".nav-toggle");
      var drawer = toggle && getComputedStyle(toggle).display !== "none";
      var beside = drawer ? toggle : nav;
      var quiet = false;
      var size = "";
      if (beside) {
        var box = wrap.getBoundingClientRect();
        var point = box.left + box.width / 2 + box.height / 2;
        var last = letters[letters.length - 1];
        var wants = line.getBoundingClientRect().left + lineCentre(line, last) + last.offsetWidth / 2 - point;
        var room = beside.getBoundingClientRect().left - point - 20;
        if (room < wants) {
          var fit = (room / wants) * BLESS_SIZE;
          if (!drawer && fit < MIN_BESIDE_LINKS) quiet = true;
          else size = Math.max(fit, MIN_BESIDE_ACTIONS).toFixed(1) + "px";
        }
      }

      letters.forEach(function (n, j) {
        if (times[j]) n.style.setProperty("--t", times[j]);
      });
      keep("letters", times);
      if (size) wrap.style.setProperty("--bless-size", size);
      if (bar) bar.toggleAttribute("data-bless-quiet", quiet);
    }

    function mountGlitter() {
      if (!strip) return;
      var line = strip.querySelector(".nav__bless-line");
      var g = el("nav__bless-sparks");
      SPARKS.forEach(function (p, j) {
        var sp = el("nav__bless-spark", g);
        sp.style.setProperty("--x", String(p.x));
        sp.style.setProperty("--y", String(p.y));
        sp.style.setProperty("--s", String(p.s));
        sp.style.setProperty("--h", String(p.h));
        if (timing.sparks) sp.style.setProperty("--t", timing.sparks[j]);
        el("nav__bless-twinkle nav__bless-twinkle--write", sp);
        el("nav__bless-twinkle nav__bless-twinkle--hold", sp);
        el("nav__bless-twinkle nav__bless-twinkle--home", sp);
      });
      line.insertBefore(g, line.querySelector(".nav__bless-runner"));
      joinClock(g);
      if (timing.sparks) return;
      var each = [].slice.call(g.querySelectorAll(".nav__bless-spark"));
      var times = sparkleTimes(strip, each);
      each.forEach(function (n, j) {
        if (times[j]) n.style.setProperty("--t", times[j]);
      });
      keep("sparks", times);
    }

    function clear() {
      timers.forEach(clearTimeout);
      timers = [];
      if (strip) strip.remove();
      strip = null;
    }

    function end() {
      clear();
      mounted.forEach(function (n) {
        n.remove();
      });
      mounted = [];
      wrap.removeAttribute("data-bless");
      wrap.style.removeProperty("--bless-size");
      if (bar) bar.removeAttribute("data-bless-quiet");
    }

    // Say it. A second press restarts the whole flourish rather than
    // queueing another: the sword is rewound, the words mounted fresh.
    function say() {
      clear();
      pressedAt = performance.now();
      var n = ++presses;
      if (!wrap.hasAttribute("data-bless")) {
        mountSword();
        wrap.setAttribute("data-bless", "");
      }
      if (wrap.getAnimations) {
        wrap.getAnimations({ subtree: true }).forEach(function (a) {
          a.currentTime = 0;
        });
      }
      timers.push(
        setTimeout(function () {
          if (n === presses) mountWords();
        }, WORDS_LATE_MS),
        setTimeout(function () {
          if (n === presses) mountGlitter();
        }, GLITTER_LATE_MS),
        setTimeout(function () {
          if (n === presses) end();
        }, BLESS_MS)
      );
    }

    // The link still does its own job — back to the top — and says it too.
    // Keyboard Enter on a link arrives as a click, so it is covered.
    brand.addEventListener("click", function (e) {
      if (plain(e)) say();
    });

    // Arrived from a subpage's Home button: say it here, once the page and
    // the words' own face have loaded, so the letters are measured in
    // Cormorant rather than its fallback.
    var note = null;
    try {
      note = sessionStorage.getItem(FLAG);
      sessionStorage.removeItem(FLAG);
    } catch (err) {
      /* storage off: nothing to read */
    }
    if (note && Date.now() - Number(note) < 15000) {
      var go = function () {
        var fonts = document.fonts ? document.fonts.ready : Promise.resolve();
        var late = new Promise(function (r) {
          setTimeout(r, 1500);
        });
        Promise.race([fonts, late]).then(say);
      };
      if (document.readyState === "complete") go();
      else window.addEventListener("load", go, { once: true });
    }
  })();

  // ── the three most recent releases ────────────────────────────────────────
  // The front page used to carry three hand-written release cards, which went
  // stale the moment anything shipped. Both this and updates/ now read the one
  // array a release actually touches -- window.MAKULLVENY_UPDATES, out of
  // updates/updates-data.js. Rendered here rather than in the archive's own
  // updates.js because the two pages draw a release very differently: a row
  // here, a full entry there.
  //
  // Runs BEFORE the reveals below, so the cards it makes are observed with
  // everything else and slide in the same way.
  (function () {
    var feed = document.getElementById("feed");
    if (!feed) return;
    var all = window.MAKULLVENY_UPDATES;
    if (!Array.isArray(all) || !all.length) {
      // the data file is missing or empty; say so once, quietly
      feed.innerHTML =
        '<p class="feed-wait">The release list could not be read. ' +
        '<a href="./updates/">Open the archive</a>.</p>';
      return;
    }
    var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
                  "August", "September", "October", "November", "December"];
    function when(date) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ""));
      if (!m) return String(date || "");
      return Number(m[3]) + " " + MONTHS[Number(m[2]) - 1] + " " + m[1];
    }
    function esc(t) {
      var d = document.createElement("div");
      d.textContent = String(t == null ? "" : t);
      return d.innerHTML;
    }
    feed.innerHTML = all
      .slice(0, 3)
      .map(function (entry, i) {
        var lines = Array.isArray(entry.highlights) ? entry.highlights : [];
        return (
          '<div class="entry rv" style="--d:.' + (6 + i * 8) + 's">' +
          '<div class="entry-meta"><b>' + esc(entry.version) + "</b><span>" +
          (entry.platform === "iphone" ? "iPhone &middot; " : "") +
          esc(when(entry.date)) + "</span></div><div>" +
          lines.map(function (l) { return "<p>" + esc(l) + "</p>"; }).join("") +
          "</div></div>"
        );
      })
      .join("");
  })();

  // ── how many releases the archive is showing ──────────────────────────────
  // The count used to be typed into the page and was wrong the moment an entry
  // was added. It comes off the same array updates.js renders.
  (function () {
    var out = document.getElementById("updatesCount");
    if (!out) return;
    var all = window.MAKULLVENY_UPDATES;
    var n = Array.isArray(all) ? all.length : 0;
    out.textContent = n
      ? n + (n === 1 ? " release" : " releases") + " shown · newest first"
      : "newest first";
  })();

  // ── the real version number, wherever a page prints it ────────────────────
  // Replaces the hand-typed number that used to sit in the News masthead and
  // the two footers. Reads the same array the feed does, so the version on the
  // page can never disagree with the release list right next to it.
  (function () {
    var vEls = document.querySelectorAll("[data-latest-version]");
    var dEls = document.querySelectorAll("[data-latest-date]");
    var iEls = document.querySelectorAll("[data-latest-iphone]");
    if (!vEls.length && !dEls.length && !iEls.length) return;
    var all = window.MAKULLVENY_UPDATES;
    if (!Array.isArray(all) || !all.length || !all[0]) return;
    // The newest DESKTOP release: an iPhone entry (platform "iphone") keeps
    // its own version numbers and is not what these footers mean.
    var latest = all.filter(function (e) { return e && e.platform !== "iphone"; })[0];
    var phone = all.filter(function (e) { return e && e.platform === "iphone"; })[0];
    if (latest && latest.version) {
      [].forEach.call(vEls, function (el) { el.textContent = latest.version; });
    }
    if (phone && phone.version) {
      [].forEach.call(iEls, function (el) { el.textContent = phone.version; });
    }
    // "Last update" is the newest release of either kind.
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(all[0].date || ""));
    if (m) {
      var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                 "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      var pretty = Number(m[3]) + " " + MON[Number(m[2]) - 1] + " " + m[1];
      [].forEach.call(dEls, function (el) { el.textContent = pretty; });
    }
  })();

  // ── the theme pickers: bring the newly-picked preview into view ───────────
  // Both the front page's rail/stage browser and the Themes page's swatch rail
  // are a checked-radio + CSS-sibling trick, so picking one never fires a JS
  // event of its own the layout could react to. The scroll is restricted to the
  // phone layout, so a desktop or tablet choice never moves the reader.
  (function () {
    var groups = [
      { radios: "input[name='theme']", stage: ".stagewrap" },
      { radios: "input[name='coll']", stage: ".coll-stage" }
    ];
    groups.forEach(function (g) {
      var radios = [].slice.call(document.querySelectorAll(g.radios));
      var stage = document.querySelector(g.stage);
      if (!radios.length || !stage) return;
      radios.forEach(function (radio) {
        radio.addEventListener("change", function () {
          if (!radio.checked) return;
          if (!window.matchMedia("(max-width: 600px)").matches) return;
          stage.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        });
      });
    });
  })();

  // ── 6. pressing Download carries the reader on to the next stop ───────────
  // The app is not code-signed, so a download nobody reads about is a download
  // that never opens. That used to be handled by lighting up a panel somewhere
  // below the button; the trail puts the instructions directly under it now, so
  // the only thing left worth doing is moving the reader on. The moment they
  // press Download, the useful thing to look at is stop two -- not the button
  // they have already used.
  //
  // The delay is deliberate: the browser starts its own download UI on that
  // click, and scrolling the page out from under somebody in the same frame
  // reads as a glitch rather than a hand-off.
  // ── the one-line macOS alternative, copied in one press ──────────────────
  // The command is real text in the page, so it can always be selected and
  // copied by hand; this only saves the selecting. The button says what
  // happened rather than trusting the reader to notice their clipboard
  // changed, and says it for two seconds, which is long enough to read and
  // short enough not to look stuck.
  (function () {
    var buttons = document.querySelectorAll("[data-dl-copy]");
    if (!buttons.length || !navigator.clipboard) return;
    buttons.forEach(function (button) {
      var source = document.getElementById(button.getAttribute("data-dl-copy"));
      if (!source) return;
      var label = button.textContent;
      var settle;
      button.addEventListener("click", function () {
        navigator.clipboard.writeText(source.textContent.trim()).then(
          function () {
            button.textContent = "Copied";
            button.classList.add("is-copied");
            clearTimeout(settle);
            settle = setTimeout(function () {
              button.textContent = label;
              button.classList.remove("is-copied");
            }, 2000);
          },
          function () {
            // Clipboard refused (an insecure origin, or the reader said no).
            // Selecting the line is the fallback, so offer exactly that.
            button.textContent = "Select it";
            var range = document.createRange();
            range.selectNodeContents(source);
            var selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
          }
        );
      });
    });
  })();

  // ── 7. ...and, on Windows and macOS, puts the warning in front of them ─────
  // Watching real visitors: they press Download, go straight to the file, and
  // never scroll to the stop that explains the warning -- so they meet it cold
  // and give up. Four rewrites of the trail did not change that, because none
  // of them was on screen at the moment it mattered. So the press does NOT
  // download: it opens a dialog with the two presses that get past the
  // warning, and the pictures of them cloned from the trail's own
  // [data-dl-warn] stops. The file comes from the dialog's own "Got it --
  // download" link, which copies the pressed button's href. Nobody reaches
  // the installer without the instructions having been in front of them.
  //
  // Linux has no signing warning, and a phone gets no file, so both keep the
  // old hand-off: scroll on to the next stop.
  (function () {
    var trail = document.querySelector(".dl-trail");
    if (!trail) return;
    var guide = document.querySelector("[data-dl-guide]");
    var figs = guide && guide.querySelector("[data-dl-guide-figs]");
    var go = guide && guide.querySelector("[data-dl-guide-go]");
    var where = document.querySelector("[data-dl-where]");
    var warnStop = null;

    function goTo(stop) {
      if (!stop) return;
      // the short front page (2026-12-19) folds the illustrated steps: open them first
      if (stop.tagName === "DETAILS") {
        if (window.glideFold && !stop.open) window.glideFold(stop, true);
        else stop.open = true;
        stop = stop.querySelector(".dl-stop") || stop;
      }
      setTimeout(function () {
        stop.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      }, 220);
    }

    // The trail's drawings use <marker id>s; a clone keeps the ids unique by
    // giving its own a suffix, and pointing its own url(#...) at them.
    function cloneFig(fig, n) {
      var html = fig.outerHTML
        .replace(/id="([^"]+)"/g, 'id="$1-g' + n + '"')
        .replace(/url\(#([^)]+)\)/g, "url(#$1-g" + n + ")");
      var box = document.createElement("div");
      box.innerHTML = html;
      return box.firstElementChild;
    }

    // Which browser, only to name it in the pointer's line. Edge and Opera
    // both say "Chrome" in their user agent too, so they are asked first.
    function browserName() {
      var ua = navigator.userAgent || "";
      if (/Edg\//.test(ua)) return "Edge";
      if (/OPR\/|Opera/.test(ua)) return "Opera";
      if (/Firefox\//.test(ua)) return "Firefox";
      if (/Chrome\/|Chromium\//.test(ua)) return "Chrome";
      if (/Safari\//.test(ua)) return "Safari";
      return "";
    }

    // Safari asks, the first time a site downloads anything, whether to allow
    // downloads from it -- one more box that looks like a refusal -- so on
    // Safari the pointer says what to press. Every other browser just starts.
    function sayWhere() {
      var say = where && where.querySelector("[data-dl-where-say]");
      if (!say || browserName() !== "Safari") return;
      say.textContent = "If Safari asks, click ";
      var allow = document.createElement("b");
      allow.textContent = "Allow";
      say.appendChild(allow);
      say.appendChild(document.createTextNode("."));
    }

    // The pointer is a popover so it lands in the top layer ABOVE the modal
    // dialog; without the Popover API it is still a fixed box, just under the
    // dialog's backdrop rather than over it.
    function showWhere(on) {
      if (!where) return;
      var open = false;
      try { open = where.matches(":popover-open"); } catch (_e) { open = false; }
      if (on) {
        where.hidden = false;
        if (typeof where.showPopover === "function" && !open) where.showPopover();
      } else {
        if (typeof where.hidePopover === "function" && open) where.hidePopover();
        where.hidden = true;
      }
    }

    // THE POINTER WITHOUT THE DIALOG (owner, 2026-12-07: "we use to have
    // something like that but im not sure where it went"). Only the Windows
    // dialog raised the pointer, and since 2026-10-30 a Mac or Linux press goes
    // straight to the file with no dialog -- so those readers never saw it, and
    // a download that starts as one small icon in the toolbar looked like
    // nothing happened. A press that starts a FILE (never the releases page,
    // never a phone) now raises the same pointer on its own: it leaves after
    // WHERE_MS, on Escape, or on the next press anywhere else.
    var WHERE_MS = 12000;
    var whereTimer = 0;
    var whereAlone = false;
    function startsFile(link) {
      if (!link || link.hasAttribute("target")) return false;
      return /\.(?:dmg|exe|msi|appimage|deb|zip)(?:[?#]|$)/i.test(link.getAttribute("href") || "");
    }
    function dropPointer() {
      clearTimeout(whereTimer);
      if (whereAlone) showWhere(false);
      whereAlone = false;
    }
    function pointAtDownload() {
      if (!where) return;
      clearTimeout(whereTimer);
      showWhere(false); // a second press replays the arrival
      showWhere(true);
      whereAlone = true;
      whereTimer = setTimeout(dropPointer, WHERE_MS);
    }
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") dropPointer();
    });

    // On a short or narrow screen the pointer's card lands on the dialog's top
    // right corner, over its close button. Only then, the dialog steps down
    // below the card -- a move of its own, not a jump -- and back on reopening.
    //
    // `translate`, not `transform`: the entrance animation owns transform, and
    // an animation outranks an inline style. It never pushes the dialog's
    // bottom off the screen, so on a very short window it moves what it can.
    function clearOfWhere(on) {
      guide.style.translate = "";
      if (!on || !where || where.hidden) return;
      var card = where.querySelector(".dl-where-card") || where;
      var c = card.getBoundingClientRect();
      var d = guide.getBoundingClientRect();
      if (d.right <= c.left || d.top >= c.bottom + 12) return;
      var shift = Math.min(c.bottom + 16 - d.top, window.innerHeight - 8 - d.bottom);
      if (shift > 0) guide.style.translate = "0 " + Math.round(shift) + "px";
    }

    function setStage(done) {
      showWhere(done);
      clearOfWhere(done);
      [].slice.call(guide.querySelectorAll("[data-dl-guide-pre]")).forEach(function (el) { el.hidden = done; });
      [].slice.call(guide.querySelectorAll("[data-dl-guide-post]")).forEach(function (el) { el.hidden = !done; });
      if (go) go.hidden = done;
    }

    // The dialog's link becomes the button that was pressed: the same file,
    // and a new tab only when it is the releases PAGE (download.js drops the
    // target once it has the file itself).
    function aimAt(button) {
      if (!go) return;
      go.setAttribute("href", button.getAttribute("href"));
      if (button.hasAttribute("download")) go.setAttribute("download", "");
      else go.removeAttribute("download");
      var target = button.getAttribute("target");
      if (target) {
        go.setAttribute("target", target);
        go.setAttribute("rel", "noreferrer");
      } else {
        go.removeAttribute("target");
        go.removeAttribute("rel");
      }
    }

    function openGuide(plat, stops) {
      [].slice.call(guide.querySelectorAll("[data-dl-guide-for]")).forEach(function (el) {
        var on = el.getAttribute("data-dl-guide-for") === plat;
        el.hidden = !on;
        if (on) {
          var h = el.querySelector("h3");
          if (h) guide.setAttribute("aria-labelledby", h.id);
        }
      });
      // Step N gets the drawing of picture N, and only the drawing: the step
      // card already says what the trail's caption says, in fewer words.
      var arts = [];
      stops.forEach(function (stop) {
        [].slice.call(stop.querySelectorAll(".dl-fig")).forEach(function (fig) {
          arts.push(fig);
        });
      });
      var panel = guide.querySelector('[data-dl-guide-for="' + plat + '"]');
      var steps = panel ? [].slice.call(panel.querySelectorAll(".dl-guide-steps > li")) : [];
      steps.forEach(function (li, k) {
        var old = li.querySelector(".dl-guide-art");
        if (old) li.removeChild(old);
        var fig = arts[k];
        var art = fig && fig.querySelector(".dl-fig-art");
        if (!art) return;
        var copy = cloneFig(art, k + 1);
        copy.className = "dl-guide-art";
        li.appendChild(copy);
      });
      warnStop = stops[0];
      dropPointer(); // the dialog owns the pointer from here
      setStage(false);
      if (typeof guide.showModal === "function") guide.showModal();
      else guide.setAttribute("open", "");
      readFirst(panel);
      if (go) go.focus();
    }

    // READ THE WARNING FIRST. Owner, 2026-09-27: the line under "Windows will
    // warn you once" draws itself once, and the download button holds for
    // 2.25 s with a spinner before it can be pressed -- long enough to read
    // the heading, short enough not to feel broken (1.25 s was too quick,
    // owner, 2026-09-30). Every opening replays it.
    var HOLD_MS = 2250;
    var holdTimer = 0;
    function readFirst(panel) {
      var h = panel && panel.querySelector("h3");
      if (h) {
        h.classList.remove("is-drawn");
        void h.offsetWidth; // restart the draw
        h.classList.add("is-drawn");
      }
      if (!go) return;
      clearTimeout(holdTimer);
      go.classList.add("is-waiting");
      go.setAttribute("aria-disabled", "true");
      go.setAttribute("aria-busy", "true");
      holdTimer = setTimeout(function () {
        go.classList.remove("is-waiting");
        go.removeAttribute("aria-disabled");
        go.removeAttribute("aria-busy");
      }, HOLD_MS);
    }
    // A press (or Enter) during the hold does nothing -- caught before the
    // real download handler below ever sees it.
    if (go) {
      go.addEventListener("click", function (e) {
        if (!go.classList.contains("is-waiting")) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      }, true);
    }

    function shutGuide() {
      guide.classList.remove("is-closing");
      if (typeof guide.close === "function") guide.close();
      else guide.removeAttribute("open");
    }
    function closeGuide() {
      if (reduce || guide.classList.contains("is-closing")) return shutGuide();
      guide.classList.add("is-closing");
      setTimeout(function () { if (guide.classList.contains("is-closing")) shutGuide(); }, 190);
    }

    if (guide && figs) {
      [].slice.call(guide.querySelectorAll("[data-dl-guide-close]")).forEach(function (el) {
        el.addEventListener("click", closeGuide);
      });
      var every = guide.querySelector("[data-dl-guide-steps]");
      if (every) {
        every.addEventListener("click", function () {
          closeGuide();
          goTo(warnStop);
        });
      }
      // The real download. Its default is left alone -- that IS the download --
      // and the dialog stays open, now saying so, for the install to follow.
      sayWhere();
      if (go) {
        go.addEventListener("click", function () {
          setTimeout(function () {
            setStage(true);
            var done = guide.querySelector("[data-dl-guide-close][data-dl-guide-post]");
            if (done) done.focus();
          }, 0);
        });
      }
      // However the dialog closes -- Done, the cross, Escape -- the pointer goes too.
      guide.addEventListener("cancel", function (e) { e.preventDefault(); closeGuide(); });
      guide.addEventListener("close", function () {
        showWhere(false);
      });
      // A press on the shaded ground outside the box closes it too.
      guide.addEventListener("click", function (e) {
        if (e.target === guide) closeGuide();
      });
    }

    document.addEventListener("click", function (e) {
      var hit = e.target.closest && e.target.closest("[data-dl-get]");
      // download.js shows one of the phone / tablet notes when the reader is
      // on one: a phone gets no file, so no pointer and no Windows guide.
      var phone = [].some.call(document.querySelectorAll("[data-dl-mobile]"), function (n) { return !n.hidden; });
      if (!hit) {
        // The other ways to a file: "Portable build" and its siblings.
        var alt = e.target.closest && e.target.closest("[data-dl-alt]");
        if (alt && !phone && startsFile(alt)) pointAtDownload();
        else if (!guide || !guide.open) dropPointer();
        return;
      }
      var here = hit.closest(".dl-stop");
      var within = hit.closest(".dl-trail");
      var plat = within && within.getAttribute("data-plat");
      // WINDOWS ONLY (owner, 2026-10-30: "remove all warnings for downloading
      // relating to downloading for mac, keep for windows"). The Mac build is
      // signed by Apple, so its button goes straight to the file.
      var stops = within ? [].slice.call(within.querySelectorAll("[data-dl-warn]")) : [];
      var onPhone = phone;
      if (guide && figs && stops.length && !onPhone && plat === "win") {
        e.preventDefault();
        aimAt(hit);
        openGuide(plat, stops);
        return;
      }
      if (!onPhone && startsFile(hit)) pointAtDownload();
      else dropPointer();
      goTo(here && here.nextElementSibling);
    });
  })();

  if (reduce) return;

  // ── 3. the parallax, and the light that follows the pointer ───────────────
  // One rAF-throttled handler per job writing a single custom property; every
  // transform is CSS, so nothing here touches layout.
  (function () {
    var bands = document.querySelectorAll(".band");
    var hero = document.querySelector(".hero");
    if (!bands.length && !hero) return;

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var h = window.innerHeight || 800;
        var rects = [].map.call(bands, function (band) { return band.getBoundingClientRect(); });
        [].forEach.call(bands, function (band, k) {
          var r = rects[k];
          if (r.bottom < -200 || r.top > h + 200) return;
          band.style.setProperty("--p", ((1 - (r.top + r.height / 2) / h) * 90).toFixed(1) + "px");
        });
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();

    if (!hero) return;
    var pending = null;
    var raf = 0;
    // the pool of light that follows the pointer: moved by transform alone,
    // so a mouse crossing the hero paints and restyles nothing else
    var follow = hero.querySelector("[data-follow]");
    window.addEventListener(
      "pointermove",
      function (e) {
        pending = e;
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          var r = hero.getBoundingClientRect();
          if (r.bottom < 0 || r.top > (window.innerHeight || 800)) return;
          if (follow) {
            follow.style.transform = "translate3d(" + Math.round(pending.clientX - r.left) + "px," + Math.round(pending.clientY - r.top) + "px,0)";
            return;
          }
          var x = (pending.clientX - r.left) / (r.width || 1);
          var y = (pending.clientY - r.top) / (r.height || 1);
          hero.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
          hero.style.setProperty("--my", (y * 100).toFixed(1) + "%");
          hero.style.setProperty("--mxr", (x - 0.5).toFixed(3));
          hero.style.setProperty("--myr", (y - 0.5).toFixed(3));
        });
      },
      { passive: true }
    );
  })();

  // ── 4. the reveals ────────────────────────────────────────────────────────
  // The class on <html> is what switches the CSS from "animate on load" to
  // "animate when seen" -- so a browser with no script here shows every card
  // rather than a page of blanks.
  (function () {
    var all = document.querySelectorAll(".rv");
    if (!all.length) return;
    document.documentElement.classList.add("rv-on");
    var seen = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          seen.unobserve(entry.target);
        });
      },
      // The box reaches far above the screen, so a card the reader jumped past
      // (a link, the End key) counts as seen: no blanks on the way back up.
      { rootMargin: "100000px 0px -10% 0px", threshold: 0.06 }
    );
    [].forEach.call(all, function (el) {
      // anything already on screen plays now, not on a scroll nobody makes
      if (el.getBoundingClientRect().top < (window.innerHeight || 800)) {
        el.classList.add("is-in");
      } else {
        seen.observe(el);
      }
    });
  })();

  // ── the tilt ──────────────────────────────────────────────────────────────
  // TDG's own card language, and its numbers: src/hooks/useTilt.ts on the TDG
  // site tilts 3.2 degrees through 1100px of perspective with an 8px lift, and
  // feeds a cursor-tracked spotlight and lit rim from --mx/--my. A tap has no
  // cursor to tilt toward, so touch is left flat.
  if (!canHover) return;
  [].forEach.call(document.querySelectorAll("[data-tilt]"), function (el) {
    el.addEventListener("pointermove", function (e) {
      var r = el.getBoundingClientRect();
      var px = ((e.clientX - r.left) / r.width) * 2 - 1;
      var py = ((e.clientY - r.top) / r.height) * 2 - 1;
      el.style.transform =
        "perspective(1100px) rotateY(" +
        (px * 3.2).toFixed(2) +
        "deg) rotateX(" +
        (-py * 3.2).toFixed(2) +
        "deg) translateY(-8px)";
      el.style.setProperty("--mx", (((e.clientX - r.left) / r.width) * 100).toFixed(1) + "%");
      el.style.setProperty("--my", (((e.clientY - r.top) / r.height) * 100).toFixed(1) + "%");
    });
    el.addEventListener("pointerenter", function () {
      el.setAttribute("data-lit", "true");
    });
    el.addEventListener("pointerleave", function () {
      el.removeAttribute("data-lit");
      el.style.transform = "perspective(1100px) rotateY(0deg) rotateX(0deg) translateY(0)";
    });
  });
})();
