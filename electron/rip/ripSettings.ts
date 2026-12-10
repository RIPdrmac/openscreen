// Research in Public's own settings, in a file of their own (<userData>/rip-settings.json)
// so this fork's additions never share a schema with upstream's recording-settings.json:
// merging upstream stays a matter of merging code, not of reconciling two settings
// formats.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renameSyncWithFallback } from "../atomic-rename";
import { DEFAULT_DRIVE_FOLDER_NAME } from "./googleDrive";
import { DEFAULT_SESSION_PRESET, isSessionPresetId, type SessionPresetId } from "./sessionPresets";

/** Ctrl+Alt+R on Windows, Cmd+Option+R on macOS. Avoids Ctrl/Cmd+Shift+R, the browser hard
 *  reload a dev session uses constantly: a global shortcut takes its key from every app. */
export const DEFAULT_RECORD_HOTKEY = "CommandOrControl+Alt+R";

export interface RipSettings {
	activePreset: SessionPresetId;
	/** An Electron accelerator. Edit the file to change it; read at launch. */
	recordHotkey: string;
	/** The Google Drive folder recordings default to, looked up by name in My Drive and in
	 *  shared drives. Only read until a folder has been settled on. */
	driveFolderName: string;
	/**
	 * Set once recordings have been pointed at the Drive folder (or at a folder the user chose).
	 * Kept so a later "reset to default" in Settings is a choice that sticks, rather than
	 * something the next launch quietly undoes.
	 */
	recordingsFolderInitialised: boolean;
	/**
	 * The folder the per-session subfolders go in (THC_CREATIVE, normally): recordings are
	 * written to `<base>/Dev sessions` or `<base>/Creative sessions` by the active preset.
	 * Null after a reset to the app's built-in default, which has no subfolders.
	 */
	recordingsBase: string | null;
}

export const DEFAULT_RIP_SETTINGS: RipSettings = {
	activePreset: DEFAULT_SESSION_PRESET,
	recordHotkey: DEFAULT_RECORD_HOTKEY,
	driveFolderName: DEFAULT_DRIVE_FOLDER_NAME,
	recordingsFolderInitialised: false,
	recordingsBase: null,
};

const FILE_NAME = "rip-settings.json";

function parse(value: unknown): RipSettings {
	if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULT_RIP_SETTINGS;
	const raw = value as Record<string, unknown>;
	return {
		activePreset: isSessionPresetId(raw.activePreset)
			? raw.activePreset
			: DEFAULT_RIP_SETTINGS.activePreset,
		recordHotkey:
			typeof raw.recordHotkey === "string" && raw.recordHotkey.trim().length > 0
				? raw.recordHotkey.trim()
				: DEFAULT_RIP_SETTINGS.recordHotkey,
		// A name, not a path: a separator here would let the setting point outside Drive.
		driveFolderName:
			typeof raw.driveFolderName === "string" &&
			raw.driveFolderName.trim().length > 0 &&
			!/[\\/]/.test(raw.driveFolderName) &&
			raw.driveFolderName.trim() !== "." &&
			raw.driveFolderName.trim() !== ".."
				? raw.driveFolderName.trim()
				: DEFAULT_RIP_SETTINGS.driveFolderName,
		recordingsFolderInitialised:
			typeof raw.recordingsFolderInitialised === "boolean"
				? raw.recordingsFolderInitialised
				: DEFAULT_RIP_SETTINGS.recordingsFolderInitialised,
		recordingsBase:
			typeof raw.recordingsBase === "string" && path.isAbsolute(raw.recordingsBase)
				? raw.recordingsBase
				: null,
	};
}

export class RipSettingsStore {
	private readonly file: string;

	constructor(userData: string) {
		this.file = path.join(userData, FILE_NAME);
	}

	get(): RipSettings {
		try {
			return parse(JSON.parse(readFileSync(this.file, "utf8")));
		} catch {
			return DEFAULT_RIP_SETTINGS;
		}
	}

	set(patch: Partial<RipSettings>): RipSettings {
		const next = parse({ ...this.get(), ...patch });
		const temporary = `${this.file}.${process.pid}.${Date.now()}.tmp`;
		try {
			writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`, "utf8");
			renameSyncWithFallback(temporary, this.file);
		} finally {
			rmSync(temporary, { force: true });
		}
		return next;
	}
}
