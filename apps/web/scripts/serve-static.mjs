// Local preview of the static export, mounted at a subpath like production.
// Usage: node scripts/serve-static.mjs [port] [basePath]
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname } from "node:path";

const port = Number(process.argv[2] ?? 4173);
const base = process.argv[3] ?? "/librecut";
const root = join(import.meta.dirname, "..", "out");
const types = {
	".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
	".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml",
	".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".txt": "text/plain",
	".woff2": "font/woff2", ".mp3": "audio/mpeg", ".mp4": "video/mp4",
};

async function resolveFile(rel) {
	// Any /editor/<id>/ maps to the pre-rendered shell, like the production router will.
	rel = rel.replace(/^editor\/(?!_\/)[^/]+/, "editor/_");
	const candidates = [rel, join(rel, "index.html"), `${rel}.html`];
	for (const c of candidates) {
		try { if ((await stat(join(root, c))).isFile()) return c; } catch {}
	}
	return null;
}

createServer(async (req, res) => {
	const url = new URL(req.url, "http://x");
	if (url.pathname === base) { res.writeHead(301, { location: `${base}/` }).end(); return; }
	if (!url.pathname.startsWith(`${base}/`)) { res.writeHead(404).end("outside base path"); return; }
	const rel = decodeURIComponent(url.pathname.slice(base.length + 1));
	const file = await resolveFile(rel);
	if (!file) { res.writeHead(404, { "content-type": "text/html" }).end(await readFile(join(root, "404.html")).catch(() => "404")); return; }
	res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
	res.end(await readFile(join(root, file)));
}).listen(port, () => console.log(`http://localhost:${port}${base}/`));
