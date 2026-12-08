export async function convertVideoToH264({
	file,
}: {
	file: File;
}): Promise<File> {
	if (process.env.NEXT_PUBLIC_LIBRECUT_STATIC === "1") {
		// The static build has no server to run ffmpeg on.
		throw new Error("Server-side conversion isn't available in this build");
	}
	const formData = new FormData();
	formData.append("file", file);

	const response = await fetch("/api/convert-video", {
		method: "POST",
		body: formData,
	});

	if (!response.ok) {
		const errorData = await response.json().catch(() => ({}));
		throw new Error(errorData.error || `Conversion failed: ${response.status}`);
	}

	const blob = await response.blob();
	const baseName = file.name.replace(/\.[^.]+$/, "");
	return new File([blob], `${baseName}.mp4`, { type: "video/mp4" });
}
