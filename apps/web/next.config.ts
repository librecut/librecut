import type { NextConfig } from "next";
import { withBotId } from "botid/next/config";
import { withContentCollections } from "@content-collections/next";

// Static (server-less) build for hosting under a subpath, e.g. civilkit.io/librecut.
// Enabled with LIBRECUT_STATIC=1; see scripts/build-static.mjs.
const isStatic = process.env.LIBRECUT_STATIC === "1";
const staticBasePath = process.env.LIBRECUT_BASE_PATH ?? "/librecut";

const nextConfig: NextConfig = {
	compiler: {
		removeConsole: process.env.NODE_ENV === "production",
	},
	reactStrictMode: true,
	env: {
		NEXT_PUBLIC_LIBRECUT_STATIC: isStatic ? "1" : "0",
		NEXT_PUBLIC_LIBRECUT_BASE_PATH: isStatic ? staticBasePath : "",
	},
	productionBrowserSourceMaps: true,
	...(isStatic
		? {
				output: "export" as const,
				basePath: staticBasePath,
				assetPrefix: staticBasePath,
				trailingSlash: true,
			}
		: { output: "standalone" as const }),
	images: {
		unoptimized: isStatic,
		remotePatterns: [
			{
				protocol: "https",
				hostname: "plus.unsplash.com",
			},
			{
				protocol: "https",
				hostname: "images.unsplash.com",
			},
			{
				protocol: "https",
				hostname: "images.marblecms.com",
			},
			{
				protocol: "https",
				hostname: "lh3.googleusercontent.com",
			},
			{
				protocol: "https",
				hostname: "avatars.githubusercontent.com",
			},
			{
				protocol: "https",
				hostname: "api.iconify.design",
			},
			{
				protocol: "https",
				hostname: "api.simplesvg.com",
			},
			{
				protocol: "https",
				hostname: "api.unisvg.com",
			},
			{
				protocol: "https",
				hostname: "cdn.brandfetch.io",
			},
		],
	},
};

export default withContentCollections(
	isStatic ? nextConfig : withBotId(nextConfig),
);
