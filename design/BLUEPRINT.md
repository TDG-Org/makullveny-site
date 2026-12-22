# How the site looks and reads: the blueprint

One idea runs the site: **the page is an evening at your desk.** You arrive at
golden hour, you focus, your world grows, night falls, and the lamp is on in the
cabin where you download it. Warm, hand-drawn, quiet, and fast on an old laptop.

## Files that are changed somewhere else

These are byte-for-byte copies of the app's files. Change them in the app repo and
copy them here, or the two drift apart: `read/public-book-scene.js`,
`read/public-book-scene.css`, `u/profile-view.js`, `u/profile-view.css`,
`guide/cover-art.js`, `room/studyPlaces.js`, `room/teamNameCheck.js`.

- `u/themes.css` is printed out of the running app, never edited by hand.
- `bless.css`: only the block between its "copied from TDG-Site" and "end of the copy"
  comments is a copy (of TDG-Site). The rules above and below it belong to this site.
- `terms/index.html` is generated (`tools/build-terms.mjs`): restyle it through `legal.css`.
- Never change the words of a legal page (`privacy/`, `terms/`, `community-guidelines/`)
  unless the owner asks for that exact change.

## What the base already gives every page

- Lora and Manrope as small `.woff2` files (111 KB for all three),
  preloaded on the built pages. No Google Fonts request before a page is loaded.
- `tools/make-images.mjs`: WebP copies of every capture at 480/800/1200/1600 in
  `assets/site/r/`. On the built pages an `<img src="x.jpg">` in an artboard gets
  its `srcset` by itself; write `sizes="..."` when it is not about half the page.
- `assets/site/mark-96.webp` (2 KB) for the logo; `mark.webp` is 142 KB, too heavy for a page.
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
scenery, the real app captures. The hero's sentence is the owner's own and stays.

Leave out, because it is what makes a page look machine-made:

1. **The small label over a heading** (WHY IT EXISTS, ON IPHONE).
2. **The half-amber-italic headline.** Only the front page hero keeps one.
3. **Rows of same-size cards** with a heading and a line. Say it as a sentence, a
   list with real rhythm, or a picture with words beside it.
4. **Emoji as icons** in headings and cards.
5. **Everything centred.** Left is the default. Centre one short thing at a time.
6. **The same fade-up on every block.** One authored moment per page. The rest is
   simply there.
7. **The same screenshot twice**, or one shrunk until it cannot be read.
8. Glows, glass and pills that mean nothing.

What good looks like: one memorable moment made from the product's own art; pictures big enough to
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

For the words on the site: plain and short, the way a friend would say it. No em dashes in new copy. Only what
the released app does (the newest entries in `updates/updates-data.js`): no feature
from the app's `main` that is not out, no reviews, no invented numbers. The only count
of students is the front page's live one, which is real and hides itself below three.
Facts stay facts: rewording is fine, changing a price, a version or a promise is not.

## Done means

- The artboard and its built page are committed together (`node tools/build-site.mjs`).
- `node --test tests/*.test.js` is green. A test that pins markup you meant to change is
  updated with a reason, never deleted to pass.
- A page whose look or weight changed is inside its budget, and has been looked at at
  390 and 1440 wide, plus 820 for the four built pages.
