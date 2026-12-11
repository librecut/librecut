// LibreCut desktop shell: serves the static web build from a custom protocol
// and checks GitHub Releases for updates.
const { app, BrowserWindow, protocol, net, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

// The static export assumes it is served under this base path.
const BASE = "/librecut";
const HOST = "app";

// Packaged: resources/web. Dev: the local static build in apps/web/out.
const webRoot = app.isPackaged
	? path.join(process.resourcesPath, "web")
	: path.join(__dirname, "..", "..", "web", "out");

// Must run before app is ready. `stream` lets <video> seek via range requests;
// `secure` + `standard` give the page a secure context (WebCodecs, OPFS).
protocol.registerSchemesAsPrivileged([
	{
		scheme: "librecut",
		privileges: {
			standard: true,
			secure: true,
			supportFetchAPI: true,
			stream: true,
			corsEnabled: true,
		},
	},
]);

function resolveFile(pathname) {
	let rel = decodeURIComponent(pathname);
	if (rel !== BASE && !rel.startsWith(`${BASE}/`)) return null;
	rel = rel.slice(BASE.length) || "/";
	// Every project URL maps to the single pre-rendered editor shell.
	rel = rel.replace(/^\/editor\/(?!_(?:\/|$))[^/]+/, "/editor/_");
	const full = path.normalize(path.join(webRoot, rel));
	if (!full.startsWith(webRoot)) return null;
	const candidates = [full, path.join(full, "index.html"), `${full}.html`];
	return candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile()) ?? null;
}

function createWindow() {
	const win = new BrowserWindow({
		width: 1440,
		height: 900,
		backgroundColor: "#0d0d0d",
		webPreferences: { contextIsolation: true, sandbox: true },
	});
	// Links to other sites open in the system browser.
	win.webContents.setWindowOpenHandler(({ url }) => {
		if (!url.startsWith(`librecut://${HOST}/`)) shell.openExternal(url);
		return { action: "deny" };
	});
	win.loadURL(`librecut://${HOST}${BASE}/projects/`);
}

app.whenReady().then(() => {
	protocol.handle("librecut", (request) => {
		const file = resolveFile(new URL(request.url).pathname);
		if (!file) {
			const notFound = path.join(webRoot, "404.html");
			return fs.existsSync(notFound)
				? net.fetch(pathToFileURL(notFound).toString()).then(
						(r) => new Response(r.body, { status: 404, headers: r.headers }),
					)
				: new Response("Not found", { status: 404 });
		}
		// net.fetch on file:// handles content types and range requests.
		return net.fetch(pathToFileURL(file).toString(), {
			headers: request.headers,
		});
	});

	createWindow();

	if (app.isPackaged) {
		const { autoUpdater } = require("electron-updater");
		autoUpdater.checkForUpdatesAndNotify().catch(() => {});
	}

	app.on("activate", () => {
		if (BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") app.quit();
});
