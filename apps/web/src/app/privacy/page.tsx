import type { Metadata } from "next";
import { BasePage } from "@/app/base-page";
import { SOCIAL_LINKS } from "@/site/social";

export const metadata: Metadata = {
	title: "Privacy policy - LibreCut",
	description: "How LibreCut handles your data: it stays in your browser.",
};

export default function PrivacyPage() {
	return (
		<BasePage
			title="Privacy policy"
			description="LibreCut runs in your browser. Your videos and projects stay on your device."
		>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">What stays on your device</h2>
				<p>Media you import, projects you create and your settings are stored in your browser (IndexedDB and local storage). Editing and exporting happen locally. LibreCut does not upload your media or projects anywhere.</p>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">What we collect</h2>
				<p>Nothing. There are no accounts, no analytics and no advertising trackers. The site is served as static files by a hosting provider, which may keep ordinary server logs (such as IP address and requested URL) for security and operations.</p>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Third parties</h2>
				<p>Fonts and some sticker or icon sets are bundled with the app. Features that need an external service are unavailable in this hosted build.</p>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Deleting your data</h2>
				<p>Remove a project inside the app, or clear this site&apos;s data in your browser settings. Because nothing is stored on a server, that removes everything.</p>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Questions</h2>
				<p>Open a <a href={`${SOCIAL_LINKS.github}/issues`} className="underline">GitHub issue</a> on <a href={SOCIAL_LINKS.github} className="underline">LibreCut on GitHub</a>.</p>
			</section>
		</BasePage>
	);
}
