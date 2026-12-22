// WebP copies of the study room's art and faces, made by hand and committed.
//
//   MAK_APP=~/Developer/Makullveny node tools/make-room-art.mjs
//
// room/ draws one painting behind the whole page: the JPEGs are 250-700 KB,
// and a phone on campus Wi-Fi used to wait for all of it. Each gets a .webp
// beside it (the portraits at 828px, which covers a phone's screen under the
// dark veil), and each face gets one too. The originals stay as the fallback
// room.js offers through <picture>, and as what this reads next time.
//
// sharp is borrowed from the app's own node_modules, as in make-images.mjs.
import { createRequire } from "node:module";
import { readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = process.env.MAK_APP || join(homedir(), "Developer/Makullveny");
const sharp = createRequire(join(APP, "package.json"))("sharp");

let before = 0;
let after = 0;
async function copy(src, resize, options) {
  const dest = src.replace(/\.(jpg|png)$/, ".webp");
  let image = sharp(src);
  if (resize) image = image.resize(resize);
  const write = (quality) => image.clone().webp({ effort: 6, smartSubsample: true, ...options, quality }).toFile(dest);
  await write(options.quality);
  // A busy painting (the Reading Room's shelves) is encoded harder, so that
  // no place costs much more than another. It sits under a dark veil.
  if (statSync(dest).size > 140 * 1024) await write(options.quality - 14);
  before += statSync(src).size;
  after += statSync(dest).size;
}

const art = join(ROOT, "room/art");
for (const file of readdirSync(art).filter((f) => f.endsWith(".jpg")).sort()) {
  const portrait = file.includes("-portrait");
  await copy(join(art, file), portrait ? { width: 828 } : null, { quality: 72 });
}
const faces = join(ROOT, "room/avatars");
for (const file of readdirSync(faces).filter((f) => f.endsWith(".png")).sort()) {
  await copy(join(faces, file), null, { quality: 84, alphaQuality: 90 });
}
console.log(`${Math.round(before / 1024)} KB of originals, ${Math.round(after / 1024)} KB as WebP`);
