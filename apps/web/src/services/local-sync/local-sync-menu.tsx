"use client";

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { FolderSyncIcon } from "@hugeicons/core-free-icons";
import { cn } from "@/utils/ui";
import { useLocalSync } from "./use-local-sync";
import type { LocalSyncStatus } from "./local-sync";

function describe(status: LocalSyncStatus): { text: string; dot: string } {
	switch (status.state) {
		case "unsupported":
			return {
				text: "Not available in this browser (use Chrome or Edge)",
				dot: "bg-muted-foreground",
			};
		case "off":
			return { text: "Off. Projects live only in this browser.", dot: "bg-muted-foreground" };
		case "needs-permission":
			return {
				text: `${status.folderName}: click Reconnect to allow access`,
				dot: "bg-amber-500",
			};
		case "syncing":
			return { text: `Syncing to ${status.folderName}…`, dot: "bg-sky-500 animate-pulse" };
		case "error":
			return { text: `${status.folderName}: ${status.message}`, dot: "bg-red-500" };
		case "idle":
			return {
				text: status.lastSyncedAt
					? `Synced to ${status.folderName} at ${new Date(status.lastSyncedAt).toLocaleTimeString()}`
					: `Syncing to ${status.folderName}`,
				dot: "bg-emerald-500",
			};
	}
}

/**
 * Dropdown for the optional local-folder sync. `onRestored` runs after a
 * restore brought projects back, so the page can refresh its list.
 */
export function LocalSyncMenu({
	onRestored,
	compact = false,
}: {
	onRestored?: () => void;
	compact?: boolean;
}) {
	const { status, chooseFolder, reconnect, syncNow, restore, disable } =
		useLocalSync();
	const { text, dot } = describe(status);

	if (status.state === "unsupported") return null;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="outline"
					size={compact ? "icon" : "default"}
					className="relative gap-2"
					aria-label="Folder sync"
				>
					<HugeiconsIcon icon={FolderSyncIcon} className="size-4" />
					{compact ? null : "Folder sync"}
					<span
						className={cn("size-2 rounded-full", dot, compact && "absolute right-1 top-1")}
					/>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="z-100 w-72">
				<DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
					{text}
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				{status.state === "off" && (
					<DropdownMenuItem onClick={() => void chooseFolder()}>
						Choose a folder to sync to…
					</DropdownMenuItem>
				)}
				{status.state === "needs-permission" && (
					<DropdownMenuItem onClick={() => void reconnect()}>
						Reconnect to {status.folderName}
					</DropdownMenuItem>
				)}
				{(status.state === "idle" || status.state === "error") && (
					<>
						<DropdownMenuItem onClick={() => void syncNow()}>
							Sync everything now
						</DropdownMenuItem>
						<DropdownMenuItem
							onClick={async () => {
								if (await restore()) onRestored?.();
							}}
						>
							Restore projects from folder
						</DropdownMenuItem>
						<DropdownMenuItem onClick={() => void chooseFolder()}>
							Change folder…
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem onClick={() => void disable()}>
							Turn off folder sync
						</DropdownMenuItem>
					</>
				)}
				{status.state === "needs-permission" && (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuItem onClick={() => void disable()}>
							Turn off folder sync
						</DropdownMenuItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
