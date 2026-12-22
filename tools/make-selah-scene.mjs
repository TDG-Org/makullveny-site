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
      ["flora/pine_b", 0.98, 0.56, 0.09], ["flora/rock_a", 0.35, 0.62, 0.04], ["flora/bush_a", 0.9, 0.64, 0.06],
      ["flora/bush_b", 0.02, 0.66, 0.07], ["flora/pine_a", -0.005, 0.86, 0.16], ["flora/pine_d", 0.985, 0.88, 0.14],
      ["flora/rock_b", 0.9, 0.9, 0.05], ["props/lantern_post", 0.44, 0.7, 0.055], ["props/bench", 0.395, 0.74, 0.05]
    ],
    flowers: [[0.5, 0.87], [0.555, 0.905], [0.62, 0.925], [0.69, 0.92], [0.755, 0.9], [0.815, 0.865], [0.455, 0.905], [0.85, 0.79]]
  },
  tall: {
    W: 900, H: 1600, horizon: 0.4, lib: { x: 0.5, foot: 0.77, w: 0.66 },
    things: [
      ["flora/pine_b", 0.03, 0.55, 0.2], ["flora/pine_a", 0.17, 0.52, 0.2], ["flora/pine_d", 0.31, 0.505, 0.14],
      ["flora/pine_b", 0.7, 0.505, 0.13], ["flora/pine_a", 0.84, 0.525, 0.2], ["flora/pine_d", 0.98, 0.56, 0.2],
      ["flora/bush_a", 0.05, 0.64, 0.15], ["flora/rock_a", 0.94, 0.66, 0.11]
    ],
    flowers: [[0.18, 0.805], [0.3, 0.84], [0.43, 0.86], [0.57, 0.86], [0.7, 0.84], [0.82, 0.805], [0.25, 0.885], [0.75, 0.885]]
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
const shade = (W, H, x, foot, w, a) => ({
  input: Buffer.from(`<svg width="${W}" height="${H}"><defs><radialGradient id="g"><stop offset="0" stop-color="#1a1206" stop-opacity="${a}"/><stop offset="1" stop-color="#1a1206" stop-opacity="0"/></radialGradient></defs><ellipse cx="${x * W}" cy="${foot * H}" rx="${(w * W) / 1.7}" ry="${(w * W) / 6}" fill="url(#g)"/></svg>`),
  left: 0, top: 0
});

async function land(shape, night) {
  const { W, H, horizon, things, lib, flowers } = SHAPES[shape];
  const sky = await sharp(png("sky/sky", night)).resize(W, Math.round(H * 0.62), { fit: "cover", position: "bottom" }).toBuffer();
  const peaks = await sharp(await softEdge(png("terrain/mountains", night))).resize({ width: Math.round(Math.max(W, H * 0.9)) }).toBuffer({ resolveWithObject: true });
  const groundH = Math.round(H * (1 - horizon - 0.02));
  const ground = await sharp(await softEdge(png("terrain/ground", night))).resize(W, groundH, { fit: "fill" }).toBuffer();
  const layers = [{ input: sky, left: 0, top: 0 }];
  layers.push(await placed(peaks, 0.5, horizon + (shape === "wide" ? 0.4 : 0.12), W, H));
  layers.push({ input: ground, left: 0, top: H - groundH });
  const draw = async (name, x, foot, w) => {
    layers.push(shade(W, H, x, foot - 0.005, w, 0.34));
    layers.push(await placed(await sprite(png(name, night), w * W), x, foot, W, H));
  };
  for (const [name, x, foot, w] of [...things].sort((a, b) => a[2] - b[2])) await draw(name, x, foot, w);
  layers.push(shade(W, H, lib.x, lib.foot - 0.035, lib.w, 0.4));
  if (night) {
    await draw("library/library_stage-3", lib.x, lib.foot, lib.w);
    for (const [k, [x, foot]] of flowers.entries()) await draw(`props/flower_${FLOWERS[k]}`, x, foot, shape === "wide" ? 0.034 : 0.09);
  }
  const flat = await sharp({ create: { width: W, height: H, channels: 3, background: night ? "#0b1530" : "#c0803a" } })
    .composite(layers.filter(Boolean)).png().toBuffer();
  await sharp(flat).webp({ quality: 76, effort: 4, smartSubsample: true }).toFile(join(OUT, `${shape}-${night ? "night" : "golden"}.webp`));
}

const asked = process.argv.slice(2);
const want = (k) => !asked.length || asked.includes(k);
const work = [];
for (const shape of ["wide", "tall"].filter(want)) for (const night of [false, true]) work.push(land(shape, night));
if (want("sprites")) for (const stage of [1, 2, 3]) work.push((async () => {
  const { data } = await sprite(png(`library/library_stage-${stage}`), 760 * STAGE_SCALE[stage]);
  await sharp(data).webp({ quality: 82, alphaQuality: 90, effort: 4 }).toFile(join(OUT, `library-${stage}.webp`));
})());
if (want("sprites")) for (const name of FLOWERS) work.push((async () => {
  const { data } = await sprite(png(`props/flower_${name}`), 120);
  await sharp(data).webp({ quality: 82, effort: 4 }).toFile(join(OUT, `flower-${name.replace(/_/g, "-")}.webp`));
})());
await Promise.all(work);
console.log("assets/site/selah/ is drawn");
