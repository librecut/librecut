"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
	type KeyboardShortcut,
	useKeyboardShortcutsHelp,
} from "@/actions/use-keyboard-shortcuts-help";
import { useKeybindingsStore } from "@/actions/keybindings-store";
import type { ShortcutKey } from "@/actions/keybinding";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";

export function ShortcutsDialog({
	isOpen,
	onOpenChange,
}: {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	// `replaceKey` is the single binding being edited; null means a new
	// additional binding for the action.
	const [recording, setRecording] = useState<{
		shortcut: KeyboardShortcut;
		replaceKey: ShortcutKey | null;
	} | null>(null);
	const recordingShortcut = recording?.shortcut ?? null;
	const setRecordingShortcut = (value: null) => setRecording(value);

	const {
		updateKeybinding,
		removeKeybinding,
		getKeybindingString,
		validateKeybinding,
		getKeybindingsForAction,
		setIsRecording,
		resetToDefaults,
		isRecording,
	} = useKeybindingsStore();

	const { shortcuts } = useKeyboardShortcutsHelp();

	const categories = Array.from(new Set(shortcuts.map((s) => s.category)));

	useEffect(() => {
		if (!isRecording || !recordingShortcut) return;

		const handleKeyDown = (e: KeyboardEvent) => {
			e.preventDefault();
			e.stopPropagation();

			const keyString = getKeybindingString(e);
			if (keyString) {
				const conflict = validateKeybinding({
					key: keyString,
					action: recordingShortcut.action,
				});
				if (conflict) {
					toast.error(
						`Key "${keyString}" is already bound to "${conflict.existingAction}"`,
					);
					setRecordingShortcut(null);
					return;
				}

				// Editing one binding leaves the action's other bindings alone.
				if (recording?.replaceKey && recording.replaceKey !== keyString) {
					removeKeybinding(recording.replaceKey);
				}

				updateKeybinding({
					key: keyString,
					action: recordingShortcut.action,
				});

				setIsRecording(false);
				setRecordingShortcut(null);
			}
		};

		const handleClickOutside = () => {
			setRecordingShortcut(null);
			setIsRecording(false);
		};

		document.addEventListener("keydown", handleKeyDown);
		document.addEventListener("click", handleClickOutside);

		return () => {
			document.removeEventListener("keydown", handleKeyDown);
			document.removeEventListener("click", handleClickOutside);
		};
	}, [
		recording,
		recordingShortcut,
		getKeybindingString,
		updateKeybinding,
		removeKeybinding,
		validateKeybinding,
		getKeybindingsForAction,
		setIsRecording,
		isRecording,
	]);

	const handleStartRecording = ({
		shortcut,
		replaceKey,
	}: {
		shortcut: KeyboardShortcut;
		replaceKey: ShortcutKey | null;
	}) => {
		setRecording({ shortcut, replaceKey });
		setIsRecording(true);
	};

	return (
		<Dialog open={isOpen} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[80vh] max-w-2xl flex-col p-0">
				<DialogHeader>
					<DialogTitle>Keyboard shortcuts</DialogTitle>
				</DialogHeader>

				<DialogBody className="scrollbar-thin grow overflow-y-auto">
					<div className="flex flex-col gap-6">
						{categories.map((category) => (
							<div key={category} className="flex flex-col gap-1">
								<h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
									{category}
								</h3>
								<div className="flex flex-col gap-1">
									{shortcuts
										.filter((shortcut) => shortcut.category === category)
										.map((shortcut) => (
											<ShortcutItem
												key={shortcut.action}
												shortcut={shortcut}
												isRecording={
													shortcut.action === recordingShortcut?.action
												}
												rawKeys={getKeybindingsForAction(shortcut.action)}
												onStartRecording={handleStartRecording}
												onRemoveKey={removeKeybinding}
											/>
										))}
								</div>
							</div>
						))}
					</div>
				</DialogBody>
				<DialogFooter>
					<Button variant="destructive" onClick={resetToDefaults}>
						Reset to default
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function ShortcutItem({
	shortcut,
	rawKeys,
	isRecording,
	onStartRecording,
	onRemoveKey,
}: {
	shortcut: KeyboardShortcut;
	/** The stored bindings, in the same order as `shortcut.keys`. */
	rawKeys: ShortcutKey[];
	isRecording: boolean;
	onStartRecording: (params: {
		shortcut: KeyboardShortcut;
		replaceKey: ShortcutKey | null;
	}) => void;
	onRemoveKey: (key: ShortcutKey) => void;
}) {
	// Keep each binding's position in `rawKeys` so edits hit the right one.
	const displayKeys = shortcut.keys
		.map((key: string, rawIndex: number) => ({ key, rawIndex }))
		.filter(({ key }) => {
			if (
				key.includes("Cmd") &&
				shortcut.keys.includes(key.replace("Cmd", "Ctrl"))
			)
				return false;

			return true;
		});

	return (
		<div className="flex items-center justify-between">
			<div className="flex items-center gap-3">
				{shortcut.icon && (
					<div className="text-muted-foreground">{shortcut.icon}</div>
				)}
				<span className="text-sm">{shortcut.description}</span>
			</div>
			<div className="flex items-center gap-2">
				{displayKeys.map(({ key, rawIndex }, index) => {
					const rawKey = rawKeys[rawIndex] ?? null;
					return (
						<div key={key} className="group flex items-center gap-2">
							<div className="flex items-center gap-1">
								{key.split("+").map((keyPart: string, partIndex: number) => {
									const keyId = `${shortcut.id}-${index}-${partIndex}`;
									return (
										<EditableShortcutKey
											key={keyId}
											isRecording={isRecording}
											onStartRecording={() =>
												onStartRecording({ shortcut, replaceKey: rawKey })
											}
										>
											{keyPart}
										</EditableShortcutKey>
									);
								})}
								{rawKey && displayKeys.length > 1 && (
									<button
										type="button"
										className="text-muted-foreground hover:text-foreground px-1 text-xs opacity-0 transition-opacity group-hover:opacity-100"
										title="Remove this shortcut"
										aria-label={`Remove shortcut ${key}`}
										onClick={(event) => {
											event.preventDefault();
											event.stopPropagation();
											onRemoveKey(rawKey);
										}}
									>
										×
									</button>
								)}
							</div>
							{index < displayKeys.length - 1 && (
								<span className="text-muted-foreground text-xs">or</span>
							)}
						</div>
					);
				})}
				<button
					type="button"
					className="text-muted-foreground hover:text-foreground border-border rounded border px-1.5 text-xs"
					title="Add another shortcut"
					aria-label={`Add another shortcut for ${shortcut.description}`}
					onClick={(event) => {
						event.preventDefault();
						event.stopPropagation();
						onStartRecording({ shortcut, replaceKey: null });
					}}
				>
					+
				</button>
			</div>
		</div>
	);
}

function EditableShortcutKey({
	children,
	isRecording,
	onStartRecording,
}: {
	children: React.ReactNode;
	isRecording: boolean;
	onStartRecording: () => void;
}) {
	const handleClick = (e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		onStartRecording();
	};

	return (
		<Button
			variant="outline"
			size="sm"
			onClick={handleClick}
			title={
				isRecording ? "Press any key combination..." : "Click to edit shortcut"
			}
		>
			{children}
		</Button>
	);
}
