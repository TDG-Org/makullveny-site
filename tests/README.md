# Tests

Run with:

```
node --test
```

No dependency, no build step — Node's own built-in test runner, matching
this repo's rule that it never gains a package.json full of devDependencies.
(`node --test tests/` with an explicit trailing-slash path did not resolve
correctly in this environment; bare `node --test` auto-discovers every
`*.test.js` file and is what's documented here and is what CI, if any is
ever wired up for this repo, should call.)

## What's covered here

### `reader-contract.test.js` — the original contract surface

Exercises every DOM-free function in `read/read.js`: token parsing from the
URL fragment, the accent-name-to-color lookup (never trusts a raw color from
the network), schema/format classification (the "unsupported schema version"
refusal), and the HTTP-status-to-reader-message mapping (confirming
404-family causes are worded identically, and that a paused share never leaks
*why* it's paused).

### `profile-page.test.js` — the profile link page (`u/`)

A student's profile link, `https://www.makullveny.com/u/#<token>`, made in
the app. Pins the token parse, the one pinned origin (the same list as
`read/read.js`, and the same `connect-src`), `shapeProfile` keeping only what
the page draws (never an id, an email or a room), the rolling seven-day week
(weekend columns only when used, hours fitted, overlaps side by side), one
not-found sentence for revoked / unknown / malformed, and that the page holds
no key and writes nothing as markup.

### `group-page.test.js` — a friend group's calendar link (`g/`)

A group calendar's share link, `https://www.makullveny.com/g/#<token>`, made
by the group's owner in the app. Pins the same token parse and the same one
pinned origin as `u/` and `read/` (and the same `connect-src`, no key),
`shapeGroup` keeping only names, colour slots and `{t, s, e, k}` items (never
an id, a username, a room or a course colour), the theme key picking only
one of `u/themes.css`'s themes, four distinct person colours whose ink always
reads, the rolling week (everyone in one column, split only on overlap) and
the five-week month, one not-found sentence, and that `404.html` moves an old
`/g/<token>` link (the app's shape before 2026-09-30) to `/g/#<token>` and
nothing else — run through the 404's real inline script.

### `guide-page.test.js` — a shared Study Guide (`guide/`)

A Study Guide link, `https://www.makullveny.com/guide/#<token>`, made in the
app. Pins the 43-character token, the app deep link, the one pinned origin,
`shapeGuide` keeping a hostile guide as plain text and dropping every key it
does not draw, the size caps, an author's username refused (never cleaned)
when it is not a username, one wording for a stopped or hidden link, a
progress key that never holds the token, steady quiz order, no HTML from a
string in `guide.js`, the strict CSP and `noindex`, the `404.html` route and
the stripped demo guide.

### `room-page.test.js` — a Study Place's guest door (`room/`)

`https://www.makullveny.com/room/#<token>`, the link a Study Team member
shares so someone with no account can sit in the session. The page itself is
run (`room/room.js` `mount()`) against a fake fetch, a memory sessionStorage
and a small stand-in DOM written in the test file, so no dependency is added.
Pins: the peek drawing the place and who is there (faces, never letters); a
bad name refused before any request, with the app rule's own message; Join
sending exactly `{ verb: "join", token, name, avatar }` to the one keyless
edge function (`mak-room`), once however often it is pressed; every "not
open" answer (gone, a function that is not deployed, a refusal, a malformed
body, an unknown place) becoming one card with none of the server's words;
`removed` clearing the seat and never showing the form again for that link;
a reload keeping the seat; reactions and reports sending presets only; **no
text input or textarea anywhere in the joined room**; the countdown on the
server's clock and the endless room's "No timer"; reading every 10 seconds
only while the tab is visible; the one pinned address
(`<origin>/functions/v1/mak-room` and no other path), the CSP, a config with
**no key field at all**, and **no request ever carrying an `apikey` or
`Authorization` header** (the fake fetch notes any header but `Content-Type`
and the file's last test fails on one, even when a config is handed a key);
and that `?demo=1` is the only thing that swaps the network out.

### `iphone.test.js` — the iPhone app on the site

One App Store address everywhere (`https://apps.apple.com/app/id6822058954`),
the site's own "Download on the App Store" button with no Apple badge or logo
and nothing fetched from Apple, Safari's `apple-itunes-app` banner on every
page a student lands on, `download.js` telling an iPhone, an Android phone and
a tablet apart (an iPhone's hero button becomes the App Store button; only the
right note shows; a computer is unchanged), no "desktop software" line and no
Android or iPad promise, the six iPhone captures with their size and alt text,
and the release list keeping the iPhone's 2.331.0 apart from the desktop's
2.328.4 (the pages print the desktop version as the latest).

### `invite-page.test.js` — a friend's invite (`i/`)

The app's invite-code alphabet and `makullveny://invite/<CODE>`, the code only
ever from the fragment, a broken link showing no code, the App Store first and
then a computer, the strict CSP of `t/`, `404.html` moving `/i/<CODE>`, and the
page staying honest while invites are unreleased: no gift, no bench, no code
box promised.

### `reader-hardening.test.js` — what was added when the viewer was tightened

**The outbound-origin allowlist.** `apiOriginAllowed()` accepts only the one
pinned Supabase origin, bare or with a path, and refuses plain `http`, a
different project on the same platform, a non-URL, an empty string, a
protocol-relative or relative path, and — the case that motivates comparing
parsed *origins* rather than doing a prefix test —
`https://<project>.supabase.co.evil.com`, which starts with the real host.

**The exact cover colour** (`coverFromSnapshot`), a contract shared with the
private app. Seven hand-computed cases pin the derived edge and ink for pure
black, pure white, a walnut brown, a light mint, a near-zero triplet (the
two-digit zero pad), and a pair straddling the ink threshold at 149993 and
150107 — so both ink branches are covered from either side. Fourteen
rejections confirm the single canonical spelling: uppercase, mixed case,
three-digit shorthand, `rgb()`, `rgba()`, a `url()`, a trailing declaration,
a named colour, eight-digit hex, padded whitespace, `""`, a missing field,
`null` and a number all fall back to the legacy accent palette instead. The
expectations are written out by hand rather than recomputed from the
implementation, because a test that recomputes a formula from the code it is
testing passes even when the formula is wrong.

**What a server may not tell a visitor.** No `stateForStatus` message names
an internal cause; a snapshot carrying `reason`, `code`, `plan`, `quota`,
`egress` and `delivery` gets none of them into any rendered string; and a
source scan fails the moment any viewer file — `read.js`, `book-scene.js`,
`public-book-scene.js`, `blueprint.js` — so much as *reads* one of those
properties, which covers the fields nothing renders yet. Four exact shapes are
exempt, each pinned to its one file: the reader's own report form going out
(`input.code`, `input.reason`), the scene's own code `<input>` (`els.code`),
and the report endpoint's refusal token (`answer.code`). That last one is only
safe because `refusalSentence()` turns it into one of the scene's own fixed
sentences, and the same test fails if that function ever returns anything but
a string literal.

**Clamping.** `displayName` is bounded at 200 characters on the way into the
`article:author` meta tag (it used to go in unbounded) and in the on-page
byline; title, description and handle are bounded too, and a `null` snapshot
never throws.

**Wiring regressions**, checked against the source because they are the kind
of defect that leaves no runtime trace: the malformed-body path takes its
tone from the status map instead of a hardcoded one; the Print button is
actually unhidden somewhere, so `read.css`'s `@media print` block is
reachable; no viewer file logs anything or puts the token in a query string, a text
node or a link, and none but `read.js` touches storage or `postMessage`; every `sessionStorage` and `replaceState`
access sits inside a `try`; both renderers export their teardown (`blueprint.js`'s
`teardown()`, the scene's `destroy()`) and install no listener outside their
tracked `on()` helper, while `book-scene.js` installs none and mounts the
scene only once; `scene.css` answers
`prefers-reduced-transparency` with no `rgba()` or `backdrop-filter` left in
that block; and the home page actually links `/updates/`.

**Two cross-file consistency checks**, which no single-module test could see:
the CSP `connect-src` directive in `read/index.html` must list exactly the
origins `ALLOWED_API_ORIGINS` permits (change one, the other fails), and the
committed `read/config.js` must carry an empty `publishableKey` and no key of
any kind, and its `apiUrl` must be empty or on an origin `ALLOWED_API_ORIGINS`
permits. The URL is committed on purpose: this is GitHub Pages with no deploy
step to fill it in, and the same origin is already pinned in `read.js` and the
CSP. A key never is, because this repository is public.

## What's covered elsewhere, and why

The DOMParser-based sanitizer (book pages) and the hand-built SVG blueprint
renderer both need a real DOM. Rather than add jsdom (or any dependency) to
this static-site repo just to test them, that coverage lives in two places
that already have what they need:

1. **The private Makullveny app's test suite** already runs 30+ hostile-markup
   cases through this exact sanitizer logic under jsdom
   (`tests/publicReaderSecurity.test.js` there) — that repo already carries
   jsdom as a devDependency for its own Electron testing, so this is the one
   place a real DOM costs nothing extra.
2. **Manual verification in a real browser**, done as part of building this
   feature: a fixture snapshot containing
   `<script>window.hacked=true</script><img src=x onerror=alert(1)>` was
   rendered through the actual `read/index.html` + `book.js` (the flat viewer
the book scene replaced on 2026-09-08), and neither the
   script nor the `onerror` executed — the script's text became inert page
   text (the sanitizer's documented "keep the words, drop the wrapper"
   behavior) and the image vanished entirely. Both book and blueprint
   renderers were also checked at desktop, tablet, and mobile widths; see the
   session's completion report for the full list of what was exercised.

If this repo ever adds real browser automation for CI, that is where a
fixture-parity suite (feeding the exact contract shapes from
`docs/decisions/sharing/2026-09-03-published-snapshots.md` and the
2026-09-05 migrations through the real renderer) belongs.
