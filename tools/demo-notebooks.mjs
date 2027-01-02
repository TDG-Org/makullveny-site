/*
  What the demo student has written, for the Features page pictures: a lab
  book, an essay scroll, a journal, a card box, a blueprint and one study
  guide. Written in the app's own shapes and saved through its own writer, so
  the app opens them like anything a student made. Used by
  capture-desk-shots.mjs, on its throwaway profile only.
*/
const SHEET = { width: 880, height: 560 };
const at = (x, y) => ({ x, y });
const line = (a, b, more = {}) => ({
  mode: "pen", color: "#dfeaf5", opacity: 1, lineWidth: 3, style: "solid", shape: "line", ...SHEET, points: [a, b], ...more,
});
const label = (text, x, y, size = 18, color = "#dfeaf5") => ({ text, x, y, size, color, ...SHEET });

/* A Warren truss: the top and bottom chords, the webs, the supports and the
   dimensions a student would put under it. */
function truss() {
  const low = [140, 290, 440, 590, 740].map((x) => at(x, 360));
  const high = [215, 365, 515, 665].map((x) => at(x, 220));
  const strokes = [line(low[0], low[4], { lineWidth: 4 }), line(high[0], high[3], { lineWidth: 4 })];
  high.forEach((top, i) => strokes.push(line(low[i], top), line(top, low[i + 1])));
  for (const p of [low[0], low[4]]) {
    strokes.push(line(p, at(p.x - 20, p.y + 34)), line(at(p.x - 20, p.y + 34), at(p.x + 20, p.y + 34)), line(at(p.x + 20, p.y + 34), p));
  }
  const amber = { color: "#f1d08a", lineWidth: 2.5 };
  strokes.push(line(at(440, 120), at(440, 196), amber), line(at(430, 182), at(440, 198), amber), line(at(450, 182), at(440, 198), amber));
  const dim = { lineWidth: 1.5, style: "dashed" };
  strokes.push(line(at(140, 450), at(740, 450), dim), line(at(140, 436), at(140, 464), { lineWidth: 1.5 }), line(at(740, 436), at(740, 464), { lineWidth: 1.5 }));
  return {
    drawingStrokes: strokes,
    texts: [
      label("Footbridge truss, side view", 140, 70, 24),
      label("P = 12 kN", 458, 130, 18, "#f1d08a"),
      label("12.0 m", 414, 474, 18),
      label("A", 108, 352, 18), label("B", 758, 352, 18), label("2.8 m", 60, 290, 16),
    ],
  };
}

export const SIX_CARDS = [
  ["Neuron", "A cell that sends signals through the nervous system."],
  ["Hippocampus", "The part of the brain that helps form new memories."],
  ["Placebo", "A fake treatment that can still make people feel better."],
  ["Classical conditioning", "Learning by pairing two stimuli together."],
  ["Cognitive dissonance", "Discomfort from holding two beliefs that conflict."],
  ["Nature vs. nurture", "Genes versus environment in shaping who we are."],
];

const BOX = [
  ...SIX_CARDS,
  ["Working memory", "What you hold in mind right now, about four things at once."],
  ["Reinforcement", "Anything that makes a behavior more likely to happen again."],
  ["Sample bias", "When the people you asked are not like the people you mean."],
];

const LAB = `<h1>Titration, lab 3</h1>
<p>The endpoint is not gradual. The indicator holds its color and then turns all at once, which is the whole reason we use one.</p>
<h2>Method</h2>
<ul><li>Rinse the burette with the titrant, never with water.</li><li>Swirl the whole time; the last drop is the one that matters.</li><li>Record to two decimals, and repeat until three runs agree.</li></ul>
<h2>Results</h2>
<p>Runs 2, 3 and 4 agree within 0.10 mL. Mean volume: <b>24.35 mL</b>.</p>
<p>Ask about the indicator for a weak acid against a strong base.</p>`;

const day = (now, back) => {
  const d = new Date(now); d.setDate(d.getDate() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/* Fills the first shelf of a demo profile. Journals and scrolls come with
   Candle, so this student has Candle, as the page says beside them. */
export function notebooks(prefs, now = new Date()) {
  const ago = (min) => new Date(now.getTime() - min * 60000).toISOString();
  prefs.user = { ...prefs.user, candlePurchased: true };
  const shelf = prefs.shelves[0];
  const stamp = (min) => ({ createdAt: ago(min + 4000), updatedAt: ago(min) });
  shelf.books = [{ id: "demo-lab-book", title: "Chemistry Lab", color: "pine", pinned: true, ...stamp(3), pages: [{ id: "demo-lab-1", title: "Lab 3", html: LAB, ...stamp(3) }] }];
  shelf.items = [
    { id: "demo-blueprint", kind: "blueprint", title: "Bridge project", ...stamp(25), paperOrientation: "landscape", activeSheet: 0, sheets: [truss()] },
    { id: "demo-cards", kind: "card-box", title: "PSY 100 terms", ...stamp(40), cards: BOX.map(([term, meaning], i) => ({
      id: `demo-card-${i}`, text: `${term}\n${meaning}`, color: ["sky", "sage", "rose", "amber", "lavender", "cream"][i % 6], ...stamp(40),
    })) },
    { id: "demo-scroll", kind: "scroll", title: "Essay outline", ...stamp(90), html: "<h1>Why we keep promises</h1><p>Start with the phone call, not the theory.</p>" },
    { id: "demo-journal", kind: "journal", title: "Morning pages", ...stamp(120), entries: [
      { id: "demo-day-1", date: day(now, 1), ...stamp(1500), pages: [{ html: "<p>Slept in, then walked to the library before it got loud. Two hours on chemistry and it finally made sense.</p><p>Called home. Mom laughed at my bread.</p>", ...stamp(1500) }] },
      { id: "demo-day-0", date: day(now, 0), ...stamp(120), pages: [{ html: "<p>Quiet morning. I want this week to be steady, not perfect.</p><p>One thing today: finish the lab write-up before dinner.</p>", ...stamp(120) }, { html: "<p>Thankful for: snow on the window, a quiet library, and Sam saving me a seat.</p>", ...stamp(120) }] },
    ] },
  ];
  return prefs;
}

/* The six cards from the photo, as the study guide they become. */
export function psychGuide(now = new Date()) {
  const unitId = "u-terms";
  const stamp = new Date(now.getTime() - 3600000).toISOString();
  return {
    id: "demo-psych-cards", title: "Intro to Psychology", className: "Intro to Psychology", status: "ready", handmade: true, createdAt: stamp, updatedAt: stamp,
    units: [{ id: unitId, order: 0, title: "Key terms", emoji: "🧠", color: 1 }],
    concepts: SIX_CARDS.map(([term, definition], i) => ({ id: `c-term-${i}`, unitId, term, definition, origin: "mine" })),
    cards: SIX_CARDS.map(([term, definition], i) => ({ id: `c-term-${i}.k1`, conceptId: `c-term-${i}`, question: term, answer: definition, origin: "mine" })),
  };
}
