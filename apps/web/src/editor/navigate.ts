// In the static build every project shares one pre-rendered editor shell, so a
// client-side (RSC) navigation to /editor/<id> cannot resolve and hangs on the
// loading screen. A full page load lets the host rewrite the URL to the shell.
const IS_STATIC = process.env.NEXT_PUBLIC_LIBRECUT_STATIC === "1";
const BASE_PATH = process.env.NEXT_PUBLIC_LIBRECUT_BASE_PATH ?? "";

type Router = { push: (href: string) => void; replace: (href: string) => void };

export function openEditor({
	router,
	projectId,
	replace = false,
}: {
	router: Router;
	projectId: string;
	replace?: boolean;
}) {
	const href = `/editor/${projectId}`;
	if (IS_STATIC) {
		const url = `${BASE_PATH}${href}/`;
		if (replace) window.location.replace(url);
		else window.location.assign(url);
		return;
	}
	if (replace) router.replace(href);
	else router.push(href);
}

/**
 * Link target for a project. In the static build this must be a plain anchor
 * (full page load): an in-app navigation reaches the shared editor shell before
 * the URL has changed, so the editor would see no project id.
 */
export function editorLinkProps({ projectId }: { projectId: string }): {
	href: string;
	isStatic: boolean;
} {
	const href = `/editor/${projectId}`;
	return IS_STATIC
		? { href: `${BASE_PATH}${href}/`, isStatic: true }
		: { href, isStatic: false };
}
