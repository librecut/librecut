import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import { NumberField } from "@/components/ui/number-field";
import { Switch } from "@/components/ui/switch";
import { HugeiconsIcon } from "@hugeicons/react";
import { DashboardSpeed02Icon } from "@hugeicons/core-free-icons";
import {
	buildConstantRetime,
	buildSpeedRampSegments,
	SMOOTH_RAMP_STEPS,
	SPEED_RAMP_PRESETS,
} from "@/retime";
import {
	DEFAULT_RETIME_RATE,
	MIN_RETIME_RATE,
	MAX_RETIME_RATE,
	clampRetimeRate,
	canMaintainPitch,
} from "@/retime/rate";
import type { AudioElement, VideoElement } from "@/timeline";
import {
	Section,
	SectionContent,
	SectionField,
	SectionFields,
	SectionHeader,
	SectionTitle,
} from "@/components/section";
import { usePropertyDraft } from "@/components/editor/panels/properties/hooks/use-property-draft";
import {
	formatNumberForDisplay,
	getFractionDigitsForStep,
	snapToStep,
} from "@/utils/math";

const SPEED_STEP = 0.01;
const SPEED_FRACTION_DIGITS = getFractionDigitsForStep({ step: SPEED_STEP });

function rateToDisplay({ rate }: { rate: number }): string {
	return formatNumberForDisplay({
		value: rate,
		fractionDigits: SPEED_FRACTION_DIGITS,
	});
}

function parseSpeedInput({ input }: { input: string }): number | null {
	const parsed = parseFloat(input);
	if (Number.isNaN(parsed)) return null;
	return clampRetimeRate({
		rate: snapToStep({ value: parsed, step: SPEED_STEP }),
	});
}

function buildRetime({
	rate,
	maintainPitch,
	reverse = false,
}: {
	rate: number;
	maintainPitch: boolean;
	reverse?: boolean;
}) {
	if (rate === DEFAULT_RETIME_RATE && !maintainPitch && !reverse) return undefined;
	return buildConstantRetime({ rate, maintainPitch, reverse });
}

export function SpeedTab({
	element,
	trackId,
}: {
	element: AudioElement | VideoElement;
	trackId: string;
}) {
	const editor = useEditor();
	const rate = clampRetimeRate({
		rate: element.retime?.rate ?? DEFAULT_RETIME_RATE,
	});
	const isPitchPreserveAvailable = canMaintainPitch({ rate });
	const maintainPitch = element.retime?.maintainPitch ?? false;
	const reverse = element.retime?.reverse ?? false;
	const pendingRateRef = useRef(rate);
	const [smoothRamp, setSmoothRamp] = useState(true);

	const applyRamp = (presetId: string) => {
		if (element.type !== "video") return;
		const preset = SPEED_RAMP_PRESETS.find((p) => p.id === presetId);
		if (!preset) return;
		if (reverse) {
			toast.error("Speed ramps are not available on reversed clips");
			return;
		}
		if (element.isSourceAudioEnabled === false) {
			toast.error("Re-attach the clip's audio first (speed ramps would desync extracted audio)");
			return;
		}
		if (Object.values(element.animations ?? {}).some(Boolean)) {
			toast.error("Speed ramps are not available on clips with keyframes");
			return;
		}
		const sourceSpan = Math.round(element.duration * rate);
		const playhead = editor.playback.getCurrentTime();
		const insideClip =
			playhead > element.startTime && playhead < element.startTime + element.duration;
		const center = insideClip
			? ((playhead - element.startTime) * rate) / sourceSpan
			: 0.5;
		const segments = buildSpeedRampSegments({
			preset,
			sourceSpan,
			center,
			steps: smoothRamp ? SMOOTH_RAMP_STEPS : 0,
			clipRate: rate,
		});
		editor.timeline.applySpeedRamp({ trackId, elementId: element.id, segments });
		toast.success(
			`${preset.label}: ${segments.length} segments (centred on ${insideClip ? "the playhead" : "the middle"}); later clips on this track moved`,
		);
	};

	const commitRetime = ({
		rate: nextRate,
		maintainPitch: nextMaintainPitch,
	}: {
		rate: number;
		maintainPitch: boolean;
	}) => {
		editor.timeline.updateElementRetime({
			trackId,
			elementId: element.id,
			retime: buildRetime({ rate: nextRate, maintainPitch: nextMaintainPitch, reverse }),
		});
	};

	const speedDraft = usePropertyDraft({
		displayValue: rateToDisplay({ rate }),
		parse: (input) => parseSpeedInput({ input }),
		onPreview: (nextRate) => {
			pendingRateRef.current = nextRate;
			editor.timeline.previewElements({
				updates: [
					{
						trackId,
						elementId: element.id,
						updates: {
							retime: buildRetime({ rate: nextRate, maintainPitch, reverse }),
						},
					},
				],
			});
		},
		onCommit: () => {
			commitRetime({ rate: pendingRateRef.current, maintainPitch });
		},
	});

	return (
		<Section collapsible sectionKey={`${element.id}:speed`}>
			<SectionHeader>
				<SectionTitle>Speed</SectionTitle>
			</SectionHeader>
			<SectionContent>
				<SectionFields>
					<SectionField label="Speed">
						<NumberField
							icon={<HugeiconsIcon icon={DashboardSpeed02Icon} />}
							value={speedDraft.displayValue}
							suffix="x"
							scrubRanges={[
								{ from: 0.01, to: 1, pixelsPerUnit: 160 },
								{ from: 1, to: 5, pixelsPerUnit: 48 },
							]}
							scrubClamp={{ min: MIN_RETIME_RATE, max: MAX_RETIME_RATE }}
							onFocus={() => {
								pendingRateRef.current = rate;
								speedDraft.onFocus();
							}}
							onChange={speedDraft.onChange}
							onBlur={speedDraft.onBlur}
							onScrub={speedDraft.scrubTo}
							onScrubEnd={speedDraft.commitScrub}
							onReset={() =>
								commitRetime({ rate: DEFAULT_RETIME_RATE, maintainPitch })
							}
							isDefault={rate === DEFAULT_RETIME_RATE}
						/>
					</SectionField>
					{element.type === "video" && (
						<div className="flex items-center justify-between">
							<span className="text-sm">Reverse (mutes audio)</span>
							<Switch
								checked={reverse}
								onCheckedChange={(checked) => {
									editor.timeline.updateElements({
										updates: [
											{
												trackId,
												elementId: element.id,
												patch: {
													retime: buildRetime({ rate, maintainPitch, reverse: checked }),
													...(checked ? { isSourceAudioEnabled: false } : {}),
												},
											},
										],
									});
								}}
							/>
						</div>
					)}
					<div className="flex items-center justify-between">
						<span className="text-sm">Change pitch</span>
						<Switch
							checked={!maintainPitch}
							disabled={!isPitchPreserveAvailable}
							onCheckedChange={(checked) =>
								commitRetime({ rate, maintainPitch: !checked })
							}
						/>
					</div>
					{element.type === "video" && (
						<>
							<div className="text-sm">
								Speed ramp (splits the clip; centred on the playhead if it is inside the clip, else the middle)
							</div>
							<div className="grid grid-cols-2 gap-1">
								{SPEED_RAMP_PRESETS.map((preset) => (
									<Button
										key={preset.id}
										size="sm"
										variant="outline"
										onClick={() => applyRamp(preset.id)}
									>
										{preset.label}
									</Button>
								))}
							</div>
							<div className="flex items-center justify-between">
								<span className="text-sm">Smooth transitions</span>
								<Switch checked={smoothRamp} onCheckedChange={setSmoothRamp} />
							</div>
						</>
					)}
				</SectionFields>
			</SectionContent>
		</Section>
	);
}
