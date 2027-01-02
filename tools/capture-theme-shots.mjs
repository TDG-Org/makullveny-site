/*
  Every room on the Themes page, photographed in the real app.

      MAK_APP=<app checkout at the released tag> node tools/capture-theme-shots.mjs [room ...]

  Seventeen rooms, four screens each: Home, Classes, Notes and the Plan. It
  borrows its method from capture-app-shots.mjs (the real app over CDP, the
  preview student in a throwaway mak-preview-* profile, an invented afternoon)
  and its page helpers too, so the two never learn a new app apart. Each screen
  is opened once and then worn in every room, which is why this takes two
  minutes and not ten.

  The student owns every room that is ON SALE: that is written in the sandbox's
  prefs, and the list is the app's own (src/entitlements.js). A room that is
  not on sale yet is never photographed.

  MAK_SHOTS_OUT sends a trial run somewhere else. Afterwards: make-images.mjs,
  make-theme-icons.mjs, build-site.mjs.
*/
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { livedIn } from "./demo-lived-in.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = process.env.MAK_APP || join(homedir(), "Developer/Makullveny");
const OUT = process.env.MAK_SHOTS_OUT || join(HERE, "../assets/site");
const PORT = Number(process.env.MAK_SHOTS_PORT) || 9377;
const SANDBOX = join(tmpdir(), "mak-preview-themeshots");
const fromApp = createRequire(join(APP, "package.json"));
const rooms = fromApp("./src/entitlements.js");
const ON_SALE = [...rooms.FREE_THEMES, ...rooms.sellableThemes()];
const only = process.argv.slice(2);
const KEYS = only.length ? ON_SALE.filter((k) => only.includes(k)) : ON_SALE;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* the same afternoon the other tool uses: about one o'clock */
let off = ((13 - new Date().getUTCHours()) % 24 + 24) % 24;
if (off > 12) off -= 24;
const TZ = off === 0 ? "Etc/GMT" : `Etc/GMT${off > 0 ? "-" : "+"}${Math.abs(off)}`;

/* CLEAR_THE_WAY and HELPERS, read out of capture-app-shots.mjs as they stand */
const other = readFileSync(join(HERE, "capture-app-shots.mjs"), "utf8");
const block = (name) => {
  const from = other.indexOf("`", other.indexOf(`const ${name} = `)) + 1;
  let to = from;
  while (!(other[to] === "`" && other[to - 1] !== "\\")) to += 1;
  return other.slice(from, to).replace(/\\`/g, "`").replace(/\\\\/g, "\\").replace(/\$\{[^}]*\}/g, "[]");
};
const HELPERS = block("CLEAR_THE_WAY") + block("HELPERS") + `
  const seenButton = (re) => [...document.querySelectorAll("button")].find((b) => b.getClientRects().length &&
    re.test((b.getAttribute("aria-label") || b.textContent).trim()));
  const press = async (re) => { const b = seenButton(re); if (b) { b.click(); await sleep(900); } return Boolean(b); };
  /* the strip that offers the study pet, answered with its own x */
  const noPetStrip = async () => {
    const line = [...document.querySelectorAll("*")].find((e) => !e.children.length && /^Meet your AI study pet$/.test(e.textContent.trim()) && e.getClientRects().length);
    for (let box = line; box && box !== document.body; box = box.parentElement) {
      const all = box.querySelectorAll("button");
      if (all.length > 1) { all[all.length - 1].click(); await sleep(700); return; }
    }
  };
  /* a passing notice says its line and goes; the picture waits for it */
  const noToast = async () => {
    for (let i = 0; i < 40; i += 1) {
      const up = [...document.querySelectorAll("*")].some((e) => !e.children.length && /^New in Apps & Tools/.test(e.textContent.trim()) && e.getClientRects().length && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      if (!up) return;
      await sleep(250);
    }
  };
  const wear = async (key) => {
    const s = document.getElementById("themeSelect");
    s.value = key;
    s.dispatchEvent(new Event("input", { bubbles: true }));
    await sleep(1100);
    return document.documentElement.dataset.theme || document.body.dataset.theme || s.value;
  };`;

const NOTE = `<h1>Chapter 4: Equilibrium</h1><p>A reaction at equilibrium has not stopped. It runs <strong>both ways at the same speed</strong>, so the amounts hold still.</p><h2>Le Chatelier, in one line</h2><p>Push the system and it pushes back.</p><ul><li>Add reactant: it makes more product.</li><li>Raise the pressure: it moves to the side with fewer gas molecules.</li><li>Raise the heat: it moves the way that takes heat in.</li></ul><h2>For the midterm</h2><p>K only changes with temperature. A catalyst gets you there sooner, and to the same place.</p>`;

const SCREENS = [
  { id: "dash", size: [1600, 1011], css: 1500, each: `await press(/^Keep it$/); await clearTheWay(); if (await toVerse() !== "verse") await toVerse();`,
    /* the line over Home turns every 22 s and a late notice can land on it: a
       frame that caught either is thrown away and taken again */
    good: `const line = document.querySelector("[data-message-kind]");
      return line?.dataset.messageKind === "verse" && parseFloat(getComputedStyle(line).opacity || "1") > 0.98 && !seenButton(/^Keep it$/);`,
    go: `click("#homeBtn"); await sleep(1200); await readyDesk(); await noPetStrip();` },
  { id: "classes", size: [1100, 695], css: 1380, go: `click("#classesBtn"); await sleep(1500);` },
  { id: "notes", size: [1100, 695], css: 1380,
    go: `click("#notesNavBtn"); await sleep(1800);
         const page = [...document.querySelectorAll("[contenteditable=true]")].find((e) => e.getClientRects().length && e.offsetHeight > 200);
         page.focus(); document.execCommand("selectAll"); document.execCommand("insertHTML", false, ${JSON.stringify(NOTE)});
         await sleep(900); page.blur(); document.querySelectorAll("*").forEach((e) => { if (e.scrollTop) e.scrollTop = 0; });` },
  { id: "plan", size: [1100, 695], css: 1380,
    go: `click("#studyHallBtn"); await sleep(1200); click('[data-study-review-tab="plan"]'); await sleep(1500);` }
];

async function main() {
  rmSync(SANDBOX, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const seed = spawnSync(process.execPath, [join(APP, "scripts/preview-demo-data.js"), SANDBOX], { cwd: APP, encoding: "utf8", env: { ...process.env, TZ } });
  if (seed.status !== 0) throw new Error("the demo student could not be made: " + (seed.stderr || seed.stdout));
  const store = fromApp("./logic/preferences.js");
  const prefs = store.readPrefs(SANDBOX);
  const names = new Map((prefs.courses?.items || []).map((c) => [c.id, c.name]));
  for (const card of prefs.studyHallBoard?.cards || []) if (!card.classTitle && names.has(card.courseId)) card.classTitle = names.get(card.courseId);
  prefs.user = { ...prefs.user, candlePurchased: true, ownedThemes: rooms.sellableThemes() };
  livedIn(prefs, new Date(), { flowers: fromApp("./src/flowerGarden.js") });
  store.writePrefs(SANDBOX, prefs);

  const app = spawn(fromApp("electron"), [".", "--makullveny-quiet", `--user-data-dir=${SANDBOX}`, `--remote-debugging-port=${PORT}`],
    { cwd: APP, stdio: "ignore", env: { ...process.env, TZ } });
  try {
    let page;
    for (let i = 0; i < 60 && !page; i += 1) {
      await wait(500);
      try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === "page" && /index\.html/.test(t.url)); } catch { /* not up yet */ }
    }
    if (!page) throw new Error("the app's window never appeared");
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    let id = 0;
    const open = new Map();
    ws.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d.result || d); open.delete(d.id); };
    const send = (method, params = {}) => new Promise((r) => { open.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const run = async (body) => {
      const r = await send("Runtime.evaluate", { expression: `(async () => { ${HELPERS}\n${body}\n })()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result?.value;
    };
    await send("Emulation.setTimezoneOverride", { timezoneId: TZ });
    await wait(9000);
    /* what a student answers once: the news, and Home starting with the day */
    await run(`for (let i = 0; i < 3; i += 1) { await clearTheWay(); await press(/^(close|×|✕)$/i); }
      await press(/^Try it$/); await press(/^Done$/); await press(/^Keep it$/); await clearTheWay();`);

    for (const screen of SCREENS) {
      const [width, height] = screen.size;
      await send("Emulation.setDeviceMetricsOverride", { width: screen.css, height: Math.round(screen.css * height / width), deviceScaleFactor: width / screen.css, mobile: false });
      await run(`${screen.go} await press(/^Keep it$/); await clearTheWay(); window.scrollTo(0, 0);`);
      for (const key of KEYS) {
        const worn = await run(`const worn = await wear(${JSON.stringify(key)}); ${screen.each || "await clearTheWay();"} await noToast(); return worn;`);
        if (worn !== key) throw new Error(`asked for ${key}, the app wears ${worn}`);
        await wait(250);
        let data;
        for (let take = 0; take < 5; take += 1) {
          ({ data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }));
          if (!screen.good || await run(screen.good)) break;
          if (take === 4) throw new Error(`${key}, ${screen.id}: no clean frame in five`);
          await run(screen.each);
        }
        writeFileSync(join(OUT, `t-${key}-${screen.id}.jpg`), Buffer.from(data, "base64"));
      }
      console.log(`${screen.id}: ${KEYS.length} rooms`);
    }
    ws.close();
  } finally {
    app.kill();
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
