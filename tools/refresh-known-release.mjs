// Rewrite the release download.js knows by heart (KNOWN_RELEASE) from the
// public releases feed, so every Download button is a direct file even when
// the reader's network cannot reach that feed.
//
// Run BY HAND after a release, then commit download.js and index.html (it
// rebuilds the front page, whose buttons carry the same files with scripts off):
//
//   node tools/refresh-known-release.mjs
//
// It reads one public address, rewrites only what is between the two
// KNOWN-RELEASE markers, and changes nothing when the feed has nothing newer.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "download.js");
const download = createRequire(import.meta.url)(FILE);

const BEGIN = "/* KNOWN-RELEASE:BEGIN */";
const END = "/* KNOWN-RELEASE:END */";

export function blockFor(release) {
  const assets = (release.assets || [])
    .filter((a) => download.classifyAsset(a.name) && /^https:\/\//.test(a.browser_download_url || ""))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((a) => `      { name: ${JSON.stringify(a.name)}, size: ${Number(a.size)}, browser_download_url: ${JSON.stringify(a.browser_download_url)} }`);
  return [
    BEGIN,
    "  var KNOWN_RELEASE = {",
    `    tag_name: ${JSON.stringify(release.tag_name)},`,
    `    published_at: ${JSON.stringify(release.published_at)},`,
    "    assets: [",
    assets.join(",\n"),
    "    ]",
    "  };",
    "  " + END
  ].join("\n");
}

export function rewrite(source, release) {
  const from = source.indexOf(BEGIN);
  const to = source.indexOf(END);
  if (from === -1 || to === -1 || to < from) throw new Error("KNOWN-RELEASE markers not found in download.js");
  return source.slice(0, from) + blockFor(release) + source.slice(to + END.length);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const response = await fetch(download.LATEST_API, { headers: { Accept: "application/vnd.github+json" } });
  if (!response.ok) {
    console.error(`The releases feed answered ${response.status}; download.js is unchanged.`);
    process.exit(1);
  }
  const release = await response.json();
  const before = readFileSync(FILE, "utf8");
  const after = rewrite(before, release);
  if (after === before) {
    console.log(`download.js already knows ${release.tag_name}.`);
  } else {
    writeFileSync(FILE, after);
    // The built front page carries the same files for visitors with scripts
    // off (tools/build-site.mjs), so it is rebuilt with them.
    execFileSync(process.execPath, [join(ROOT, "tools", "build-site.mjs")], { stdio: "inherit" });
    console.log(`download.js and index.html now know ${release.tag_name}. Run the tests, then commit both.`);
  }
}
