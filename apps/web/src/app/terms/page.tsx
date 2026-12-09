import type { Metadata } from "next";
import { BasePage } from "@/app/base-page";
import { SOCIAL_LINKS } from "@/site/social";

export const metadata: Metadata = {
	title: "Terms of service - LibreCut",
	description: "Terms for using LibreCut, a free and open-source video editor.",
};

export default function TermsPage() {
	return (
		<BasePage
			title="Terms of service"
			description="LibreCut is a free, open-source video editor, provided as is."
		>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Your content</h2>
				<p>You keep all rights to the media you import and the videos you export. LibreCut claims no ownership or licence over them, and does not receive them.</p>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Using LibreCut</h2>
				<p>LibreCut is free for personal and commercial use, with no watermarks. You are responsible for the content you edit and for having the rights to use it. Do not use it to break the law.</p>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Open source</h2>
				<p>LibreCut is a fork of OpenCut and is released under the MIT licence. You can read, modify and self-host the code from <a href={SOCIAL_LINKS.github} className="underline">LibreCut on GitHub</a>.</p>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">No warranty</h2>
				<p>The software and this hosted copy are provided &quot;as is&quot;, without warranty of any kind. Projects live in your browser, so back up anything important: clearing site data or a browser fault can lose work. To the extent the law allows, the maintainers are not liable for any loss arising from use of LibreCut.</p>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Changes</h2>
				<p>These terms or the hosted service may change or stop at any time. Changes to these terms are tracked in the repository history.</p>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Contact</h2>
				<p>Open a <a href={`${SOCIAL_LINKS.github}/issues`} className="underline">GitHub issue</a> on <a href={SOCIAL_LINKS.github} className="underline">LibreCut on GitHub</a>.</p>
			</section>
		</BasePage>
	);
}
