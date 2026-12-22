import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, normalize, resolve, sep } from "node:path";
import { execFile } from "node:child_process";

const root = resolve(process.cwd());
const argumentsList = process.argv.slice(2);
const requestedPort = Number(argumentsList.find((argument) => !argument.startsWith("-")));
const port = Number.isInteger(requestedPort) && requestedPort > 0 ? requestedPort : 4173;
const shouldOpenBrowser = !argumentsList.includes("--no-open");

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".webm": "video/webm",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json; charset=utf-8"
};

function sendText(response, statusCode, message) {
  response.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(message);
}

function runOpenCommand(command, argumentsForCommand, options = {}) {
  // A preview server remains useful even if a machine has no browser association.
  execFile(command, argumentsForCommand, options, () => {});
}

function openBrowser(url) {
  if (process.platform === "win32") {
    runOpenCommand("cmd", ["/c", "start", "", url], { windowsHide: true });
    return;
  }

  if (process.platform === "darwin") {
    runOpenCommand("open", [url]);
    return;
  }

  runOpenCommand("xdg-open", [url]);
}

const server = createServer((request, response) => {
  const pathname = decodeURIComponent((request.url || "/").split("?")[0]);
  const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^[/\\]+/, "");
  let filePath = resolve(root, normalize(relativePath));

  if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) {
    sendText(response, 403, "Forbidden");
    return;
  }

  // A DIRECTORY IS ITS index.html, the way GitHub Pages serves one. Without
  // this, /updates/ and /themes/ are 404 here and 200 in production -- which
  // is the worst way round, because the nav links to both by directory and a
  // local run would be the only place they looked broken.
  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = resolve(filePath, "index.html");
  }

  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    // GitHub Pages answers a missing path with the root 404.html (status
    // 404), and that page's script is what moves /profile/<username>,
    // /u/<token> and /g/<token> to the real pages -- so the preview does the
    // same, or those addresses could only be tried in production.
    const notFound = resolve(root, "404.html");
    if (existsSync(notFound)) {
      response.writeHead(404, { "Cache-Control": "no-store", "Content-Type": mimeTypes[".html"] });
      createReadStream(notFound).pipe(response);
      return;
    }
    sendText(response, 404, "Not found");
    return;
  }

  // The universal-links file has no extension (Apple's fixed address:
  // /.well-known/apple-app-site-association) and is JSON.
  const isAppSiteAssociation = filePath.endsWith(`${sep}.well-known${sep}apple-app-site-association`);
  response.writeHead(200, {
    "Cache-Control": "no-store",
    "Content-Type": isAppSiteAssociation ? mimeTypes[".json"] : (mimeTypes[extname(filePath).toLowerCase()] || "application/octet-stream")
  });
  createReadStream(filePath).pipe(response);
});

server.listen(port, "127.0.0.1", () => {
  const url = `http://localhost:${port}`;
  console.log(`Makullveny preview: ${url}`);
  console.log("Press Ctrl+C to stop the server.");

  if (shouldOpenBrowser) {
    openBrowser(url);
  }
});
