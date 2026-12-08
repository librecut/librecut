/** Calls the sound search API route; the static build has no server to answer it. */
export function fetchSounds(query: string): Promise<Response> {
	if (process.env.NEXT_PUBLIC_LIBRECUT_STATIC === "1") {
		return Promise.reject(
			new Error("Sound search isn't available in this build"),
		);
	}
	return fetch(`/api/sounds/search?${query}`);
}
