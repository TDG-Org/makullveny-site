# Makullveny Site

The public site for **Makullveny**, a free, local-first study app for students:
a desktop app for Windows, macOS and Linux, and an iPhone app on the App Store
(https://apps.apple.com/app/id6822058954, live since 2026-11-19). No build step,
published from the repository root through GitHub Pages.

This repo deliberately does **not** contain the Makullveny app source.
It is the marketing site and nothing else, so everything here is safe to read.

Expected URL once Pages has deployed:

`https://tdg-org.github.io/makullveny-site/`

## The pages

| Path | What it is |
| --- | --- |
| `index.html` | The front page, short on purpose, in the order that matters: hero, Selah (a clearing that holds still while the scroll grows it from book shack to library to night), Lock In, the day planned from one calendar link, Friends, the iPhone app, what is free and private, the download (the App Store first, then the desktop steps) and who makes it |
| `features/` | Every app and tool, with its pictures: Notes, Study Hall, Import Desk, a photo into cards, File Workshop, Cloud Backpack, Typing Trials, Calculator and Sounds |
| `themes/` | The room-by-room browser: all seventeen rooms, each the real app in that room (Home, Classes, Notes, Plan), with the room's own app icon on its window |
| `account/` | Make a TDG account from the website -- the same account the app uses (see below) |
| `u/` | A student's public profile link, or -- opened with no link while signed in on the website -- the student's own profile |
| `updates/` | Every published release, newest first |
| `read/` | The read-only viewer a shared Makullveny page opens in |
| `profile/` | A student's profile at `/profile/<username>` (the canonical address; `404.html` routes it, and old `/u/#<token>` links land on it too), with Add friend for a signed-in visitor |
| `guide/` | A shared Study Guide, `/guide/#<token>` (`/guide/<token>` is moved there by `404.html`): the guide drawn as a book, then Learn (with a part's timeline, and an "Explain it simpler" switch when the guide has plain words), Cards, Quiz, Mix-ups and Memorize, free with no account (progress stays in this browser). The author top left, the signed-in visitor top right; **Save to my guides** asks for the password once and posts it with the save to ONE keyless edge function, `mak-guide` (the app repo's `supabase/functions/mak-guide`), which keeps no session. `?demo=1` shows the Story of Ruth sample (`guide/demo.js`, stripped by the server's own allow-list). Live since 2026-12-16 |
| `class/` | A class a classmate gave, `/class/#<token>` (the app's `src/classGiftLink.js`): one button to `makullveny://class/<token>`, the way to get the app under it. The page asks no server anything; the app shows the class and adds nothing before a yes |
| `checkout/` | The return page a completed purchase lands on |
| `i/` | A friend's invite, `/i/#<CODE>` (the app's `src/friendInviteModel.js` `inviteUrl`; `/i/<CODE>` is moved there by `404.html`): the code big, the App Store first, then a computer, and `makullveny://invite/<CODE>` for someone who has the app. Invites are not in a released build yet, so it promises no gift and no code box; the app writes this address into a message only once its `SITE_PAGE_LIVE` is flipped |
| `room/` | A Study Place's guest door, `/room/#<token>`: someone with no account picks a name and one of seven faces and sits in a Study Team's session. No free text after joining. `?demo=1` shows it with sample people (`&view=room`, `&view=end`, `&place=<key>`, `&endless=1`, `&people=<n>`). `room/studyPlaces.js` and `room/teamNameCheck.js` are byte-for-byte copies of the app's `src/` files. It posts `{ verb, ... }` to ONE keyless edge function, `mak-room` (`verify_jwt` off, like `mak-share` for `read/`; the app repo's `supabase/functions/mak-room`), and never sends an `apikey` or `Authorization` header: `room/config.js` holds that address and no key. **Not live until `mak-room` is deployed** (until then the page says "This room is not open any more.") On an iPhone or iPad the door also offers **Open in the Makullveny app** (`makullveny://room/<token>`, tried only when pressed; after 1.5 s with the page still in view one line says "Don't have the app? Join right here."). `.well-known/apple-app-site-association` claims `/room/*` for the app's universal links, which do nothing until the app ships the Associated Domains entitlement (`tests/app-site-association.test.js`) |

## Search and share cards

Every public page (the nine in `sitemap.xml`) has its own title, description
and canonical address on `https://www.makullveny.com`, one `<h1>`, and the
same share card: `assets/og-card.jpg`, a real 1200x630 capture of Selah with
the focus timer. The four built pages get theirs from `tools/build-site.mjs`
(which also writes the front page's JSON-LD: TDG, the website, the iPhone app
and the desktop app, from facts the page states and never a rating or a
review), `terms/` from `tools/build-terms.mjs`, and the rest are written by
hand. `robots.txt` welcomes everything but the site's own `design/`,
`tools/` and `tests/`; every private link (`room/`, `read/`, `u/`,
`profile/`, the invites) is `noindex` instead of blocked, so a crawler can
read that. `llms.txt` is the plain summary for AI answers. A new public page
goes in the sitemap and in `tests/seo.test.js`, which checks all of it.

## How the three pages are made

The pages were designed on a Claude Design canvas, and their sources are the
artboards in `design/` — ordinary HTML wrapped in the canvas's own
`<x-dc>`/`<helmet>` tags, with `{{ }}` holes where the canvas's logic used to
fill something in. `tools/build-site.mjs` turns those into the pages served
here:

```bash
node tools/build-site.mjs      # design/*.dc.html  ->  index.html, features/, themes/, updates/
node tools/refresh-known-release.mjs   # after a release: the direct file download.js knows by heart
```

**Its output is committed, and that is on purpose.** GitHub Pages serves this
repository straight from the branch and there is no build step between here and
the internet — so this runs by hand and the result is checked in, exactly the
arrangement `assets/icons/` and `tools/make-icons.mjs` already use. Edit an
artboard, run the script, commit both. Editing the generated HTML directly is
not wrong, but the next run overwrites it.

`site.js` is the other half: the behaviour the canvas's logic class used to
provide, written once for a plain browser — the hero rotator and its captions,
the lightbox, the parallax and the pointer-lit hero, the scroll reveals, the top
bar's ground, and the download controls that light the first-launch panel. None
of it is needed to *read* the site: with that file blocked every picture, every
word and every link still works.

**The Home button** (the cross at the end of the brand, on all three pages) is
the TDG site's own flourish: pressed, the cross turns into a sword and a
sparkle writes *Jesus Loves You*, then runs home again. Its look is
`bless.css`, a byte-for-byte copy of the blessing block in TDG-Site's
`src/components/Nav.css` behind a short adapter that supplies TDG's dark-theme
colours and its Cormorant Garamond words; its press logic is section 7 of
`site.js`. Change it on the TDG side and copy it here, so the two buttons stay
indistinguishable. Every moving part runs on the compositor (152 animations,
none on the main thread). On the two subpages the brand is a page load, so the
press leaves a note and the flourish plays when the front page arrives.

Screenshots live in `assets/site/`, and the scene art they sit on is in
`assets/scenes/`. They are real captures of the app, re-shot by
`tools/capture-app-shots.mjs` and `tools/capture-social-shots.mjs` (both drive
the real app over CDP in a throwaway demo profile; `tools/demo-lived-in.mjs`
gives that student a few weeks of Lock Ins and flowers). Point them at an app
checkout with `MAK_APP=...`, and at a trial folder with `MAK_SHOTS_OUT=...`.
Selah is taken with `--hour=18` (`selah-am`, `collection`) and `--hour=22` (`selah-pm`). The iPhone
pictures are the app repo's own captures (`scripts/appStoreShots/`), made 660 px wide as
`phone-*.webp`. `tools/capture-desk-shots.mjs` takes the Features tools: `lib-*`,
`flashcards`, `typing`, `fileworkshop`, `calculator` and `sounds` (the notebooks are written in
`tools/demo-notebooks.mjs`). When one app picture is old, run all of them before offering to publish.

`updates/updates-data.js` is the only file a new release needs: push one entry
onto `window.MAKULLVENY_UPDATES` and both the archive and the three cards on the
front page follow it.

## Accounts from the website

`account/` makes a TDG account without the app. It is not a second account
system: it posts to `mak-web-signup`, a Supabase function whose source lives in
the app repo (`supabase/functions/mak-web-signup/`), and that function calls
the same GoTrue sign-up the app does, with the same metadata and the same
redirect to `auth/`. So a student who signs up here signs in to the app with
the same username or email and password, and everything else follows.

**The page holds no key.** Like `read/` and `u/` it posts to the one pinned
function origin with no apikey and no Authorization header; the function holds
the project key server-side, never returns a session, answers a known email
exactly like a new one, and refuses browsers on other websites.
`tests/account-page.test.js` pins the origin, the CSP and the absence of a key.

**Signing in on the website is "who am I", not a session.** The same function's
`signin` action checks the password with GoTrue, reads the student's own
profile row *as the student*, ends that session before answering, and returns
three public facts: username, display name, avatar number. `account/me.js`
(loaded on every page) keeps only those in `localStorage` and swaps the top
bar's Sign in button for the avatar, which opens the student's Makullveny
profile at `u/`. With no token in the address, `u/` draws the signed-in
student's own card from those three facts; a profile link from the app
(`u/#<token>`) still shows the classes and calendar the student chose. While
signed in, the page's other account doors ("Make a free account", the
footer's Sign in) lead to the profile too, and get their words back on
sign-out. No password, token or email is ever kept in the browser, so there is
nothing here worth stealing.

## Downloads

**The iPhone app** is one button: the site's own "Download on the App Store"
button (no Apple badge artwork) pointing at
`https://apps.apple.com/app/id6822058954`, in the hero, in the iPhone section
and first in the download section. Every page a student lands on carries
`<meta name="apple-itunes-app" content="app-id=6822058954">` (Safari's banner).
`download.js` tells an iPhone, an Android phone and a tablet apart: on an
iPhone the hero's big button becomes the App Store button and a note says the
App Store is all it needs; an Android phone or a tablet is told what
Makullveny runs on, and nothing more (there is no Android app, and the iPhone
app targets iPhone only). `tests/iphone.test.js` pins all of it.

**The desktop app:** `download.js` fills four slots from the public releases feed — Windows
installer, Windows portable, macOS and Linux — and picks the one matching the
visitor's system for the big card at the top. It degrades to a link to the
releases page when JavaScript is off or nothing has been published yet.

The site also carries the **first-launch instructions**, and they are not
decoration. Windows is not code-signed, so its first run is *More info → Run
anyway*. The Mac build is Developer ID signed and notarized (Apple silicon only)
since October 2026, so macOS asks once, *"downloaded from the Internet" → Open*;
the old *Open Anyway* steps and the `xattr -dr com.apple.quarantine` one-liner
are on the News page (`updates/#older-mac`) for older copies. A person who downloads
the app and cannot open it does not come back, so that block stays above the
fold of the download section with an arrow pointing at it.

## Screenshots

Every screenshot on the site is a real capture of the running app, taken through
the desktop repo's own harnesses rather than mocked up here:

```bash
# in the Makullveny app repo
npm start -- --guide-asset-capture                      # every module, current theme
npm start -- --guide-asset-capture --visual-theme=<key> # the same set, one theme
npm start -- --probe="<expression>" --probe-capture=<file.png>
```

Two rules learned the hard way, both worth keeping:

- **Capture at `--force-device-scale-factor=1.5`.** A 1x capture downscaled into
  a slot the browser renders at 2x is the reason an earlier pass of this site
  looked soft in every single image.
- **Do not crop.** Trim the window border and nothing else. Cropping to "the
  interesting part" is what removed the bookshelf rail from the Library Desk
  shots and left the backgrounds looking wrong.

## Visual direction

The palette is not invented here. It is read out of the app's own
`src/styles/base.css` `:root`, which *is* the Cozy Cabin theme:

| Token | Value | Used for |
| --- | --- | --- |
| `--bg` | `#15120f` | espresso, the page's darkest ground |
| `--accent` | `#d58c4b` | amber, every call to action |
| `--accent-2` | `#8db9ad` | sage-teal, the quiet second voice |
| `--pine` | `#244436` | the green half of the page |
| `--paper` / `--ink` | `#f5e7cf` / `#2d2218` | the app's writing surface |

The page never leaves the dark. It walks espresso → walnut → deep teal → pine →
ember brown → espresso, and every join is a long gradient whose end colour is
exactly the next section's start colour, with a light bleed crossing it. No hard
edges, no wave paths.

Type is **Lora** and **Manrope**, both already shipped in the app's own
`assets/fonts/`. The site serves its own trimmed copies (see Speed).

`design/BLUEPRINT.md` is the plan the pages are held to: the look, the words,
and the size each page may be.

## Speed

Everything here is generated on a Mac and committed; no build runs on GitHub.

```bash
python3 tools/make-fonts.py                       # Lora and Manrope as woff2, only the letters the site uses
node tools/capture-theme-shots.mjs [room keys]      # the Themes page: the released app in every room, four views each
node tools/make-theme-icons.mjs                   # themes/icons.webp, the app's own icon of every room
node tools/make-images.mjs                        # every picture at 480, 800, 1200 and 1600 wide, for srcset
node tools/make-selah-scene.mjs                   # the front page's clearing, from the app's own Selah art
node tools/measure-site.mjs home --view=d,m       # weight, layout shift and frame times, with the server running
```

Run `make-images.mjs` after adding a picture to `assets/site/`, then the build,
which writes the `srcset`. A picture the first screen does not show waits
(`loading="lazy"` or `data-src`), and motion off screen rests (`.is-away`).

## Scenic art

`assets/scenes/makullveny-cabin-layers/` holds the three-plate cabin scene —
sky and ridge, midground conifers with the lit cabin, foreground frame — stacked
in that order and moved at different rates to make the hero-to-page transition.
`assets/scenes/makullveny-cabin-overlays/` holds the boughs, ivy and pine cones
that hang over the section edges. Each has its own `README.md` describing the
stacking order; keep it.

Scenic art is original, deliberately simple 2D illustration: large layered
silhouettes, darkest values at the frame edges, one warm focal light. No
photorealism, no heavy texture, no clutter.

## Icons

`assets/icons/` is the browser and install icon family, and it is **generated
and committed**: run `node tools/make-icons.mjs` after changing the cabin mark,
never as part of a build. Nothing here has a build step and this does not add
one.

The one thing worth knowing before touching it: `apple-touch-icon.png` is
square, opaque and has no corner radius of its own, while `assets/cabin-icon.png`
in the page header is a rounded 512px source with transparent corners. That is not an
inconsistency to tidy up. iOS composites a touch icon on **black** and then cuts
its own squircle out of it, so a round or rounded source arrives on the Home
Screen with black wedges around it. The header icon sits on the page's own
background and is right as it is.

## Local preview

```bash
node tools/serve.mjs
```

Serves the repository root at `http://localhost:4173`.
Use this before publishing a visual pass so screenshots and download links can be checked in-browser.
