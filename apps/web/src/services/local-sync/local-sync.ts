/* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- File System Access API is not in the default DOM typings */
import { IndexedDBAdapter } from "@/services/storage/indexeddb-adapter";
import type {
	MediaAssetData,
	SerializedProject,
} from "@/services/storage/types";

/**
 * Optional mirror of projects and media to a folder on the user's disk, using
 * the File System Access API (Chromium browsers and installed PWAs).
 *
 * Layout:  <folder>/<projectId>/project.json
 *          <folder>/<projectId>/media/<assetId>.json   (metadata)
 *          <folder>/<projectId>/media/<assetId>__<name> (the file)
 *
 * Sync is one-way (browser -> folder). The folder is read back to restore
 * missing media and projects; it is never deleted from automatically except
 * for media the user removed from the project.
 */

export type LocalSyncStatus =
	| { state: "unsupported" }
	| { state: "off" }
	| { state: "needs-permission"; folderName: string }
	| { state: "idle"; folderName: string; lastSyncedAt: number | null }
	| { state: "syncing"; folderName: string }
	| { state: "error"; folderName: string; message: string };

type FolderMediaMeta = MediaAssetData & { fileName: string };

type DirHandle = FileSystemDirectoryHandle & {
	queryPermission?: (d: { mode: "readwrite" }) => Promise<PermissionState>;
	requestPermission?: (d: { mode: "readwrite" }) => Promise<PermissionState>;
	entries?: () => AsyncIterable<[string, FileSystemHandle]>;
};

type HandleRecord = { id: string; handle: DirHandle };

const HANDLE_KEY = "root";

function safeName(name: string): string {
	return name.replace(/[^\w.\- ]+/g, "_").slice(0, 80) || "file";
}

class LocalSync {
	private status: LocalSyncStatus = { state: "off" };
	private listeners = new Set<() => void>();
	private root: DirHandle | null = null;
	private lastSyncedAt: number | null = null;
	private initPromise: Promise<void> | null = null;
	private store: IndexedDBAdapter<HandleRecord> | null = null;

	private pendingProjects = new Map<string, SerializedProject>();
	private pendingMedia = new Map<
		string,
		{ projectId: string; metadata: MediaAssetData; file: File }
	>();
	private pendingMediaRemovals: Array<{ projectId: string; id: string }> = [];
	private flushing: Promise<void> | null = null;
	private lastError: string | null = null;

	isSupported(): boolean {
		return typeof window !== "undefined" && "showDirectoryPicker" in window;
	}

	/** True when a folder is connected and writable right now. */
	isConnected(): boolean {
		return this.root !== null;
	}

	getStatus(): LocalSyncStatus {
		return this.status;
	}

	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	private setStatus(next: LocalSyncStatus): void {
		this.status = next;
		this.listeners.forEach((fn) => {
			fn();
		});
	}

	private getStore(): IndexedDBAdapter<HandleRecord> {
		this.store ??= new IndexedDBAdapter<HandleRecord>({
			dbName: "librecut-local-sync",
			storeName: "handles",
		});
		return this.store;
	}

	/** Load the remembered folder (if any). Safe to call repeatedly. */
	init(): Promise<void> {
		this.initPromise ??= this.doInit();
		return this.initPromise;
	}

	private async doInit(): Promise<void> {
		if (!this.isSupported()) {
			this.setStatus({ state: "unsupported" });
			return;
		}
		try {
			const record = await this.getStore().get(HANDLE_KEY);
			if (!record) {
				this.setStatus({ state: "off" });
				return;
			}
			const permission = await record.handle.queryPermission?.({
				mode: "readwrite",
			});
			// Handles without a permission model (e.g. the private file system) are always usable.
			if (permission === "granted" || permission === undefined) {
				this.root = record.handle;
				this.setStatus({
					state: "idle",
					folderName: record.handle.name,
					lastSyncedAt: this.lastSyncedAt,
				});
			} else {
				this.setStatus({
					state: "needs-permission",
					folderName: record.handle.name,
				});
			}
		} catch {
			this.setStatus({ state: "off" });
		}
	}

	/** Ask the user for a folder. Must be called from a click handler. */
	async chooseFolder(): Promise<boolean> {
		if (!this.isSupported()) return false;
		let handle: DirHandle;
		try {
			handle = await (
				window as unknown as {
					showDirectoryPicker: (o: object) => Promise<DirHandle>;
				}
			).showDirectoryPicker({ id: "librecut-sync", mode: "readwrite" });
		} catch {
			return false; // dismissed
		}
		await this.getStore().set({
			key: HANDLE_KEY,
			value: { id: HANDLE_KEY, handle },
		});
		this.root = handle;
		this.initPromise = Promise.resolve();
		this.setStatus({
			state: "idle",
			folderName: handle.name,
			lastSyncedAt: this.lastSyncedAt,
		});
		return true;
	}

	/** Re-grant access to the remembered folder. Must be a click handler. */
	async reconnect(): Promise<boolean> {
		const record = await this.getStore().get(HANDLE_KEY);
		if (!record) return false;
		const permission = await record.handle.requestPermission?.({
			mode: "readwrite",
		});
		if (permission !== "granted") return false;
		this.root = record.handle;
		this.setStatus({
			state: "idle",
			folderName: record.handle.name,
			lastSyncedAt: this.lastSyncedAt,
		});
		return true;
	}

	async disable(): Promise<void> {
		await this.getStore().remove(HANDLE_KEY);
		this.root = null;
		this.pendingProjects.clear();
		this.pendingMedia.clear();
		this.pendingMediaRemovals = [];
		this.setStatus({ state: "off" });
	}

	// ----- queueing (fire and forget; failures surface through status) -----

	queueProject(project: SerializedProject): void {
		if (!this.root) return;
		this.pendingProjects.set(project.metadata.id, project);
		this.schedule();
	}

	queueMedia({
		projectId,
		metadata,
		file,
	}: {
		projectId: string;
		metadata: MediaAssetData;
		file: File;
	}): void {
		if (!this.root) return;
		this.pendingMedia.set(`${projectId}/${metadata.id}`, {
			projectId,
			metadata,
			file,
		});
		this.schedule();
	}

	queueMediaRemoval({
		projectId,
		id,
	}: {
		projectId: string;
		id: string;
	}): void {
		if (!this.root) return;
		this.pendingMedia.delete(`${projectId}/${id}`);
		this.pendingMediaRemovals.push({ projectId, id });
		this.schedule();
	}

	/** Resolves once everything queued so far has been written. */
	async idle(): Promise<void> {
		while (this.flushing) await this.flushing;
	}

	hasPending(): boolean {
		return (
			this.flushing !== null ||
			this.pendingProjects.size > 0 ||
			this.pendingMedia.size > 0 ||
			this.pendingMediaRemovals.length > 0
		);
	}

	private schedule(): void {
		if (this.flushing) return; // the running flush loops until the queue is empty
		this.flushing = this.flush().finally(() => {
			this.flushing = null;
		});
	}

	private async flush(): Promise<void> {
		const root = this.root;
		if (!root) return;
		this.lastError = null;
		this.setStatus({ state: "syncing", folderName: root.name });

		while (
			this.pendingProjects.size > 0 ||
			this.pendingMedia.size > 0 ||
			this.pendingMediaRemovals.length > 0
		) {
			const projects = [...this.pendingProjects.values()];
			const media = [...this.pendingMedia.values()];
			const removals = this.pendingMediaRemovals;
			this.pendingProjects.clear();
			this.pendingMedia.clear();
			this.pendingMediaRemovals = [];

			// Media first, so a project.json never points at a file that is not there.
			for (const item of media) {
				await this.guard(() => this.writeMedia({ root, ...item }));
			}
			for (const project of projects) {
				await this.guard(() => this.writeProject({ root, project }));
			}
			for (const removal of removals) {
				await this.guard(() => this.removeMedia({ root, ...removal }));
			}
		}

		if (this.lastError) {
			this.setStatus({
				state: "error",
				folderName: root.name,
				message: this.lastError,
			});
			return;
		}
		this.lastSyncedAt = Date.now();
		this.setStatus({
			state: "idle",
			folderName: root.name,
			lastSyncedAt: this.lastSyncedAt,
		});
	}

	private async guard(run: () => Promise<void>): Promise<void> {
		try {
			await run();
		} catch (error) {
			console.error("Local folder sync failed:", error);
			this.lastError =
				error instanceof Error ? error.message : "Could not write to the folder";
		}
	}

	// ----- writing -----

	private async writeFile({
		dir,
		name,
		data,
	}: {
		dir: FileSystemDirectoryHandle;
		name: string;
		data: Blob | string;
	}): Promise<void> {
		const handle = await dir.getFileHandle(name, { create: true });
		const writable = await handle.createWritable();
		await writable.write(data);
		await writable.close();
	}

	private async projectDir({
		root,
		projectId,
	}: {
		root: FileSystemDirectoryHandle;
		projectId: string;
	}) {
		return root.getDirectoryHandle(projectId, { create: true });
	}

	private async writeProject({
		root,
		project,
	}: {
		root: FileSystemDirectoryHandle;
		project: SerializedProject;
	}): Promise<void> {
		const dir = await this.projectDir({ root, projectId: project.metadata.id });
		await this.writeFile({
			dir,
			name: "project.json",
			data: JSON.stringify(project),
		});
	}

	private async writeMedia({
		root,
		projectId,
		metadata,
		file,
	}: {
		root: FileSystemDirectoryHandle;
		projectId: string;
		metadata: MediaAssetData;
		file: File;
	}): Promise<void> {
		const project = await this.projectDir({ root, projectId });
		const dir = await project.getDirectoryHandle("media", { create: true });
		const fileName = `${metadata.id}__${safeName(metadata.name)}`;

		// Skip large files that are already there with the same size.
		let needsFile = true;
		try {
			const existing = await (await dir.getFileHandle(fileName)).getFile();
			needsFile = existing.size !== file.size;
		} catch {
			needsFile = true;
		}
		if (needsFile) await this.writeFile({ dir, name: fileName, data: file });

		const meta: FolderMediaMeta = { ...metadata, fileName };
		await this.writeFile({
			dir,
			name: `${metadata.id}.json`,
			data: JSON.stringify(meta),
		});
	}

	private async removeMedia({
		root,
		projectId,
		id,
	}: {
		root: FileSystemDirectoryHandle;
		projectId: string;
		id: string;
	}): Promise<void> {
		try {
			const project = await root.getDirectoryHandle(projectId);
			const dir = await project.getDirectoryHandle("media");
			const meta = await this.readJson<FolderMediaMeta>({
				dir,
				name: `${id}.json`,
			});
			if (meta) await dir.removeEntry(meta.fileName).catch(() => undefined);
			await dir.removeEntry(`${id}.json`).catch(() => undefined);
		} catch {
			// Nothing in the folder for this asset.
		}
	}

	// ----- reading (restore) -----

	private async readJson<T>({
		dir,
		name,
	}: {
		dir: FileSystemDirectoryHandle;
		name: string;
	}): Promise<T | null> {
		try {
			const file = await (await dir.getFileHandle(name)).getFile();
			return JSON.parse(await file.text()) as T;
		} catch {
			return null;
		}
	}

	/** Projects stored in the folder. */
	async listFolderProjects(): Promise<SerializedProject[]> {
		const root = this.root;
		if (!root?.entries) return [];
		const projects: SerializedProject[] = [];
		for await (const [, handle] of root.entries()) {
			if (handle.kind !== "directory") continue;
			const project = await this.readJson<SerializedProject>({
				dir: handle as FileSystemDirectoryHandle,
				name: "project.json",
			});
			if (project?.metadata?.id) projects.push(project);
		}
		return projects;
	}

	/** Media files stored in the folder for one project. */
	async listFolderMedia({
		projectId,
	}: {
		projectId: string;
	}): Promise<Array<{ metadata: MediaAssetData; getFile: () => Promise<File> }>> {
		const root = this.root;
		if (!root?.entries) return [];
		try {
			const project = await root.getDirectoryHandle(projectId);
			const dir = (await project.getDirectoryHandle(
				"media",
			)) as unknown as DirHandle;
			const found: Array<{
				metadata: MediaAssetData;
				getFile: () => Promise<File>;
			}> = [];
			for await (const [name, handle] of dir.entries?.() ?? []) {
				if (handle.kind !== "file" || !name.endsWith(".json")) continue;
				const meta = await this.readJson<FolderMediaMeta>({ dir, name });
				if (!meta?.fileName) continue;
				const { fileName, ...metadata } = meta;
				found.push({
					metadata,
					getFile: async () => {
						const file = await (await dir.getFileHandle(fileName)).getFile();
						// Keep the original name and type on the restored File.
						return new File([file], metadata.name, {
							type: file.type,
							lastModified: metadata.lastModified,
						});
					},
				});
			}
			return found;
		} catch {
			return [];
		}
	}
}

export const localSync = new LocalSync();
