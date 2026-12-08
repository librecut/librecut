const BASE_PATH = process.env.NEXT_PUBLIC_LIBRECUT_BASE_PATH ?? "";

/**
 * A URL for a file in `public/`. The static build is served under a base path
 * (`/librecut`), which Next only adds to its own routes and chunks, so plain
 * `/logos/...` style paths have to be prefixed here.
 */
export function assetPath(path: string): string {
	if (!BASE_PATH || !path.startsWith("/") || path.startsWith("//")) return path;
	if (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
	return `${BASE_PATH}${path}`;
}
