/*
  Re-shoot "The rest of your desk" on the Features page: the notebooks, the
  study cards, the typing test, File Workshop, the calculator and the sounds.

      MAK_APP=<app worktree at the released tag> node tools/capture-desk-shots.mjs
      ... node tools/capture-desk-shots.mjs typing sounds    # only these

  The real app on a throwaway profile, like capture-app-shots.mjs. Muted. The
  typing is done with real key events, the files are really dropped in, and
  the sum is really worked out by the calculator. MAK_SHOTS_OUT sends a trial
  run elsewhere; MAK_SHOTS_PORT moves the port.
*/
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { notebooks, psychGuide } from "./demo-notebooks.mjs";
import { livedIn } from "./demo-lived-in.mjs";
import { FIRST_ANSWERS } from "./first-answers.mjs";

const SITE = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = process.env.MAK_APP || join(SITE, "..", "Makullveny");
const OUT = process.env.MAK_SHOTS_OUT || join(SITE, "assets", "site");
const PORT = Number(process.env.MAK_SHOTS_PORT) || 9336;
const SANDBOX = join(tmpdir(), "mak-preview-deskshots");
const FILES = join(tmpdir(), "mak-siteshots-files");
const only = process.argv.slice(2);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/* One o'clock in the app, whatever the clock here says. */
let off = ((13 - new Date().getUTCHours()) % 24 + 24) % 24; if (off > 12) off -= 24;
const TZ = off === 0 ? "Etc/GMT" : `Etc/GMT${off > 0 ? "-" : "+"}${Math.abs(off)}`;

const HELPERS = `${FIRST_ANSWERS}
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const see = (e) => e && e.offsetParent !== null;
  const press = (what) => { const e = typeof what === "string" ? document.querySelector(what) : what; if (!e) throw new Error("not there: " + what); e.click(); return e; };
  const named = (re) => [...document.querySelectorAll("button, [role=tab]")].find((b) => see(b) && re.test(b.textContent.replace(/\\s+/g, " ").trim()));
  /* The notices, the class bell and the "due soon" card: each by its own x. */
  const hush = () => { for (const sel of [".mk-notice-close", ".class-bell-close", "#reminderCard:not([hidden]) .reminder-card-close"]) for (const x of document.querySelectorAll(sel)) if (x.getClientRects().length) x.click(); };
  const clear = async () => { await firstAnswers(); hush(); const no = named(/^(Not now|Maybe later|Got it|Skip|No thanks)$/i); no?.click(); await sleep(250); };
  const note = async (sel) => { press(named(/^Home/)); await sleep(900); press("#notesNavBtn"); await sleep(1000); await clear(); press(sel); await sleep(1800); await clear(); };
  const tool = async (id) => { press(named(/^Apps/) || "[data-dashboard-tab=tools]"); await sleep(900); await clear(); named(/^Show more tools/)?.click(); await sleep(700); press("[data-dashboard-tool=" + id + "]"); await sleep(2200); await clear(); };
  const toTop = async (sel, gap) => { const e = document.querySelector(sel); window.scrollBy(0, e.getBoundingClientRect().top - gap); await sleep(500); };
`;

const SHOTS = [
  { id: "book", to: "lib-book.jpg", size: [2120, 1340], css: 1500, go: `await note("[data-book-id=demo-lab-book]");` },
  /* The pad below its title bar: an unpackaged run puts a DEV mark on a
     button there that no student has. */
  { id: "blueprint", to: "lib-blueprint.jpg", size: [1240, 792], css: 1180, go: `await note("[data-shelf-item-id=demo-blueprint]");`,
    after: `const c = [...document.querySelectorAll("canvas")].filter(see).sort((a, b) => b.clientWidth - a.clientWidth)[0]; window.scrollBy(0, c.getBoundingClientRect().bottom - innerHeight + 14); await sleep(600);` },
  { id: "journal", to: "lib-journal.jpg", size: [1240, 792], css: 1180, go: `await note("[data-shelf-item-id=demo-journal]");`, after: `const d = [...document.querySelectorAll("*")].filter((e) => see(e) && /^Show verse of the day$/.test(e.textContent.trim())).pop(); window.scrollBy(0, d.getBoundingClientRect().top - 100); await sleep(600);` },
  { id: "cardbox", to: "lib-cardbox.jpg", size: [2120, 1340], css: 1500, go: `await note("[data-shelf-item-id=demo-cards]");` },
  { id: "flashcards", to: "flashcards.jpg", size: [2120, 1340], css: 1300, after: `window.scrollTo(0, 0); await sleep(500);`,
    go: `press(named(/^Study Hall/)); await sleep(1200); await clear(); const t = named(/^Study Guides$/); t?.click(); await sleep(1500); press(named(/^Start: 6/)); await sleep(2200); named(/^No$/)?.click(); await sleep(600);` },
  { id: "typing", to: "typing.jpg", size: [1300, 952], css: 1000, go: `await tool("typing"); await sleep(8000); hush(); /* the "New in Apps & Tools" line goes by */`, keys: 11 },
  { id: "files", to: "fileworkshop.jpg", size: [1500, 958], css: 1200, go: `await tool("file-workshop");`, drop: true },
  { id: "sounds", to: "sounds.jpg", size: [1500, 958], css: 860,
    go: `press(named(/^Home/)); await sleep(1500); await clear(); press("#quickAccessSoundsCard"); await sleep(1200); const on = document.querySelector("#soundsAmbienceQuick"); if (on.getAttribute("aria-pressed") !== "true") on.click(); await sleep(7000);` },
  { id: "calculator", to: "calculator.jpg", size: [760, 1311], css: 400, go: `await tool("calculator");`, window: /calculator\.html/, sum: "sin(30)+sqrt(144)*2" },
];

function connect(url) {
  return new Promise((ok, no) => {
    const ws = new WebSocket(url); const open = new Map(); let id = 0;
    ws.onerror = no;
    ws.onmessage = (e) => { const d = JSON.parse(e.data); const p = open.get(d.id); if (!p) return; open.delete(d.id); d.error ? p.no(new Error(d.error.message)) : p.ok(d.result); };
    ws.onopen = () => ok({ close: () => ws.close(), send: (method, params = {}) => new Promise((yes, nope) => { open.set(++id, { ok: yes, no: nope }); ws.send(JSON.stringify({ id, method, params })); }) });
  });
}
async function page(match, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    try { const hit = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === "page" && match.test(t.url)); if (hit) return connect(hit.webSocketDebuggerUrl); } catch { /* still starting */ }
    await wait(500);
  }
  throw new Error("the app did not open " + match);
}
const run = async (cdp, body) => {
  const r = await cdp.send("Runtime.evaluate", { expression: `(async () => { ${HELPERS} ${body} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] || "page error");
  return r.result.value;
};

/* A real, small PDF: as many pages as asked, each with its heading. */
function pdf(file, title, pages) {
  const parts = ["<</Type/Catalog/Pages 2 0 R>>", `<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(" ")}]>>`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  for (let i = 0; i < pages; i += 1) {
    const text = `BT /F1 22 Tf 72 700 Td (${title}, page ${i + 1}) Tj ET`;
    parts.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents ${5 + i * 2} 0 R/Resources<</Font<</F1 3 0 R>>>>>>`, `<</Length ${text.length}>>stream\n${text}\nendstream`);
  }
  let out = "%PDF-1.4\n"; const offs = [];
  parts.forEach((p, i) => { offs.push(out.length); out += `${i + 1} 0 obj${p}endobj\n`; });
  const start = out.length;
  out += `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size ${parts.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`;
  writeFileSync(file, out);
}

async function typeWords(cdp, words) {
  await run(cdp, `press("#typingSurface"); await sleep(300);`);
  const target = await run(cdp, `return document.querySelector("#typingWords").textContent.replace(/\\s+/g, " ").trim();`);
  const text = target.split(" ").slice(0, words).join(" ");
  for (const c of text) {
    const key = c === " " ? { key: " ", code: "Space", vk: 32 } : { key: c, code: `Key${c.toUpperCase()}`, vk: c.toUpperCase().charCodeAt(0) };
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: key.key, code: key.code, text: c, windowsVirtualKeyCode: key.vk });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: key.key, code: key.code, windowsVirtualKeyCode: key.vk });
    await wait(110 + Math.random() * 110 + (c === " " ? 60 : 0)); // about 60 words a minute
  }
}
async function dropFiles(cdp) {
  rmSync(FILES, { recursive: true, force: true }); mkdirSync(FILES, { recursive: true });
  const files = ["Lab 3 handout.pdf", "PSY 100 syllabus.pdf", "Bridge photo.jpg"].map((n) => join(FILES, n));
  pdf(files[0], "Lab 3 handout", 4); pdf(files[1], "PSY 100 syllabus", 6);
  copyFileSync(join(SITE, "assets/site/lib-blueprint.jpg"), files[2]);
  const at = await run(cdp, `const r = document.querySelector("#fileWorkshopDropzone").getBoundingClientRect(); return { x: r.x + 40, y: r.y + 30 };`);
  for (const type of ["dragEnter", "dragOver", "drop"]) await cdp.send("Input.dispatchDragEvent", { type, ...at, data: { items: [], files, dragOperationsMask: 1 } });
  await wait(1500);
  await run(cdp, `press("[data-file-workshop-action=merge-pdf]");`);
}

rmSync(SANDBOX, { recursive: true, force: true });
spawnSync(process.execPath, [join(APP, "scripts/preview-demo-data.js"), SANDBOX], { cwd: APP, env: { ...process.env, TZ } });
const need = createRequire(join(APP, "package.json"));
const store = need("./logic/preferences.js");
const prefs = store.readPrefs(SANDBOX);
livedIn(prefs, new Date(), { flowers: need("./src/flowerGarden.js") });
store.writePrefs(SANDBOX, notebooks(prefs));
const guide = psychGuide();
mkdirSync(join(SANDBOX, "study-guides"), { recursive: true });
writeFileSync(join(SANDBOX, "study-guides", `${guide.id}.json`), JSON.stringify({ v: 1, id: guide.id, doc: guide, progress: {}, updatedAt: guide.updatedAt }));
mkdirSync(OUT, { recursive: true });

const app = spawn(need("electron"), [".", "--makullveny-quiet", "--mute-audio", `--user-data-dir=${SANDBOX}`, `--remote-debugging-port=${PORT}`], { cwd: APP, stdio: "ignore", env: { ...process.env, TZ } });
let failed = 0;
try {
  const main = await page(/index\.html/);
  await wait(6000);
  await main.send("Emulation.setTimezoneOverride", { timezoneId: TZ });
  await main.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await main.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 948, deviceScaleFactor: 1, mobile: false });
  await run(main, `await clear(); await sleep(7000); await clear();`); // the first toasts go by
  for (const shot of SHOTS.filter((s) => !only.length || only.includes(s.id))) {
    try {
      const [w, h] = shot.size;
      const size = { width: shot.css, height: Math.round((shot.css * h) / w), deviceScaleFactor: w / shot.css, mobile: false };
      let target = main;
      if (!shot.window) await main.send("Emulation.setDeviceMetricsOverride", size);
      await run(main, `window.scrollTo(0, 0); document.querySelector("#soundsPanelClose")?.click(); ${shot.go}`);
      if (shot.window) { target = await page(shot.window); await wait(1200); await target.send("Emulation.setDeviceMetricsOverride", size); }
      if (shot.keys) { await typeWords(target, shot.keys); await run(target, `hush(); await sleep(700);`); }
      if (shot.drop) await dropFiles(target);
      if (shot.sum) { await run(target, `const i = press("#expressionInput"); i.focus(); i.value = ""; `); await target.send("Input.insertText", { text: shot.sum }); await run(target, `press("#evaluateBtn");`); }
      if (!shot.keys) { await wait(1200); if (!shot.window) await run(target, `hush(); await sleep(700);`); }
      if (shot.after) await run(target, shot.after);
      await target.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 3, y: 3 });
      if (!shot.keys) await wait(500);
      const { data } = await target.send("Page.captureScreenshot", { format: "jpeg", quality: 90 });
      writeFileSync(join(OUT, shot.to), Buffer.from(data, "base64"));
      if (target !== main) target.close();
      console.log(`${shot.id.padEnd(11)} ${w}x${h} -> ${shot.to}`);
    } catch (error) { failed += 1; console.log(`${shot.id.padEnd(11)} FAILED ${error.message}`); }
  }
  main.close();
} finally { app.kill(); }
process.exit(failed ? 1 : 0);
