// Builds a server-less static export into apps/web/out.
// Route handlers are incompatible with `output: "export"`, so they are moved
// aside for the duration of the build and always restored.
import { spawnSync } from "node:child_process";
import { existsSync, renameSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const app = join(import.meta.dirname, "..", "src", "app");
const stash = join(import.meta.dirname, "..", ".static-stash");
const moved = [];
// blog/changelog detail pages have no content in this fork (empty
// generateStaticParams is not allowed with "export").
const aside = [
	"api",
	"rss.xml",
	"sitemap.ts",
	"robots.ts",
	"blog/[slug]",
	"changelog/[version]",
];

mkdirSync(stash, { recursive: true });
try {
	for (const name of aside) {
		const from = join(app, name);
		if (existsSync(from)) {
			renameSync(from, join(stash, name.replaceAll("/", "__")));
			moved.push(name);
		}
	}
	const r = spawnSync("bunx", ["next", "build"], {
		stdio: "inherit",
		env: { ...process.env, LIBRECUT_STATIC: "1" },
	});
	process.exitCode = r.status ?? 1;
} finally {
	for (const name of moved) renameSync(join(stash, name.replaceAll("/", "__")), join(app, name));
}
