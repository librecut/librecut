// LibreCut service worker.
//
// Update safety: the HTML shell is never served cache-first. Navigations and
// all non-hashed files go to the network first and only fall back to the cache
// when offline, so a new deploy is picked up on the next load. Only
// content-hashed files under /_next/static/ are cache-first (their URL changes
// whenever their content does). A new worker takes over immediately.
//
// Everything is relative to the worker's own scope, so it works under any base
// path (for example /librecut/).

const CACHE = "librecut-v1";
const SCOPE = self.registration.scope; // always ends with "/"
const STATIC_PREFIX = `${SCOPE}_next/static/`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key !== CACHE) await caches.delete(key);
			}
			await self.clients.claim();
		})(),
	);
});

async function networkFirst(request, fallbackUrl) {
	const cache = await caches.open(CACHE);
	try {
		const response = await fetch(request);
		if (response.ok) cache.put(request, response.clone());
		return response;
	} catch (error) {
		const cached =
			(await cache.match(request)) ||
			(fallbackUrl ? await cache.match(fallbackUrl) : undefined);
		if (cached) return cached;
		throw error;
	}
}

async function cacheFirst(request) {
	const cache = await caches.open(CACHE);
	const cached = await cache.match(request);
	if (cached) return cached;
	const response = await fetch(request);
	if (response.ok) cache.put(request, response.clone());
	return response;
}

self.addEventListener("fetch", (event) => {
	const { request } = event;
	if (request.method !== "GET") return;
	const url = new URL(request.url);
	if (!url.href.startsWith(SCOPE)) return; // other origins / outside the app
	// Range requests (media seeking) must reach the network untouched.
	if (request.headers.has("range")) return;

	if (url.href.startsWith(STATIC_PREFIX)) {
		event.respondWith(cacheFirst(request));
	} else if (request.mode === "navigate") {
		// Project pages share one pre-rendered shell; use it offline.
		event.respondWith(networkFirst(request, `${SCOPE}editor/_/`));
	} else {
		event.respondWith(networkFirst(request));
	}
});
