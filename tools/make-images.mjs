// Right-sized pictures, made by hand and committed.
//
//   MAK_APP=~/Developer/Makullveny node tools/make-images.mjs [name ...]
//
// The captures in assets/site/ are 2x originals (a 2120px JPEG is 300-600 KB),
// and a phone that draws one 360px wide used to download all of it. This writes
// WebP copies at the widths the pages really use into assets/site/r/, and
// tools/build-site.mjs offers them with srcset. The original stays: it is the
// fallback src, the lightbox's full-size picture, and what this reads next time.
//
// sharp is borrowed from the app's own node_modules, so this repo still has no
// dependencies. Give names to redo only those; with none, only what is missing
// or older than its original is made.
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = process.env.MAK_APP || join(homedir(), "Developer/Makullveny");
const sharp = createRequire(join(APP, "package.json"))("sharp");
const SRC = join(ROOT, "assets/site");
const OUT = join(SRC, "r");
const WIDTHS = [480, 800, 1200, 1600];
const only = new Set(process.argv.slice(2));

mkdirSync(OUT, { recursive: true });
const manifest = {};
const jobs = [];
for (const file of readdirSync(SRC).sort()) {
  const m = /^(.+)\.(jpg|webp)$/.exec(file);
  // cut-out art (boughs, flowers, sprites) is already WebP and already small
  if (!m || (m[2] === "webp" && !/^phone-/.test(file))) continue;
  jobs.push(async () => {
    const src = join(SRC, file);
    const { width } = await sharp(src).metadata();
    const widths = WIDTHS.filter((w) => w < width);
    if (width < 1600) widths.push(width);
    manifest[file] = widths;
    for (const w of widths) {
      const dest = join(OUT, `${m[1]}-${w}.webp`);
      const fresh = existsSync(dest) && statSync(dest).mtimeMs >= statSync(src).mtimeMs;
      if (only.size ? !only.has(m[1]) : fresh) continue;
      await sharp(src).resize({ width: w }).webp({ quality: w <= 800 ? 78 : 80, effort: 5, smartSubsample: true }).toFile(dest);
    }
  });
}
// four at a time: enough to be quick, and the rest of the Mac stays usable
const next = async () => { for (let job; (job = jobs.shift()); ) await job(); };
await Promise.all([next(), next(), next(), next()]);

const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(sorted, null, 0).replace(/\],/g, "],\n") + "\n");
const total = readdirSync(OUT).reduce((n, f) => n + statSync(join(OUT, f)).size, 0);
console.log(`${Object.keys(sorted).length} pictures, ${(total / 1048576).toFixed(1)} MB in assets/site/r/`);
