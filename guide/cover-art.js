(function () {
  "use strict";

  // ═══ ONE COVER SYSTEM: STUDY GUIDES, CLASS BANNERS, DOCUMENTS BOOKS ═════
  //
  // Owner, 2026-12-17: "allow the user to change their cover ... choose the
  // color of their cover, solid color, or gradient, maybe offer some stripes
  // or circle designs? OR designs related to the themes they have! so if they
  // have cherry blossom they have a light pink design with pink flowers ...
  // very very simple ... super creative for every theme ... for cotton candy,
  // light blue background with puffy pink and lighter blue cloud shape balls,
  // like a wall paper almost".
  //
  // COPIED BYTE FOR BYTE to the website as guide/cover-art.js (makullveny-site),
  // so a shared guide's page draws the same cover. Change both together:
  // tests/coverArtSiteParity.test.js notices a drift.
  //
  // THE ONE OWNER of what a cover IS and how it is drawn. DOM-free and
  // dual-exported: the app's three surfaces, logic/preferences.js (a book's
  // `coverArt`), src/courses.js (a class's `coverArt`), src/studyGuideModel.js
  // (a guide's `cover.art`) and the website's guide page (a BYTE-FOR-BYTE copy,
  // like publicBookScene.js; tests/coverArtSiteParity.test.js) all read it.
  //
  // A COVER is { kind, color?, design? }:
  //   kind    solid | gradient | stripes | dots | waves | theme
  //   color   "#rrggbb", lowercase (every kind but theme)
  //   design  a theme key (kind theme only): that theme's own wallpaper
  // Anything else normalizes to null, and null means "no cover art": the
  // surface draws EXACTLY what it drew before this file existed.
  //
  // DRAWN AS INLINE SVG, never a picture and never a data: URL: the website's
  // guide page allows images from itself only (img-src 'self') and no inline
  // style (style-src 'self'), so the SVG carries presentation attributes only
  // (fill, stroke, opacity), never a style="" or a <style>. One small pattern
  // tile repeats in user space, so it is crisp at any size and costs one
  // rasterised layer: no animation, no image to decode (the iPhone's memory
  // rule, 2026-12-17). Every design's SVG is under 3 KB (tested).
  //
  // READABILITY is not this file's job alone: every surface puts the title on
  // a paper label (the guide's plate, the book's label, the class banner's
  // scrim, the website's face), so no wallpaper can ever sit under the words.

  const KINDS = Object.freeze(["solid", "gradient", "stripes", "dots", "waves", "theme"]);
  const HEX = /^#[0-9a-f]{6}$/;

  // The colours a student can pick. The value stored is the hex itself, so a
  // synced copy, a shared copy and the website draw the same thing with no
  // palette of their own.
  const COLOURS = Object.freeze([
    Object.freeze({ id: "pine", name: "Pine", hex: "#2f6f5e" }),
    Object.freeze({ id: "sage", name: "Sage", hex: "#7f9c7a" }),
    Object.freeze({ id: "sky", name: "Sky", hex: "#4a8fd8" }),
    Object.freeze({ id: "ocean", name: "Ocean", hex: "#1f5f8b" }),
    Object.freeze({ id: "plum", name: "Plum", hex: "#7a4a8c" }),
    Object.freeze({ id: "lilac", name: "Lilac", hex: "#a98bd6" }),
    Object.freeze({ id: "rose", name: "Rose", hex: "#d0648a" }),
    Object.freeze({ id: "cranberry", name: "Cranberry", hex: "#9e2f45" }),
    Object.freeze({ id: "coral", name: "Coral", hex: "#e8735a" }),
    Object.freeze({ id: "saffron", name: "Saffron", hex: "#e0a536" }),
    Object.freeze({ id: "sand", name: "Sand", hex: "#cdb48c" }),
    Object.freeze({ id: "slate", name: "Slate", hex: "#4f5b6b" })
  ]);
  const STYLE_NAMES = Object.freeze({ solid: "Solid", gradient: "Gradient", stripes: "Stripes", dots: "Dots", waves: "Waves" });

  // ── colour arithmetic (integers, so every copy agrees exactly) ─────────
  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function hexOf(parts) {
    return "#" + parts.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  }
  // mix(a, b, t): t of b into a.
  function mix(a, b, t) {
    const x = rgb(a);
    const y = rgb(b);
    return hexOf([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t));
  }
  // WCAG relative luminance and contrast, for the tests and the picker's tick.
  function luminance(hex) {
    const lin = rgb(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }
  function contrast(a, b) {
    const x = luminance(a);
    const y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  // ── THE THEME DESIGNS: one wallpaper per theme, from what it is about ───
  // bg: one colour, or two (a gentle top-to-bottom wash). tile: [w, h,
  // shapes]. tone: "light" | "dark", the ground a label sits on.
  const DESIGNS = Object.freeze({
    "cozy-cabin": { name: "Cozy Cabin", tone: "dark", bg: ["#9a5534", "#7c3f25"], tile: [36, 36,
      '<rect width="36" height="12" fill="#5e2c18" opacity=".35"/><rect width="12" height="36" fill="#5e2c18" opacity=".3"/>' +
      '<rect y="18" width="36" height="2" fill="#f3d6a4" opacity=".5"/><rect x="24" width="2" height="36" fill="#f3d6a4" opacity=".45"/>'] },
    "snow-cabin": { name: "Snow Cabin", tone: "light", bg: ["#dbe9f0", "#c3d8e4"], tile: [44, 44,
      '<g stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"><path d="M11 5v12M5 11h12M6.8 6.8l8.4 8.4M15.2 6.8l-8.4 8.4"/></g>' +
      '<circle cx="32" cy="30" r="2.2" fill="#ffffff"/><circle cx="24" cy="40" r="1.3" fill="#ffffff" opacity=".8"/><circle cx="40" cy="12" r="1.5" fill="#ffffff" opacity=".9"/>'] },
    "rainy-cafe": { name: "Rainy Café", tone: "dark", bg: ["#3b2b21", "#2a1e17"], tile: [30, 40,
      '<g stroke="#9cbccc" stroke-width="1.6" stroke-linecap="round" opacity=".7"><path d="M6 4l-3 9M20 18l-3 9M28 32l-2 6"/></g>' +
      '<circle cx="12" cy="34" r="2" fill="#d99a5a" opacity=".7"/>'] },
    "woodland-library": { name: "Woodland Library", tone: "dark", bg: ["#22402f", "#16291f"], tile: [40, 40,
      '<g fill="#e0b85d" opacity=".55"><ellipse cx="10" cy="12" rx="6" ry="2.6" transform="rotate(-35 10 12)"/><ellipse cx="30" cy="30" rx="6" ry="2.6" transform="rotate(30 30 30)"/></g>' +
      '<g fill="#8fbf8a" opacity=".45"><ellipse cx="30" cy="8" rx="4" ry="1.8" transform="rotate(20 30 8)"/><ellipse cx="9" cy="32" rx="4" ry="1.8" transform="rotate(-20 9 32)"/></g>'] },
    "terminal-hacker": { name: "Terminal", tone: "dark", bg: ["#071a0e", "#020704"], tile: [28, 28,
      '<g fill="#39ff7a"><rect x="4" y="5" width="2" height="8" opacity=".6"/><rect x="10" y="5" width="5" height="8" rx="2.5" fill="none" stroke="#39ff7a" stroke-width="1.6" opacity=".5"/>' +
      '<rect x="18" y="19" width="2" height="8" opacity=".35"/><rect x="2" y="21" width="9" height="2" opacity=".55"/></g>'] },
    "cherry-blossom": { name: "Cherry Blossom", tone: "light", bg: ["#fbe3ea", "#f5d0dc"], tile: [48, 48,
      '<g fill="#eb9db6"><circle cx="14" cy="9" r="4"/><circle cx="19.7" cy="13.1" r="4"/><circle cx="17.5" cy="19.9" r="4"/><circle cx="10.5" cy="19.9" r="4"/><circle cx="8.3" cy="13.1" r="4"/></g>' +
      '<circle cx="14" cy="15" r="2.3" fill="#b04f70"/><g fill="#f3b6c8"><circle cx="38" cy="36" r="2.6"/><circle cx="41" cy="39" r="2.6"/><circle cx="36" cy="40" r="2.6"/></g>' +
      '<ellipse cx="34" cy="14" rx="3.2" ry="1.6" fill="#eb9db6" opacity=".7" transform="rotate(30 34 14)"/>'] },
    "garden-of-eden": { name: "Garden of Eden", tone: "light", bg: ["#e2eed9", "#cfe2c6"], tile: [44, 44,
      '<path d="M8 30c2-10 10-14 16-14-2 8-8 14-16 14z" fill="#3b7c4b" opacity=".55"/><path d="M8 30l14-12" stroke="#2c5e39" stroke-width="1" opacity=".6"/>' +
      '<circle cx="33" cy="9" r="4" fill="#cf9a34" opacity=".8"/><path d="M33 5l1.5-3" stroke="#2c5e39" stroke-width="1.2"/>'] },
    "lantern-study": { name: "Lantern Study", tone: "dark", bg: ["#2c1f15", "#1a1410"], tile: [46, 46,
      '<circle cx="14" cy="16" r="9" fill="#f0a94a" opacity=".16"/><rect x="10" y="11" width="8" height="11" rx="2.5" fill="#f0a94a" opacity=".85"/>' +
      '<rect x="11.5" y="8.5" width="5" height="2.5" rx="1" fill="#7a4a24"/><circle cx="35" cy="36" r="1.5" fill="#f3d39a" opacity=".6"/>'] },
    "moonlit-observatory": { name: "Moonlit Observatory", tone: "dark", bg: ["#13203a", "#08101d"], tile: [52, 52,
      '<path d="M16 8a9 9 0 1 0 9 12 7 7 0 1 1-9-12z" fill="#e8d3a2" opacity=".85"/>' +
      '<g fill="#d6a85d"><circle cx="38" cy="12" r="1.4"/><circle cx="44" cy="34" r="1"/><circle cx="30" cy="44" r="1.6"/><circle cx="8" cy="40" r="1"/></g>'] },
    "on-the-rock": { name: "On the Rock", tone: "dark", bg: ["#2e3641", "#1d232c"], tile: [56, 34,
      '<path d="M0 34l12-16 8 8 10-14 14 22z" fill="#88aeb8" opacity=".35"/><path d="M28 34l12-12 16 12z" fill="#5f7d87" opacity=".5"/>' +
      '<circle cx="46" cy="8" r="3.5" fill="#efa57c" opacity=".75"/>'] },
    "cotton-candy": { name: "Cotton Candy", tone: "light", bg: ["#d5ebfa", "#c3e1f6"], tile: [60, 50,
      '<g fill="#f7c4dd"><circle cx="12" cy="14" r="7"/><circle cx="21" cy="11" r="8"/><circle cx="29" cy="15" r="6"/><rect x="12" y="14" width="17" height="7" rx="3.5"/></g>' +
      '<g fill="#edf7fe"><circle cx="40" cy="36" r="6"/><circle cx="48" cy="33" r="7"/><circle cx="55" cy="37" r="5"/><rect x="40" y="36" width="15" height="6" rx="3"/></g>' +
      '<circle cx="8" cy="42" r="2.4" fill="#f7c4dd" opacity=".8"/>'] },
    "skyline-loft": { name: "Skyline Loft", tone: "dark", bg: ["#141a44", "#070920"], tile: [48, 48,
      '<rect x="4" y="18" width="12" height="30" fill="#232a5e"/><rect x="20" y="8" width="10" height="40" fill="#1c2250"/><rect x="34" y="24" width="12" height="24" fill="#262e66"/>' +
      '<g fill="#f3c35f"><rect x="7" y="22" width="2" height="2"/><rect x="11" y="28" width="2" height="2" opacity=".6"/><rect x="23" y="13" width="2" height="2"/><rect x="24" y="24" width="2" height="2" opacity=".7"/><rect x="38" y="30" width="2" height="2"/></g>'] },
    "abyssal-aquarium": { name: "Abyssal Aquarium", tone: "dark", bg: ["#08344a", "#03151d"], tile: [40, 52,
      '<g fill="none" stroke="#6fe9f4"><circle cx="10" cy="40" r="5" stroke-width="1.4" opacity=".6"/><circle cx="16" cy="26" r="3" stroke-width="1.2" opacity=".5"/><circle cx="12" cy="14" r="1.8" stroke-width="1" opacity=".45"/><circle cx="31" cy="8" r="2.5" stroke-width="1" opacity=".35"/></g>' +
      '<path d="M26 34c4-3 8-3 10 0-2 3-6 3-10 0l-3 2v-4z" fill="#ff9f6e" opacity=".7"/>'] },
    "gilded-arcana": { name: "Gilded Arcana", tone: "dark", bg: ["#16130b", "#050505"], tile: [36, 36,
      '<g fill="none" stroke="#e4b84d" stroke-width="1.1" opacity=".6"><path d="M18 2l16 16-16 16L2 18z"/><path d="M18 10l8 8-8 8-8-8z"/></g><circle cx="18" cy="18" r="1.6" fill="#e4b84d" opacity=".8"/>'] },
    "aurora-glasshouse": { name: "Aurora Glasshouse", tone: "dark", bg: ["#0c2a2c", "#06191d"], tile: [80, 40,
      '<path d="M0 22c14-12 26-12 40 0s26 12 40 0" fill="none" stroke="#39d98d" stroke-width="3" opacity=".45"/>' +
      '<path d="M0 30c14-10 26-10 40 0s26 10 40 0" fill="none" stroke="#7bc8f0" stroke-width="2" opacity=".35"/>' +
      '<circle cx="60" cy="7" r="1.2" fill="#e6fff2" opacity=".7"/>'] },
    "crimson-atelier": { name: "Crimson Atelier", tone: "dark", bg: ["#3d0a10", "#200407"], tile: [40, 40,
      '<path d="M0 20h40" stroke="#e54b55" stroke-width="1.4" stroke-dasharray="4 4" opacity=".55"/>' +
      '<circle cx="12" cy="9" r="4.5" fill="#e54b55" opacity=".75"/><g fill="#3d0a10"><circle cx="10.6" cy="7.6" r=".9"/><circle cx="13.4" cy="7.6" r=".9"/><circle cx="10.6" cy="10.4" r=".9"/><circle cx="13.4" cy="10.4" r=".9"/></g>' +
      '<path d="M28 27l6 6m0-6l-6 6" stroke="#f4c9b8" stroke-width="1.3" opacity=".5"/>'] },
    "ink-and-ivory": { name: "Ink and Ivory", tone: "light", bg: ["#f5eddf", "#ece0cb"], tile: [52, 44,
      '<path d="M4 30c8-6 14 4 22-2s12-8 20-2" fill="none" stroke="#2a2621" stroke-width="1.3" opacity=".45"/>' +
      '<circle cx="38" cy="12" r="3" fill="#2a2621" opacity=".7"/><circle cx="43" cy="9" r="1.2" fill="#2a2621" opacity=".6"/><circle cx="35" cy="17" r=".9" fill="#2a2621" opacity=".5"/>'] },
    "night-train": { name: "Night Train", tone: "dark", bg: ["#241a2e", "#150f1a"], tile: [32, 48,
      '<g fill="#5d4a6b" opacity=".7"><rect x="2" y="8" width="28" height="3" rx="1"/><rect x="2" y="32" width="28" height="3" rx="1"/></g>' +
      '<g stroke="#9fb4e4" stroke-width="1.3" opacity=".55"><path d="M9 0v48M23 0v48"/></g><circle cx="16" cy="21" r="1.8" fill="#e8a7c3" opacity=".8"/>'] },
    "afterglow-road": { name: "Afterglow Road", tone: "dark", bg: ["#7a3a8c", "#2a1446"], tile: [40, 24,
      '<rect y="4" width="40" height="2" fill="#ff86c2" opacity=".5"/><rect y="14" width="40" height="3" fill="#ffb38a" opacity=".35"/>' +
      '<circle cx="30" cy="10" r="1.3" fill="#5fe0cc" opacity=".8"/>'] },
    "andromeda": { name: "Andromeda", tone: "dark", bg: ["#141638", "#070818"], tile: [56, 56,
      '<g fill="none" stroke="#a99bff" stroke-width="1.1" opacity=".5"><ellipse cx="18" cy="18" rx="11" ry="4" transform="rotate(-25 18 18)"/><ellipse cx="18" cy="18" rx="6" ry="2" transform="rotate(-25 18 18)"/></g>' +
      '<circle cx="18" cy="18" r="1.8" fill="#ffb3dc"/><g fill="#e7e2ff"><circle cx="44" cy="40" r="1.2"/><circle cx="38" cy="10" r=".8"/><circle cx="10" cy="46" r="1"/></g>'] }
  });
  const DESIGN_KEYS = Object.freeze(Object.keys(DESIGNS));

  // ── the stored shape ───────────────────────────────────────────────────
  function normalize(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const kind = typeof value.kind === "string" ? value.kind : "";
    if (!KINDS.includes(kind)) return null;
    if (kind === "theme") {
      const design = typeof value.design === "string" ? value.design : "";
      return DESIGN_KEYS.includes(design) ? { kind, design } : null;
    }
    const color = typeof value.color === "string" ? value.color.trim().toLowerCase() : "";
    return HEX.test(color) ? { kind, color } : null;
  }
  function same(a, b) {
    const x = normalize(a);
    const y = normalize(b);
    if (!x || !y) return !x && !y;
    return x.kind === y.kind && x.color === y.color && x.design === y.design;
  }
  // Light or dark ground: what a label or a scrim sits on.
  function toneOf(value) {
    const cover = normalize(value);
    if (!cover) return "";
    if (cover.kind === "theme") return DESIGNS[cover.design].tone;
    return luminance(cover.color) > 0.32 ? "light" : "dark";
  }
  // The one colour a cover reads as (a swatch, a spine, a fallback tint).
  function mainColour(value) {
    const cover = normalize(value);
    if (!cover) return "";
    return cover.kind === "theme" ? DESIGNS[cover.design].bg[0] : cover.color;
  }
  // The theme designs a student may PICK: the themes they own, in the
  // catalogue's order. A cover already chosen keeps drawing whatever happens
  // to ownership later (normalize never asks).
  function pickableDesigns(ownedKeys) {
    const owned = new Set(Array.isArray(ownedKeys) ? ownedKeys : []);
    return DESIGN_KEYS.filter((key) => owned.has(key));
  }

  // ── drawing ────────────────────────────────────────────────────────────
  let seq = 0;
  function nextId() {
    seq = (seq + 1) % 1000000;
    return `mkc${seq.toString(36)}`;
  }

  function generic(cover, id) {
    const c = cover.color;
    const light = mix(c, "#ffffff", 0.28);
    const dark = mix(c, "#000000", 0.22);
    if (cover.kind === "solid") return { defs: "", fill: c, overlay: "" };
    if (cover.kind === "gradient") {
      return {
        defs: `<linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(c, "#ffffff", 0.35)}"/><stop offset="1" stop-color="${mix(c, "#000000", 0.32)}"/></linearGradient>`,
        fill: `url(#${id}g)`,
        overlay: ""
      };
    }
    let tile = "";
    let w = 16;
    let h = 16;
    if (cover.kind === "stripes") {
      tile = `<rect width="16" height="16" fill="${c}"/><path d="M-4 4l8-8M0 16L16 0M12 20l8-8" stroke="${light}" stroke-width="4"/>`;
    } else if (cover.kind === "dots") {
      w = 20; h = 20;
      tile = `<rect width="20" height="20" fill="${c}"/><circle cx="5" cy="5" r="3" fill="${light}"/><circle cx="15" cy="15" r="3" fill="${dark}"/>`;
    } else {
      w = 32; h = 16;
      tile = `<rect width="32" height="16" fill="${c}"/><path d="M0 9c4-5 12-5 16 0s12 5 16 0" fill="none" stroke="${light}" stroke-width="2.4"/>`;
    }
    return {
      defs: `<pattern id="${id}p" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${tile}</pattern>`,
      fill: `url(#${id}p)`,
      overlay: ""
    };
  }

  // svg(cover, { id, scale }) -> an <svg> string that fills its box, or "".
  // `scale` shrinks or grows the tile (a small shelf card, a big banner).
  function svg(value, options = {}) {
    const cover = normalize(value);
    if (!cover) return "";
    const id = typeof options.id === "string" && /^[a-z][a-z0-9]{0,15}$/.test(options.id) ? options.id : nextId();
    const scale = Number.isFinite(options.scale) && options.scale > 0.2 && options.scale < 4 ? Math.round(options.scale * 100) / 100 : 1;
    const head = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" aria-hidden="true" focusable="false">`;
    if (cover.kind !== "theme") {
      const g = generic(cover, id);
      const defs = g.defs ? `<defs>${scale === 1 ? g.defs : g.defs.replace('patternUnits="userSpaceOnUse"', `patternUnits="userSpaceOnUse" patternTransform="scale(${scale})"`)}</defs>` : "";
      return `${head}${defs}<rect width="100%" height="100%" fill="${g.fill}"/></svg>`;
    }
    const d = DESIGNS[cover.design];
    const [w, h, shapes] = d.tile;
    const transform = scale === 1 ? "" : ` patternTransform="scale(${scale})"`;
    return `${head}<defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${d.bg[0]}"/><stop offset="1" stop-color="${d.bg[1]}"/></linearGradient>` +
      `<pattern id="${id}p" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${transform}>${shapes}</pattern></defs>` +
      `<rect width="100%" height="100%" fill="url(#${id}g)"/><rect width="100%" height="100%" fill="url(#${id}p)"/></svg>`;
  }

  // The name a picker or a screen reader says.
  function nameOf(value) {
    const cover = normalize(value);
    if (!cover) return "";
    if (cover.kind === "theme") return DESIGNS[cover.design].name;
    const colour = COLOURS.find((c) => c.hex === cover.color);
    return `${colour ? colour.name : cover.color} · ${STYLE_NAMES[cover.kind]}`;
  }

  const api = Object.freeze({
    KINDS,
    COLOURS,
    STYLE_NAMES,
    DESIGNS,
    DESIGN_KEYS,
    normalize,
    same,
    toneOf,
    mainColour,
    pickableDesigns,
    svg,
    nameOf,
    mix,
    contrast
  });

  if (typeof window !== "undefined") window.MakullvenyCoverArt = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
