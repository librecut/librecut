"use client";

import { useEffect } from "react";
import { assetPath } from "@/utils/asset-path";

/** Registers the PWA service worker in production builds. */
export function ServiceWorkerRegister() {
	useEffect(() => {
		if (process.env.NODE_ENV !== "production") return;
		if (!("serviceWorker" in navigator)) return;
		const base = assetPath("/");
		navigator.serviceWorker
			.register(assetPath("/sw.js"), { scope: base })
			.catch(() => {});
	}, []);

	return null;
}
