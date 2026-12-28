"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { storageService } from "@/services/storage/service";
import { localSync, type LocalSyncStatus } from "./local-sync";

const SERVER_STATUS: LocalSyncStatus = { state: "off" };

export function useLocalSync() {
	const status = useSyncExternalStore(
		(listener) => localSync.subscribe(listener),
		() => localSync.getStatus(),
		() => SERVER_STATUS,
	);

	useEffect(() => {
		void localSync.init();
	}, []);

	const syncNow = useCallback(async () => {
		try {
			await storageService.syncAllToLocalFolder();
			toast.success("Synced to your folder");
		} catch (error) {
			toast.error("Folder sync failed", {
				description: error instanceof Error ? error.message : undefined,
			});
		}
	}, []);

	const chooseFolder = useCallback(async () => {
		if (!(await localSync.chooseFolder())) return;
		toast.info("Copying your projects to the folder…");
		await syncNow();
	}, [syncNow]);

	const reconnect = useCallback(async () => {
		if (!(await localSync.reconnect())) {
			toast.error("Folder access was not granted");
			return;
		}
		await syncNow();
	}, [syncNow]);

	const restore = useCallback(async () => {
		try {
			const { projects, media } = await storageService.restoreFromLocalFolder();
			toast.success(
				projects + media === 0
					? "Nothing to restore: the browser already has everything in the folder"
					: `Restored ${projects} project${projects === 1 ? "" : "s"} and ${media} media file${media === 1 ? "" : "s"}`,
			);
			return projects + media > 0;
		} catch (error) {
			toast.error("Restore failed", {
				description: error instanceof Error ? error.message : undefined,
			});
			return false;
		}
	}, []);

	const disable = useCallback(async () => {
		await localSync.disable();
		toast.info("Folder sync turned off. Files already in the folder are kept.");
	}, []);

	return { status, chooseFolder, reconnect, syncNow, restore, disable };
}
