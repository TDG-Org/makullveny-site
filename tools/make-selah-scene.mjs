// The front page's Selah clearing, composed from the app's own sprites.
//
//   MAK_APP=~/Developer/Makullveny node tools/make-selah-scene.mjs [wide] [tall] [sprites]
//
// The app draws Selah sprite by sprite; a web page that did would move dozens
// of layers on every scroll. So the land is painted once, flat, at golden hour
// and again at night with everything in the same place, and the page only
// cross-fades: the land, one library at a time, a few flowers, then the night.
// Two shapes: `wide` for a computer, `tall` for a phone. Output committed.
//
// Only stages 1 to 3 are here. The last two are the app's secret to keep.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = process.env.MAK_APP || join(homedir(), "Developer/Makullveny");
const sharp = createRequire(join(APP, "package.json"))("sharp");
const ART = join(APP, "src/game/assets");
const OUT = join(ROOT, "assets/site/selah");
mkdirSync(OUT, { recursive: true });

const png = (name, night) => join(ART, `${name}${/^sky/.test(name) ? (night ? "_night" : "_golden") : night ? "_golden_night" : "_golden"}.png`);

// x and foot (the ground line) and w are fractions of the picture.
const SHAPES = {
  wide: {
    W: 1920, H: 1080, horizon: 0.36, lib: { x: 0.655, foot: 0.83, w: 0.36 },
    things: [
      ["flora/pine_b", 0.05, 0.53, 0.075], ["flora/pine_a", 0.115, 0.5, 0.085], ["flora/pine_d", 0.18, 0.52, 0.065],
      ["flora/pine_a", 0.265, 0.485, 0.07], ["flora/pine_b", 0.33, 0.5, 0.055], ["flora/pine_d", 0.4, 0.475, 0.05],
      ["flora/pine_b", 0.465, 0.485, 0.05], ["flora/pine_a", 0.86, 0.5, 0.085], ["flora/pine_d", 0.925, 0.53, 0.075],
      ["flora/pine_b", 0.98, 0.56, 0.09], ["flora/rock_a", 0.8, 0.56, 0.035], ["flora/bush_a", 0.955, 0.6, 0.055],
      ["flora/bush_b", 0.02, 0.66, 0.07], ["flora/pine_a", -0.005, 0.86, 0.16],
      ["flora/rock_b", 0.955, 0.965, 0.05], ["props/lantern_post", 0.445, 0.79, 0.047], ["props/bench", 0.395, 0.815, 0.046]
    ],
    flowers: [[0.505, 0.845], [0.55, 0.878], [0.605, 0.893], [0.675, 0.895], [0.74, 0.885], [0.795, 0.86], [0.46, 0.875], [0.86, 0.845]]
  },
  tall: {
    W: 900, H: 1600, horizon: 0.4, lib: { x: 0.5, foot: 0.77, w: 0.66 },
    things: [
      ["flora/pine_b", 0.03, 0.55, 0.2], ["flora/pine_a", 0.17, 0.52, 0.2], ["flora/pine_d", 0.31, 0.505, 0.14],
      ["flora/pine_b", 0.7, 0.505, 0.13], ["flora/pine_a", 0.84, 0.525, 0.2], ["flora/pine_d", 0.98, 0.56, 0.2],
      ["flora/bush_a", 0.05, 0.64, 0.15], ["flora/rock_a", 0.93, 0.6, 0.1]
    ],
    flowers: [[0.27, 0.818], [0.37, 0.845], [0.47, 0.862], [0.58, 0.858], [0.68, 0.838], [0.77, 0.808], [0.29, 0.882], [0.72, 0.885]]
  }
};
const FLOWERS = ["hearth_clover", "stargazer_lily", "inkwell_rose", "cotton_puff", "umbrella_iris", "blossom_bell", "aurora_tulip", "eden_heartbloom"];
// the same relative sizes the app gives the three stages (3, 4 and 6 tiles)
const STAGE_SCALE = { 1: 0.56, 2: 0.72, 3: 1 };

// each drawing is trimmed once, at a size still bigger than any use of it here
const cuts = new Map();
const cut1 = (file) => {
  if (!cuts.has(file)) cuts.set(file, (async () => sharp(await sharp(file).resize({ width: 1100, withoutEnlargement: true }).png({ compressionLevel: 1 }).toBuffer()).trim({ threshold: 8 }).png({ compressionLevel: 1 }).toBuffer())());
  return cuts.get(file);
};
async function sprite(file, width) {
  return sharp(await cut1(file)).resize({ width: Math.round(width) }).png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
}
// the painted ridge lines carry a bright rim one pixel wide, drawn for the
// app's own sky; on this one it reads as a cut-out, so the edge is pulled in
async function softEdge(file) {
  const { data, info } = await sharp(await sharp(file).trim().png({ compressionLevel: 1 }).toBuffer()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const alpha = (x, y) => (y < 0 ? 0 : data[(y * w + x) * 4 + 3]);
  for (let y = h - 1; y >= 0; y--) for (let x = 0; x < w; x++) {
    data[(y * w + x) * 4 + 3] = Math.min(alpha(x, y), (alpha(x, y - 3) + alpha(x, y - 4) + alpha(x, y - 5)) / 3);
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
}
// composite() will not take a picture that hangs off the edge, so cut it to fit
async function placed({ data, info }, x, foot, W, H) {
  let left = Math.round(x * W - info.width / 2), top = Math.round(foot * H - info.height);
  const cut = { left: Math.max(0, -left), top: Math.max(0, -top) };
  cut.width = Math.min(info.width - cut.left, W - Math.max(0, left));
  cut.height = Math.min(info.height - cut.top, H - Math.max(0, top));
  if (cut.width < 2 || cut.height < 2) return null;
  return { input: await sharp(data).extract(cut).png().toBuffer(), left: Math.max(0, left), top: Math.max(0, top) };
}
// THE SHADOWS ARE THE APP'S OWN (the owner, 2026-12-28, twice). Not a copy of
// the idea: the very functions the app draws with (src/game/selahScene.js,
// castVolumeCapsules). A thing casts as a BODY standing on its measured ground
// plan, so a house's shadow is as wide as its walls and grows out of its whole
// right side. The first try here bent the flat picture over instead, as the app
// once did, and a tall library threw a thin wedge from one corner.
const appReq = createRequire(join(APP, "package.json"));
const Scene = appReq("./src/game/selahScene.js"), Footprints = appReq("./src/game/selahFootprints.js");
const HOUR = { golden: { length: 0.67, source: "sun" }, night: { length: 1, source: "moon" } };
// the app multiplies the grass by a teal ink; a picture on a page can only be
// laid over it, so these are the laid-over inks that darken it as much
const INK = { golden: { rgb: [10, 24, 12], a: 0.66 }, night: { rgb: [2, 5, 18], a: 0.68 } };
const bodies = new Map();
function bodyOf(name) {
  if (!bodies.has(name)) bodies.set(name, (async () => {
    const { data, info } = await sharp(png(name, false)).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[y * w + x] > 8) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
    const scale = Math.min(1, 160 / (y1 - y0)), gw = Math.round((x1 - x0) * scale), gh = Math.round((y1 - y0) * scale);
    const at = (x, y) => data[Math.min(h - 1, y0 + Math.floor((y + 0.5) / scale)) * w + Math.min(w - 1, x0 + Math.floor((x + 0.5) / scale))];
    const plan = Footprints.groundContactFor(name), pine = /pine/.test(name);
    const profile = Scene.castProfileFromAlpha(at, gw, gh, { ox: x0, oy: y0, scale }, { plan, trunk: pine, overhang: pine, diamond: Boolean(plan) });
    if (!profile) throw new Error(`${name} has no shape to cast`);
    return { profile, x0, y0, w: x1 - x0, h: y1 - y0 };
  })());
  return bodies.get(name);
}
// one thing's shadow, for a drawing `width` wide whose corner is at left, top
async function castOf(name, left, top, width, night) {
  const body = await bodyOf(name), k = width / body.w, { a, b } = Scene.castParams(HOUR[night ? "night" : "golden"]);
  const vol = Scene.castVolumeCapsules(body.profile, { left: left - body.x0 * k, top: top - body.y0 * k, k }, { a, b }, 60);
  return { ...vol, diamond: body.profile.diamond, soft: Math.max(0.6, body.h * k * 0.0072) };
}
// every shadow into one mask, the darkest wins, so two never darken twice
async function maskOf(casts, W, H) {
  const out = new Uint8Array(W * H);
  await Promise.all(casts.map(async (c) => {
    const d = c.capsules.map((cap) => Scene.castCapsulePolygon(cap, c.diamond)).filter((p) => p.length > 2)
      .map((p) => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${c.base[0]}" y1="${c.base[1]}" x2="${c.tip[0]}" y2="${c.tip[1]}"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#f7f7f7"/><stop offset=".75" stop-color="#e6e6e6"/><stop offset="1" stop-color="#c7c7c7"/></linearGradient><rect width="100%" height="100%"/><path fill="url(#g)" fill-rule="nonzero" d="${d}"/></svg>`;
    const one = await sharp(Buffer.from(svg)).removeAlpha().extractChannel(0).blur(c.soft).raw().toBuffer();
    for (let i = 0; i < out.length; i++) if (one[i] > out[i]) out[i] = one[i];
  }));
  return out;
}
function inked(mask, W, H, ink) {
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { out[i * 4] = ink.rgb[0]; out[i * 4 + 1] = ink.rgb[1]; out[i * 4 + 2] = ink.rgb[2]; out[i * 4 + 3] = Math.round(mask[i] * ink.a); }
  return sharp(out, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
}
// a drawing that moves on the page carries its shadow with it: the picture is
// ROOM wider and BELOW taller than the drawing, and index.html knows both
const ROOM = 1, BELOW = 0.3;
async function withShadow(name, made) {
  const { data, info } = made;
  const W = Math.round(info.width * (1 + ROOM)), H = Math.round(info.height * (1 + BELOW));
  const c = await castOf(name, 0, 0, info.width, false);
  if (c.x1 + 3 * c.soft > W || c.y1 + 3 * c.soft > H) throw new Error(`${name}: its shadow is cut off, give ROOM or BELOW more`);
  return sharp(await inked(await maskOf([c], W, H), W, H, INK.golden)).composite([{ input: data, left: 0, top: 0 }]).png({ compressionLevel: 1 }).toBuffer();
}

async function land(shape, night) {
  const { W, H, horizon, things, lib, flowers } = SHAPES[shape];
  const sky = await sharp(png("sky/sky", night)).resize(W, Math.round(H * 0.62), { fit: "cover", position: "bottom" }).toBuffer();
  const peaks = await sharp(await softEdge(png("terrain/mountains", night))).resize({ width: Math.round(Math.max(W, H * 0.9)) }).toBuffer({ resolveWithObject: true });
  const groundH = Math.round(H * (1 - horizon - 0.02));
  const ground = await sharp(await softEdge(png("terrain/ground", night))).resize(W, groundH, { fit: "fill" }).toBuffer();
  const layers = [{ input: sky, left: 0, top: 0 }];
  layers.push(await placed(peaks, 0.5, horizon + (shape === "wide" ? 0.4 : 0.12), W, H));
  layers.push({ input: ground, left: 0, top: H - groundH });
  const casts = [], standing = [];
  const draw = async (name, x, foot, w) => {
    const made = await sprite(png(name, night), w * W);
    casts.push(await castOf(name, x * W - made.info.width / 2, foot * H - made.info.height, made.info.width, night));
    standing.push(await placed(made, x, foot, W, H));
  };
  for (const [name, x, foot, w] of [...things].sort((a, b) => a[2] - b[2])) await draw(name, x, foot, w);
  if (night) {
    await draw("library/library_stage-3", lib.x, lib.foot, lib.w);
    for (const [k, [x, foot]] of flowers.entries()) await draw(`props/flower_${FLOWERS[k]}`, x, foot, shape === "wide" ? 0.034 : 0.09);
  }
  layers.push({ input: await inked(await maskOf(casts, W, H), W, H, night ? INK.night : INK.golden), left: 0, top: 0 }, ...standing);
  const flat = await sharp({ create: { width: W, height: H, channels: 3, background: night ? "#0b1530" : "#c0803a" } })
    .composite(layers.filter(Boolean)).png().toBuffer();
  await sharp(flat).webp({ quality: 76, effort: 4, smartSubsample: true }).toFile(join(OUT, `${shape}-${night ? "night" : "golden"}.webp`));
}

const asked = process.argv.slice(2);
const want = (k) => !asked.length || asked.includes(k);
const work = [];
for (const shape of ["wide", "tall"].filter(want)) for (const night of [false, true]) work.push(land(shape, night));
if (want("sprites")) for (const stage of [1, 2, 3]) work.push((async () => {
  const made = await sprite(png(`library/library_stage-${stage}`), 760 * STAGE_SCALE[stage]);
  await sharp(await withShadow(`library/library_stage-${stage}`, made)).webp({ quality: 82, alphaQuality: 90, effort: 4 }).toFile(join(OUT, `library-${stage}.webp`));
})());
if (want("sprites")) for (const name of FLOWERS) work.push((async () => {
  const made = await sprite(png(`props/flower_${name}`), 120);
  await sharp(await withShadow(`props/flower_${name}`, made)).webp({ quality: 82, effort: 4 }).toFile(join(OUT, `flower-${name.replace(/_/g, "-")}.webp`));
})());
await Promise.all(work);
console.log("assets/site/selah/ is drawn");
