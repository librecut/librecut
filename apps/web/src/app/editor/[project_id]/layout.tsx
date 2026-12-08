import type { ReactNode } from "react";

// Static export needs at least one pre-rendered param. The static host rewrites
// /editor/<any-id>/ to this shell and the page reads the real id from the URL.
export function generateStaticParams() {
	return [{ project_id: "_" }];
}

export default function EditorLayout({ children }: { children: ReactNode }) {
	return children;
}
