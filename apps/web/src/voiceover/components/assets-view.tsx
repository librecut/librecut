"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
	Section,
	SectionContent,
	SectionField,
	SectionFields,
} from "@/components/section";
import { useEditor } from "@/editor/use-editor";
import { processMediaAssets } from "@/media/processing";
import { buildElementFromMedia } from "@/timeline/element-utils";
import { toElementDurationTicks } from "@/timeline/creation";
import { VOICEOVER_ENGINES } from "../engines";
import {
	getUnsupportedReason,
	VoiceoverCancelledError,
	voiceoverService,
	type SynthesizedSpeech,
} from "../service";
import { getEngineVoices, useVoiceoverStore } from "../voiceover-store";
import { encodeWav } from "../wav";

type Status =
	| { kind: "idle" }
	| { kind: "loading-model"; progress: number }
	| { kind: "generating"; fraction: number }
	| { kind: "playing" };

const MAX_CHARS = 5000;

export function VoiceoverView() {
	const editor = useEditor();
	const activeProject = useEditor((e) => e.project.getActive());
	const { text, engine, voices, loadedVoices, speed } = useVoiceoverStore();
	const { setText, setEngine, setVoice, setLoadedVoices, setSpeed } =
		useVoiceoverStore.getState();

	const [status, setStatus] = useState<Status>({ kind: "idle" });
	const [error, setError] = useState<string | null>(null);
	const sourceRef = useRef<AudioBufferSourceNode | null>(null);
	const contextRef = useRef<AudioContext | null>(null);
	const lastRef = useRef<{ key: string; speech: SynthesizedSpeech } | null>(
		null,
	);

	const engineInfo = VOICEOVER_ENGINES[engine];
	const voiceList = getEngineVoices({ engine, loadedVoices });
	const voice = voices[engine] ?? engineInfo.defaultVoice;
	const effectiveVoice = voiceList.some((v) => v.id === voice)
		? voice
		: (voiceList[0]?.id ?? voice);
	const unsupported = getUnsupportedReason({ engine });
	const busy = status.kind === "loading-model" || status.kind === "generating";
	const trimmed = text.trim();

	useEffect(
		() => () => {
			sourceRef.current?.stop();
			void contextRef.current?.close();
		},
		[],
	);

	const stopPlayback = () => {
		sourceRef.current?.stop();
		sourceRef.current = null;
	};

	const synthesize = async (): Promise<SynthesizedSpeech | null> => {
		const key = JSON.stringify([engine, effectiveVoice, speed, trimmed]);
		if (lastRef.current?.key === key) return lastRef.current.speech;
		setError(null);
		try {
			setStatus({ kind: "loading-model", progress: 0 });
			const extraVoices = await voiceoverService.loadEngine({
				engine,
				onProgress: (progress) =>
					setStatus({ kind: "loading-model", progress }),
			});
			if (extraVoices) setLoadedVoices({ engine, voices: extraVoices });
			setStatus({ kind: "generating", fraction: 0 });
			const speech = await voiceoverService.synthesize({
				engine,
				text: trimmed,
				voice: effectiveVoice,
				speed,
				onProgress: (fraction) => setStatus({ kind: "generating", fraction }),
			});
			lastRef.current = { key, speech };
			return speech;
		} catch (caught) {
			if (!(caught instanceof VoiceoverCancelledError)) {
				console.error("Voiceover failed:", caught);
				setError(
					caught instanceof Error ? caught.message : "Voiceover failed",
				);
			}
			return null;
		} finally {
			setStatus({ kind: "idle" });
		}
	};

	const handlePreview = async () => {
		stopPlayback();
		const speech = await synthesize();
		if (!speech) return;
		const context = (contextRef.current ??= new AudioContext());
		await context.resume();
		const buffer = context.createBuffer(
			1,
			speech.samples.length,
			speech.sampleRate,
		);
		buffer.getChannelData(0).set(speech.samples);
		const source = context.createBufferSource();
		source.buffer = buffer;
		source.connect(context.destination);
		source.onended = () => {
			if (sourceRef.current === source) {
				sourceRef.current = null;
				setStatus({ kind: "idle" });
			}
		};
		sourceRef.current = source;
		source.start();
		setStatus({ kind: "playing" });
	};

	const handleStop = () => {
		if (busy) {
			voiceoverService.cancel();
		} else {
			stopPlayback();
			setStatus({ kind: "idle" });
		}
	};

	const handleAddToTimeline = async () => {
		if (!activeProject) {
			toast.error("No active project");
			return;
		}
		stopPlayback();
		const speech = await synthesize();
		if (!speech) return;
		try {
			const name = `Voiceover - ${trimmed.slice(0, 24).replace(/\s+/g, " ")}`;
			const wav = encodeWav({
				samples: speech.samples,
				sampleRate: speech.sampleRate,
			});
			const file = new File([wav], `${name}.wav`, { type: "audio/wav" });
			const [processed] = await processMediaAssets({ files: [file] });
			if (!processed) return;
			const asset = await editor.media.addMediaAsset({
				projectId: activeProject.metadata.id,
				asset: processed,
			});
			if (!asset) return;
			editor.timeline.insertElement({
				placement: { mode: "auto", trackType: "audio" },
				element: buildElementFromMedia({
					mediaId: asset.id,
					mediaType: "audio",
					name: asset.name,
					duration: toElementDurationTicks({ seconds: asset.duration }),
					startTime: editor.playback.getCurrentTime(),
				}),
			});
			toast.success("Voiceover added to the timeline");
		} catch (caught) {
			console.error("Failed to add voiceover:", caught);
			setError(
				caught instanceof Error
					? caught.message
					: "Failed to add the voiceover to the timeline",
			);
		}
	};

	const handleFromCaptions = () => {
		const refs = editor.selection.getSelectedElements();
		const elements = editor.timeline
			.getElementsWithTracks({ elements: refs })
			.map(({ element }) => element)
			.filter((element) => element.type === "text")
			.sort((a, b) => a.startTime - b.startTime);
		const lines = elements
			.map((element) => String(element.params.content ?? "").trim())
			.filter((line) => line.length > 0);
		if (lines.length === 0) {
			toast.info("Select one or more text or caption elements first");
			return;
		}
		setText(lines.join("\n"));
	};

	const handleEngineChange = ({ value }: { value: string }) => {
		stopPlayback();
		setStatus({ kind: "idle" });
		setError(null);
		const next = Object.keys(VOICEOVER_ENGINES).find((id) => id === value);
		if (next === "phonon" || next === "kokoro") setEngine(next);
	};

	return (
		<PanelView title="Voiceover" contentClassName="px-0 flex flex-col h-full">
			<Section
				showTopBorder={false}
				showBottomBorder={false}
				className="flex-1"
			>
				<SectionContent className="flex flex-col gap-4 h-full pt-1">
					<Textarea
						value={text}
						maxLength={MAX_CHARS}
						onChange={(event) => setText(event.target.value)}
						placeholder="Type what the voice should say"
						className="min-h-28"
						disabled={busy}
					/>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={handleFromCaptions}
						disabled={busy}
					>
						From selected captions
					</Button>
					<SectionFields>
						<SectionField label="Engine">
							<Select value={engine} onValueChange={(value) => handleEngineChange({ value })}>
								<SelectTrigger>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{Object.values(VOICEOVER_ENGINES).map((entry) => (
										<SelectItem key={entry.id} value={entry.id}>
											{entry.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</SectionField>
						<SectionField label="Voice">
							<Select
								value={effectiveVoice}
								onValueChange={(value) => setVoice({ engine, voice: value })}
							>
								<SelectTrigger>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{voiceList.map((entry) => (
										<SelectItem key={entry.id} value={entry.id}>
											{entry.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</SectionField>
						{engineInfo.supportsSpeed && (
							<SectionField label={`Speed ${speed.toFixed(2)}x`}>
								<Slider
									min={0.5}
									max={1.5}
									step={0.05}
									value={[speed]}
									onValueChange={([value]) => setSpeed(value)}
								/>
							</SectionField>
						)}
					</SectionFields>
					<p className="text-muted-foreground text-xs">
						{engineInfo.description} Runs in your browser; nothing you type is
						uploaded.
					</p>

					{status.kind === "loading-model" && (
						<div className="flex flex-col gap-1.5">
							<span className="text-muted-foreground text-xs">
								Loading {engineInfo.label} model {status.progress}%
							</span>
							<Progress value={status.progress} />
						</div>
					)}
					{status.kind === "generating" && (
						<div className="flex flex-col gap-1.5">
							<span className="text-muted-foreground text-xs">
								Generating speech {Math.round(status.fraction * 100)}%
							</span>
							<Progress value={status.fraction * 100} />
						</div>
					)}

					<div className="mt-auto flex flex-col gap-2">
						<div className="flex gap-2">
							<Button
								type="button"
								variant="outline"
								className="flex-1"
								onClick={handlePreview}
								disabled={busy || trimmed.length === 0 || unsupported !== null}
							>
								{busy && <Spinner className="mr-1" />}
								Preview
							</Button>
							{(busy || status.kind === "playing") && (
								<Button type="button" variant="outline" onClick={handleStop}>
									Stop
								</Button>
							)}
						</div>
						<Button
							type="button"
							className="w-full"
							onClick={handleAddToTimeline}
							disabled={busy || trimmed.length === 0 || unsupported !== null}
						>
							Add to timeline
						</Button>
					</div>
					{unsupported && (
						<div className="rounded-md border border-amber-500/20 bg-amber-500/10 p-3">
							<p className="text-sm text-amber-700">{unsupported}</p>
						</div>
					)}
					{error && (
						<div className="bg-destructive/10 border-destructive/20 rounded-md border p-3">
							<p className="text-destructive text-sm">{error}</p>
						</div>
					)}
				</SectionContent>
			</Section>
		</PanelView>
	);
}
