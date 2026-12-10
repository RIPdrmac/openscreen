// The two kinds of session Research in Public records. A preset is a patch over the HUD's
// own recording preferences (app-settings.ts) — applying one is the same write as flipping
// those toggles by hand on the HUD, so the HUD shows the result and the user can still
// adjust any toggle afterwards. Device choices (which mic, which camera) are deliberately
// left out: a preset says whether to use the mic, never which one.
import type { RecordingPreferences } from "../app-settings";

export const SESSION_PRESET_IDS = ["dev", "creative"] as const;
export type SessionPresetId = (typeof SESSION_PRESET_IDS)[number];

export const DEFAULT_SESSION_PRESET: SessionPresetId = "dev";

export type PresetPreferences = Pick<
	RecordingPreferences,
	| "micEnabled"
	| "systemAudioEnabled"
	| "camEnabled"
	| "cursorCaptureMode"
	| "autoZoomEnabled"
	| "hideDesktopIcons"
>;

export interface SessionPreset {
	id: SessionPresetId;
	label: string;
	preferences: PresetPreferences;
}

export const SESSION_PRESETS: Record<SessionPresetId, SessionPreset> = {
	// Narrated coding: your voice over the screen, no app audio (notification pings,
	// music) leaking in. Editable cursor + auto-zoom make small code readable on export.
	dev: {
		id: "dev",
		label: "Dev session",
		preferences: {
			micEnabled: true,
			systemAudioEnabled: false,
			camEnabled: false,
			cursorCaptureMode: "editable-overlay",
			autoZoomEnabled: true,
			hideDesktopIcons: false,
		},
	},
	// Making things: the app's own sound (DAW, video, generative tools) matters, your face
	// is part of the piece, and auto-zoom on every click would fight a canvas you are
	// painting on. The real cursor is kept as drawn, and the desktop is cleaned up.
	creative: {
		id: "creative",
		label: "Creative session",
		preferences: {
			micEnabled: true,
			systemAudioEnabled: true,
			camEnabled: true,
			cursorCaptureMode: "system",
			autoZoomEnabled: false,
			hideDesktopIcons: true,
		},
	},
};

export function isSessionPresetId(value: unknown): value is SessionPresetId {
	return typeof value === "string" && (SESSION_PRESET_IDS as readonly string[]).includes(value);
}

/** Which preset the current preferences match exactly, or null once the user has changed a
 *  toggle by hand — the tray then shows no preset ticked rather than a claim that is false. */
export function matchingPreset(preferences: PresetPreferences): SessionPresetId | null {
	for (const id of SESSION_PRESET_IDS) {
		const preset = SESSION_PRESETS[id].preferences;
		const keys = Object.keys(preset) as (keyof PresetPreferences)[];
		if (keys.every((key) => preset[key] === preferences[key])) return id;
	}
	return null;
}
