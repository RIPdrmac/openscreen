// Every take, dev or creative, Mac or ProArt, lands under one base folder: THC_CREATIVE in
// Google Drive, which then syncs it to the other machine. Inside it each kind of session
// has its own subfolder, chosen by the active preset:
//
//   THC_CREATIVE/Dev sessions/RiP_2026-12-10_14-03-22_481.mp4
//   THC_CREATIVE/Creative sessions/RiP_2026-12-10_18-40-05_112.mp4
//
// It goes through the same custom-folder setting as the recordings-folder picker (editor →
// Record, and the tray). A folder picked there becomes the new base, and a folder picked by
// hand is never moved back to Drive.
import path from "node:path";
import type { DriveFolderMatch } from "./googleDrive";
import type { RipSettingsStore } from "./ripSettings";
import type { SessionPresetId } from "./sessionPresets";

/** Used while Google Drive is not on this machine or not mounted yet. */
export const RIP_RECORDINGS_FOLDER_NAME = "Research in Public";

export const SESSION_SUBFOLDERS: Record<SessionPresetId, string> = {
	dev: "Dev sessions",
	creative: "Creative sessions",
};

export function ripRecordingsFolder(videosDir: string): string {
	return path.join(videosDir, RIP_RECORDINGS_FOLDER_NAME);
}

/** Where a take of this kind is written, under the base folder. */
export function sessionFolder(base: string, preset: SessionPresetId): string {
	return path.join(base, SESSION_SUBFOLDERS[preset]);
}

/**
 * The base a picked folder stands for. Picking "Dev sessions" itself means its parent:
 * taking it as the base would file the next take in "Dev sessions/Dev sessions".
 */
export function baseForPickedFolder(picked: string): string {
	const resolved = path.resolve(picked);
	const name = path.basename(resolved);
	return Object.values(SESSION_SUBFOLDERS).includes(name) ? path.dirname(resolved) : resolved;
}

export interface InitialiseRecordingsFolderDeps {
	store: Pick<RipSettingsStore, "get" | "set">;
	/** The OS videos folder: app.getPath("videos"). */
	videosDir: string;
	/** Where the Drive folder is on this machine, or null when Drive is not available. */
	findDriveFolder: () => DriveFolderMatch | null;
	/** Whether recordings still go to the app's built-in default (nobody picked a folder). */
	isUsingDefaultFolder: () => boolean;
	/** Makes `base` the base folder; recordings then go to its subfolder for the preset. */
	setRecordingsBase: (base: string) => Promise<string>;
}

export type InitialiseResult =
	| { kind: "drive"; folder: string; created: boolean }
	/** Drive not found: saving locally for now, Drive is looked for again next launch. */
	| { kind: "fallback"; folder: string; changed: boolean }
	/** Already settled on an earlier launch, or the user chose a folder themselves. */
	| { kind: "unchanged" };

/**
 * Points recordings at the Drive folder once Drive is found, and marks that done so a later
 * choice in Settings sticks. Until then they go to the local fallback, and each launch
 * looks for Drive again, as long as the base is still that fallback. Drive streaming
 * mounts after login, so the first launch can easily miss it.
 */
export async function initialiseRipRecordingsFolder(
	deps: InitialiseRecordingsFolderDeps,
): Promise<InitialiseResult> {
	const settings = deps.store.get();
	if (settings.recordingsFolderInitialised) return { kind: "unchanged" };

	const fallback = ripRecordingsFolder(deps.videosDir);
	const base = settings.recordingsBase;
	if (!deps.isUsingDefaultFolder() && base !== fallback) {
		// A folder picked by hand before this edition ran, or since: theirs to keep.
		deps.store.set({ recordingsFolderInitialised: true });
		return { kind: "unchanged" };
	}

	const drive = deps.findDriveFolder();
	if (drive) {
		await deps.setRecordingsBase(drive.folder);
		deps.store.set({ recordingsFolderInitialised: true });
		return { kind: "drive", folder: drive.folder, created: !drive.exists };
	}

	if (base === fallback) return { kind: "fallback", folder: fallback, changed: false };
	await deps.setRecordingsBase(fallback);
	return { kind: "fallback", folder: fallback, changed: true };
}
