# The December 2026 polish: blueprint

One idea runs the site: **the page is an evening at your desk.** You arrive at
golden hour, you focus, your world grows, night falls, and the lamp is on in the
cabin where you download it. Warm, hand-drawn, quiet, and fast on an old laptop.

The branch is `polish/dec-2026`. Nothing is pushed until the owner says so.

## Who does what

One owner per file. Nobody edits a file on another row.

| Piece | Files |
| --- | --- |
| Base and front page (the lead) | `design/Main.dc.html`, `index.html`, `site.js`, `bless.css`, `download.js`, `tools/*`, `assets/site/fonts/`, `design/BLUEPRINT.md`, `README.md` |
| Features | `design/FeaturesPage.dc.html`, `features/` |
| Themes and Updates | `design/ThemesPage.dc.html`, `design/NewsPage.dc.html`, `themes/`, `updates/` |
| Shared links: room, guide, reader | `room/room.css`, `room/room.js`, `room/index.html`, `room/art/`, `guide/guide.css`, `guide/guide.js`, `guide/index.html`, `read/read.css`, `read/read.js`, `read/index.html`, `read/book-scene-site.css` |
| Account, profiles, invites, small pages | `account/`, `auth/`, `open/`, `checkout/`, `pay/`, `u/` (not the copies), `profile/`, `g/`, `t/`, `i/`, `team/`, `school/`, `invite-card.js`, `support/`, `privacy/`, `terms/`, `community-guidelines/`, `legal.css`, `404.html` |

**Byte-for-byte copies of the app. Never edit them:** `bless.css`,
`read/public-book-scene.js`, `read/public-book-scene.css`, `u/profile-view.js`,
`u/profile-view.css`, `u/themes.css`, `guide/cover-art.js`, `room/studyPlaces.js`,
`room/teamNameCheck.js`. `terms/index.html` is generated (`tools/build-terms.mjs`):
restyle it through `legal.css` only. Never change the words of a legal page.

## What the base already gives every page

- Lora and Manrope as small `.woff2` files (111 KB for all three, were 585 KB),
  preloaded on the built pages. No Google Fonts request before a page is loaded.
- `tools/make-images.mjs`: WebP copies of every capture at 480/800/1200/1600 in
  `assets/site/r/`. On the built pages an `<img src="x.jpg">` in an artboard gets
  its `srcset` by itself; write `sizes="..."` when it is not about half the page.
- `assets/site/mark-96.webp` (2 KB) for the logo. `mark.webp` is 142 KB: do not use it.
- `data-ambient` on a section: its looping animations pause while it is off screen.
- `node tools/measure-site.mjs <page> --view=d --out=<folder> --full` weighs a page,
  checks smoothness, overflow and errors, and takes its picture.

## Budgets, checked with the measuring tool

- Before scrolling: front page and Features under 1 MB, Themes under 800 KB, every small page under 300 KB.
- Layout shift under 0.02. Nothing wider than the screen at 320, 390, 820 and 1440.
- Scrolling on the slowed CPU: median about 16.7 ms, 95th percentile under 25 ms.
- No more than about 12 animations running at once; none running off screen.
- Animate only `transform` and `opacity`. No animated blur, shadow or gradient.
  At most one `backdrop-filter` per screen. No `mix-blend-mode` on something that moves.
- `prefers-reduced-motion`: everything still, everything visible.

## The look

Keep: the dark walnut to deep-teal to ember journey, Lora for headings, Manrope for
words, amber for the one main action, sage for the quiet voice, the painted
scenery, the real app captures. The hero's sentence is the owner's. Keep it.

Take out, because it is what makes a page look machine-made:

1. **The small label over a heading** (WHY IT EXISTS, ON IPHONE). Delete it.
2. **The half-amber-italic headline.** Only the front page hero keeps one.
3. **Rows of same-size cards** with a heading and a line. Say it as a sentence, a
   list with real rhythm, or a picture with words beside it.
4. **Emoji as icons** in headings and cards.
5. **Everything centred.** Left is the default. Centre one short thing at a time.
6. **The same fade-up on every block.** One authored moment per page. The rest is
   simply there.
7. **The same screenshot twice**, or one shrunk until it cannot be read.
8. Glows, glass and pills that mean nothing.

Put in: one memorable moment made from the product's own art; pictures big enough to
read; section heights that vary; real states for hover, press, keyboard focus and
loading; text selection and focus rings in the palette; `text-wrap: balance` on
headings and `pretty` on paragraphs; body lines of 45 to 70 characters.

Motion: 120-200 ms for a press or hover, 300-600 ms for an entrance,
`cubic-bezier(.2,.8,.2,1)`. A press answers at once (`scale(.98)`). Exits are
quicker than entrances. Nothing bounces for its own sake.

**One top bar on all four built pages:** Selah, iPhone, Features, Themes, News,
then Sign in and Download. From a deeper page the first two are `../#selah` and
`../#iphone`.

## Words

Plain and short, the way a friend would say it. No em dashes in new copy. Only what
the released app does (desktop v2.450.15, the iPhone app): no feature from the app's
`main` that is not out, no counts of users, no reviews, no invented numbers. Facts
stay facts: rewording is fine, changing a price, a version or a promise is not.

## Done means

`node tools/build-site.mjs` run and committed with its artboard,
`node --test tests/*.test.js` all green (a test that pins markup you meant to change
is updated with a reason, never deleted to pass), the budgets measured, and the page
looked at at 390 and 1440, plus 820 for the big pages.

## The clearing that grows, and the side margin (2026-12-28)

- **The scroll moves the scene.** Camera, building size, bars, flowers and night are animations tied to the scroll itself (`ViewTimeline` in `site.js`), of `transform` and `opacity` only, so the graphics card draws them and the page's own work can not make them stutter. Older browsers run the same animations, set from the scroll position. Never write a style on every scroll event, and never animate a live blur: the lamp's rays are a baked picture. Only a change of shape is timed, and the next building comes in over the last one, which stays solid until it is covered. Four fixed steps stood still and then jumped.
- **The shadows are the app's own.** `tools/make-selah-scene.mjs` calls the app's shadow functions (`castVolumeCapsules` in `src/game/selahScene.js`), so a thing casts as a solid body from its measured floor. Never bend the flat picture over: a tall library then throws a thin wedge from one corner. The library and flower pictures are twice as wide and 30% taller than the drawing to hold it (`--room` in the sheet): change both together. Nothing tall stands where the library's shadow falls.
- **Nothing is cut off at any width** (2027-01-02). A row that does not fit becomes two rows, never a strip to swipe. Where a small screen shows only part of a picture, the part is a whole card with all its edges.
- **Everything that opens, glides** (owner, 2027-01-02). `site.js` animates every `<details>` and picker with one curve; a new one gets it for free. Press again midway and it turns round. Reduced motion opens at once.
- **Dragging the window's edge stays light.** While the size changes, `site.js` sets `.is-resizing` and the parts far from view stop laying out; the words being read stay put.
- **App pictures are one set.** A new released look means all of them again: desktop, film and iPhone. Selah is photographed with its seasons switched off, or snow and lights date the page.
- **One side margin, `--gut`,** on the front page, Features, Themes and News. Never a number of pixels beside it.
