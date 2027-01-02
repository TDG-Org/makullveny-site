// The app's own painted theme icons, in one strip for the Themes page.
//
//   MAK_APP=~/Developer/Makullveny node tools/make-theme-icons.mjs
//
// The order is the order of the windows on the page (--i), read from the
// artboard, so the strip and the page can not disagree. Output committed.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = process.env.MAK_APP || join(homedir(), "Developer/Makullveny");
const sharp = createRequire(join(APP, "package.json"))("sharp");
const SIZE = 96; // drawn at 30 to 44 CSS pixels
const keys = [...readFileSync(join(ROOT, "design/ThemesPage.dc.html"), "utf8").matchAll(/name="room" id="r\d+" value="([a-z-]+)"/g)].map((m) => m[1]);
const icons = await Promise.all(keys.map((k) => sharp(join(APP, `assets/themes/icons/${k}.png`)).resize(SIZE, SIZE).png().toBuffer()));
const made = await sharp({ create: { width: SIZE * keys.length, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(icons.map((input, k) => ({ input, left: k * SIZE, top: 0 })))
  .webp({ quality: 88, alphaQuality: 95, effort: 6 }).toFile(join(ROOT, "themes/icons.webp"));
console.log(`${keys.length} icons, ${(made.size / 1024).toFixed(0)} KB in themes/icons.webp`);
