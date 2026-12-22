// Turn the design artboards in design/ into the three pages this site serves.
//
// WHY THIS EXISTS, AND WHY ITS OUTPUT IS COMMITTED. The pages were designed on
// a Claude Design canvas, where each one is a `.dc.html` artboard: ordinary
// HTML wrapped in <x-dc>/<helmet> and driven by a DCLogic class, with `{{ }}`
// holes for anything the logic computes. GitHub Pages serves this repository
// straight from the branch and there is NO build step between here and the
// internet -- so this script is run BY HAND and its output is checked in, the
// same arrangement assets/icons/ and tools/make-icons.mjs already use.
//
//   node tools/build-site.mjs
//
// Edit design/*.dc.html, run this, commit both. Editing the generated HTML
// directly is not wrong, but the next run will overwrite it.
//
// What it does: drops the canvas scaffolding, resolves the holes the logic
// used to fill (the rotator's five slides and their captions, the lightbox),
// rewrites image paths to assets/site/, and gives each page a real <head> --
// the site's own title, description, icon family and manifest. The behaviour
// the DCLogic class provided is re-implemented once, in site.js, for a plain
// browser.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// With scripts off download.js never runs, so the page as built carries the
// direct file of the release download.js knows (KNOWN_RELEASE) on every
// per-system button and alternate link -- never the GitHub releases page
// (2026-12-07). tools/refresh-known-release.mjs rebuilds after it moves it.
const download = createRequire(import.meta.url)(join(ROOT, "download.js"));
function directDownloads(html) {
  const groups = download.groupAssets(download.KNOWN_RELEASE.assets);
  return html.replace(/<a\b[^>]*\bdata-dl-(?:slot|alt)="([^"]+)"[^>]*>/g, (tag, slot) => {
    const asset = download.resolveSlot(groups, slot);
    if (!asset) return tag; // leave the releases page as the markup shipped it
    return tag.replace(/\bhref="[^"]*"/, `href="${asset.url}"`).replace(/\s+target="_blank"/, "");
  });
}

// title, meta description, and how deep the page sits from the repository root
const PAGES = [
  {
    src: "design/Main.dc.html",
    out: "index.html",
    up: "./",
    path: "/",
    // Search titles about 50-60 characters, descriptions about 140-160, in a
    // student's words, each page different (2026-12-07: what the app is now --
    // Lock In, a world that grows, friends). tests/seo.test.js holds the lengths.
    // 2026-12-18: the agreed sentence ("Every hour you focus grows your own cozy
    // world. Bring your friends.") is the share card's title and leads the description.
    title: "Makullveny | Cozy study timer that grows your own world",
    headline: "Makullveny: every hour you focus grows your own cozy world",
    desc:
      "Every hour you focus grows your own cozy world. Bring your friends. Press Lock In, grow a flower, build your base in Selah. Free on iPhone and computer.",
    preload: ["assets/site/ov-bough-top-left.webp", "assets/site/hero-selah-am.jpg"],
    ld: true // the JSON-LD below (STRUCTURED)
  },
  {
    src: "design/FeaturesPage.dc.html",
    out: "features/index.html",
    up: "../",
    path: "/features/",
    // 2026-12-18: the simple story first (classes, Lock In, the world, friends), the tools after.
    title: "How Makullveny works: Lock In, your world, your friends",
    desc:
      "Your classes, a Lock In that grows a flower, a cozy world of your own in Selah, and friends on one timer. Then notes, flashcards and the small tools.",
    preload: []
  },
  {
    src: "design/ThemesPage.dc.html",
    out: "themes/index.html",
    up: "../",
    path: "/themes/",
    title: "Cozy study room themes, free and paid · Makullveny",
    desc:
      "Cozy rooms for Makullveny, one by one: four free with the app, six in the Candle bundle and seven hand-illustrated rooms. See each room before you pick.",
    preload: []
  },
  {
    src: "design/NewsPage.dc.html",
    out: "updates/index.html",
    up: "../",
    path: "/updates/",
    title: "What is new: every release, newest first · Makullveny",
    desc:
      "Every published Makullveny release, newest first, in plain words: what changed in the study app on iPhone and on Windows, macOS and Linux.",
    preload: []
  }
];

// The one address search engines and share cards should use (CNAME; the bare
// domain redirects here). The share picture is a real capture: Selah with the
// focus timer, 1200x630, the size every share card expects.
const ORIGIN = "https://www.makullveny.com";
const SHARE_IMAGE = {
  src: ORIGIN + "/assets/og-card.jpg",
  alt: "Selah in Makullveny: a little world of trees and a lit house, beside a 25 minute focus timer"
};

// What the front page tells a search engine or an AI answer, as JSON-LD. Only
// facts the page itself states: free, the App Store address, the systems it
// runs on, who makes it. NEVER a rating, a review or a count it cannot prove.
const APP_DESC =
  "Every hour you focus grows your own cozy world. Bring your friends. Makullveny is a cozy study app for students: press Lock In to start a focus timer with a goal, the app keeps your hours, and every finished session grows a flower for Selah, a little world of your own. Study with friends on one timer. Made by Christians, for everyone.";
const STRUCTURED = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": ORIGIN + "/#org",
      name: "TDG — The Disciples of God",
      alternateName: "TDG",
      url: "https://tdg-org.github.io/TDG-Site/",
      logo: ORIGIN + "/assets/tdg-logo-mark.png",
      email: "hello@makullveny.com"
    },
    {
      "@type": "WebSite",
      "@id": ORIGIN + "/#website",
      url: ORIGIN + "/",
      name: "Makullveny",
      inLanguage: "en",
      publisher: { "@id": ORIGIN + "/#org" }
    },
    {
      "@type": "MobileApplication",
      "@id": ORIGIN + "/#iphone-app",
      name: "Makullveny",
      description: APP_DESC,
      operatingSystem: "iOS",
      applicationCategory: "EducationalApplication",
      url: "https://apps.apple.com/app/id6822058954",
      installUrl: "https://apps.apple.com/app/id6822058954",
      image: ORIGIN + "/assets/icons/icon-512.png",
      screenshot: SHARE_IMAGE.src,
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@id": ORIGIN + "/#org" }
    },
    {
      "@type": "SoftwareApplication",
      "@id": ORIGIN + "/#desktop-app",
      name: "Makullveny for Windows, macOS and Linux",
      description: APP_DESC,
      operatingSystem: "Windows, macOS, Linux",
      applicationCategory: "EducationalApplication",
      url: ORIGIN + "/#download",
      downloadUrl: "https://github.com/TDG-Org/makullveny-releases/releases/latest",
      image: ORIGIN + "/assets/icons/icon-512.png",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@id": ORIGIN + "/#org" }
    }
  ]
};
// "<" written as \u003c, so no string in it can ever close the script early
const jsonLd = (data) =>
  `\n    <script type="application/ld+json">\n${JSON.stringify(data, null, 2).replace(/</g, "\\u003c").replace(/^/gm, "    ")}\n    </script>`;

// The site's own copies of Lora and Manrope (tools/make-fonts.py), so the first
// paint waits on nobody else's server. Cormorant Garamond, the Home button's
// words, is asked for by site.js after the page has loaded: nothing needs it
// until the button is pressed.
const fonts = (u) =>
  `<link rel="preload" as="font" type="font/woff2" href="${u}assets/site/fonts/manrope.woff2" crossorigin>
    <link rel="preload" as="font" type="font/woff2" href="${u}assets/site/fonts/lora.woff2" crossorigin>
    <style>
      @font-face { font-family:"Lora"; src:url("${u}assets/site/fonts/lora.woff2") format("woff2"); font-weight:400 700; font-style:normal; font-display:swap; }
      @font-face { font-family:"Lora"; src:url("${u}assets/site/fonts/lora-italic.woff2") format("woff2"); font-weight:400 700; font-style:italic; font-display:swap; }
      @font-face { font-family:"Manrope"; src:url("${u}assets/site/fonts/manrope.woff2") format("woff2"); font-weight:400 800; font-style:normal; font-display:swap; }
      /* site.js marks a [data-ambient] section that is off the screen */
      .is-away, .is-away *, .is-away::before, .is-away::after, .is-away *::before, .is-away *::after { animation-play-state:paused !important; }
    </style>`;

// The widths tools/make-images.mjs made of each capture. An <img> in an
// artboard names the original; what is served offers the copies and lets the
// browser take the one that fits. Say `sizes` on the <img> when the picture is
// not about half the page on a computer and nearly all of it on a phone.
const WIDTHS = JSON.parse(readFileSync(join(ROOT, "assets/site/r/manifest.json"), "utf8"));
const SIZES = "(max-width: 820px) 92vw, 640px";
const srcset = (file, up) =>
  (WIDTHS[file] || [])
    .map((w) => `${up}assets/site/r/${file.replace(/\.\w+$/, "")}-${w}.webp ${w}w`)
    .join(", ");

function head(page) {
  const u = page.up;
  const preloads = page.preload
    .map((p) => {
      const set = srcset(p.replace("assets/site/", ""), u);
      return set
        ? `\n    <link rel="preload" as="image" imagesrcset="${set}" imagesizes="${SIZES}" fetchpriority="high">`
        : `\n    <link rel="preload" as="image" href="${u}${p}" fetchpriority="high">`;
    })
    .join("");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="description" content="${page.desc}">
    <link rel="canonical" href="${ORIGIN}${page.path}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Makullveny">
    <meta property="og:url" content="${ORIGIN}${page.path}">
    <meta property="og:title" content="${page.headline || page.title}">
    <meta property="og:description" content="${page.desc}">
    <meta property="og:image" content="${SHARE_IMAGE.src}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${SHARE_IMAGE.alt}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${page.headline || page.title}">
    <meta name="twitter:description" content="${page.desc}">
    <meta name="twitter:image" content="${SHARE_IMAGE.src}">${page.ld ? jsonLd(STRUCTURED) : ""}
    <!-- The default headline is the page title; iOS still uses the app name
         below for its Home Screen tile. The full descriptor stays in the
         meta description, where a search result reads it. -->
    <title>${page.title}</title>
    <meta name="apple-mobile-web-app-title" content="Makullveny">
    <meta name="application-name" content="Makullveny">
    <!-- The iPhone app (App Store, since 2026-11-19): Safari on an iPhone
         offers it in a small banner at the top of the page. -->
    <meta name="apple-itunes-app" content="app-id=6822058954">
    <!-- assets/icons/ is the square, opaque family drawn by tools/make-icons.mjs.
         cabin-icon.png is a ROUND crop and is wrong for every install surface:
         iOS composites apple-touch-icon on BLACK before applying its own mask,
         so those transparent corners come back as black wedges. -->
    <link rel="icon" type="image/png" sizes="32x32" href="${u}assets/icons/favicon-32.png">
    <link rel="icon" type="image/png" sizes="192x192" href="${u}assets/icons/icon-192.png">
    <link rel="icon" type="image/png" sizes="16x16" href="${u}assets/icons/favicon-16.png">
    <link rel="apple-touch-icon" sizes="180x180" href="${u}assets/icons/apple-touch-icon.png">
    <meta name="theme-color" content="#100d0a">
    <link rel="manifest" href="${u}site.webmanifest">${preloads}
    ${fonts(u)}
    <link rel="stylesheet" href="${u}bless.css">
    <link rel="stylesheet" href="${u}account/me.css">
`;
}

// The hero slides, and the window title the rotator writes for each. This
// list also decides how many dots get written out, so it has to stay the
// same length as the .rot images in the artboard and as TITLES in site.js.
const SLIDE_TITLES = [
  "Selah: Study Grounds · golden hour",
  "Makullveny — Today",
  "Study Hall — Plan",
  "Classes — Calendar",
  "Makullveny — Friends",
  "Selah — Your collection",
  "Selah: Study Grounds · night",
  "Import Desk — Connect a calendar"
];

function build(page) {
  let s = readFileSync(join(ROOT, page.src), "utf8");

  // ── the canvas scaffolding ───────────────────────────────────────────────
  const style = s.slice(s.indexOf("<helmet>") + 8, s.indexOf("</helmet>"));
  const bodyStart = s.indexOf("</helmet>") + 9;
  const bodyEnd = s.indexOf("</x-dc>");
  let body = s.slice(bodyStart, bodyEnd);
  // whatever sits between </x-dc> and the logic block -- the lightbox
  const after = s.slice(bodyEnd + 7, s.indexOf("<script data-dc-script"));
  body += after;

  // the fonts link lived in the helmet; the head writes its own
  const css = style.replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, "").trim();

  // ── the holes the logic used to fill ─────────────────────────────────────
  // The rotator drove five images and five captions off one index. site.js
  // does the same, reading the slide number from data-slide.
  body = body.replace(/\s*style="opacity: \{\{o(\d)\}\}"/g, (_m, n) => ` data-slide="${n}"`);
  body = body.replace("{{ title }}", SLIDE_TITLES[0]);
  // the dots were an <sc-for>; write them out flat
  body = body.replace(
    /<sc-for list="\{\{dots\}\}"[\s\S]*?<\/sc-for>/,
    SLIDE_TITLES.map(
      (t, n) =>
        `<button class="rot-dot" type="button" data-on="${n === 0 ? "true" : "false"}"` +
        ` aria-label="Show ${t.replace(/"/g, "&quot;")}"></button>`
    ).join("\n          ")
  );
  // <sc-if> gated the lightbox on state; site.js owns its visibility instead
  body = body.replace(/<sc-if value="\{\{ zooming \}\}"[^>]*>/g, "");
  body = body.replace(/<\/sc-if>/g, "");
  body = body.replace('src="{{ zoom }}"', 'src="" hidden');
  // The overlay itself ships hidden too: site.js shows it on a click. Without
  // this a page read with scripts blocked was covered edge to edge by an empty
  // dark lightbox ("Click anywhere to close"), and nothing under it could be read.
  body = body.replace(/<div class="lightbox"(?![^>]*\bhidden\b)/g, '<div class="lightbox" hidden');
  body = body.replace('alt="{{ zoomAlt }}"', 'alt=""');
  body = body.replace(/\s*onClick="\{\{[^}]*\}\}"/g, "");
  body = body.replace(/\{\{[^}]*\}\}/g, "");

  // ── pictures ─────────────────────────────────────────────────────────────
  // Only the first hero slide is on the page from the start; site.js brings the
  // others in one ahead of the reader, so nobody downloads eight to see one.
  body = body.replace(/<img\b[^>]*?\bsrc="([a-z0-9._-]+\.(?:jpg|webp))"[^>]*>/g, (tag, file) => {
    const slide = /\bdata-slide="(\d)"/.exec(tag);
    const waits = slide && slide[1] !== "1";
    const set = srcset(file, page.up);
    if (set) {
      const sizes = /\bsizes="/.test(tag) ? "" : ` sizes="${SIZES}"`;
      tag = tag.replace(/\bsrc="/, `${waits ? "data-srcset" : "srcset"}="${set}"${sizes} src="`);
    }
    return waits ? tag.replace(/ src="([^"]+)"/, ` data-src="${page.up}assets/site/$1"`) : tag;
  });

  // ── paths ────────────────────────────────────────────────────────────────
  // poster= and the video types too: the Lock In loop is a <video>.
  body = body.replace(/(src|poster)="([a-z0-9._-]+\.(?:jpg|webp|png|gif|mp4|webm))"/g, `$1="${page.up}assets/site/$2"`);
  body = body.replace(
    /url\(&quot;([a-z0-9._-]+\.(?:jpg|webp|png))&quot;\)/g,
    `url(&quot;${page.up}assets/site/$1&quot;)`
  );
  const cssOut = css.replace(
    /url\((["']?)([a-z0-9._-]+\.(?:jpg|webp|png))\1\)/g,
    `url($1${page.up}assets/site/$2$1)`
  );

  // The reasons live in the artboard; a reader's phone should not download them.
  const lean = cssOut.replace(/\/\*[\s\S]*?\*\//g, "").replace(/[ \t]+$/gm, "").replace(/\n{2,}/g, "\n");

  if (page.out === "index.html") body = directDownloads(body);

  const html =
    head(page) +
    "    " +
    lean +
    "\n  </head>\n  <body>\n" +
    body.trimEnd() +
    // Deferred scripts run in document order, so the release data is always
    // defined before site.js draws the three cards on the front page.
    "\n\n" +
    (page.out === "index.html" ? '    <script src="./updates/updates-data.js" defer></script>\n' : "") +
    (page.out === "updates/index.html" ? '    <script src="./updates-data.js" defer></script>\n' : "") +
    // Themes page has no feed, but its footer prints the version number, which
    // site.js fills from this same array.
    (page.out === "themes/index.html" ? '    <script src="../updates/updates-data.js" defer></script>\n' : "") +
    `    <script src="${page.up}site.js" defer></script>\n` +
    (page.out === "themes/index.html" ? '    <script src="./themes.js" defer></script>\n' : "") +
    // who is signed in on this website: the avatar in the top bar
    `    <script src="${page.up}account/me.js" defer></script>\n` +
    (page.out === "index.html" ? '    <script src="./download.js" defer></script>\n' : "") +
    (page.out === "index.html" ? '    <script src="./live-count.js" defer></script>\n' : "") +
    (page.out === "updates/index.html" ? '    <script src="./updates.js" defer></script>\n' : "") +
    "  </body>\n</html>\n";

  const dest = join(ROOT, page.out);
  // --check writes nothing: it says whether the committed page is exactly what
  // the build makes, so an edit made only in the built HTML (which the next
  // run would wipe) is caught by tests/seo.test.js.
  if (CHECK) {
    const same = existsSync(dest) && readFileSync(dest, "utf8") === html;
    return { out: page.out, bytes: html.length, same };
  }
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, html);
  return { out: page.out, bytes: html.length, same: true };
}

const CHECK = process.argv.includes("--check");
let stale = 0;
for (const page of PAGES) {
  const r = build(page);
  if (!r.same) stale++;
  console.log(`${r.out.padEnd(20)} ${(r.bytes / 1024).toFixed(1)} KB${CHECK ? (r.same ? "  in step" : "  DIFFERS from its source") : ""}`);
}
if (CHECK && stale) {
  console.error(`${stale} built page(s) differ from design/: edit the artboard or this tool, then run node tools/build-site.mjs`);
  process.exit(1);
}
