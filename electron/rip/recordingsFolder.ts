// Every take, dev or creative, Mac or ProArt, lands in one folder: THC_CREATIVE in Google
// Drive, which then syncs it to the other machine. It goes through the same custom-folder
// setting as the recordings-folder picker (editor → Record, and the tray), so moving it is
// one click, and a folder the user picked is never overridden.
import path from "node:path";
import type { DriveFolderMatch } from "./googleDrive";
import type { RipSettingsStore } from "./ripSettings";

/** Used while Google Drive is not on this machine or not mounted yet. */
export const RIP_RECORDINGS_FOLDER_NAME = "Research in Public";

export function ripRecordingsFolder(videosDir: string): string {
	return path.join(videosDir, RIP_RECORDINGS_FOLDER_NAME);
}

export interface InitialiseRecordingsFolderDeps {
	store: Pick<RipSettingsStore, "get" | "set">;
	/** The OS videos folder: app.getPath("videos"). */
	videosDir: string;
	/** Where the Drive folder is on this machine, or null when Drive is not available. */
	findDriveFolder: () => DriveFolderMatch | null;
	currentDir: () => string;
	/** Whether recordings still go to the app's built-in default (nobody picked a folder). */
	isUsingDefaultFolder: () => boolean;
	setRecordingsDir: (dir: string) => Promise<string>;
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
 * looks for Drive again, as long as the folder is still that fallback. Drive streaming
 * mounts after login, so the first launch can easily miss it.
 */
export async function initialiseRipRecordingsFolder(
	deps: InitialiseRecordingsFolderDeps,
): Promise<InitialiseResult> {
	if (deps.store.get().recordingsFolderInitialised) return { kind: "unchanged" };

	const fallback = ripRecordingsFolder(deps.videosDir);
	const current = deps.currentDir();
	if (!deps.isUsingDefaultFolder() && current !== fallback) {
		// A folder picked by hand before this edition ran, or since: theirs to keep.
		deps.store.set({ recordingsFolderInitialised: true });
		return { kind: "unchanged" };
	}

	const drive = deps.findDriveFolder();
	if (drive) {
		const folder = await deps.setRecordingsDir(drive.folder);
		deps.store.set({ recordingsFolderInitialised: true });
		return { kind: "drive", folder, created: !drive.exists };
	}

	if (current === fallback) return { kind: "fallback", folder: fallback, changed: false };
	const folder = await deps.setRecordingsDir(fallback);
	return { kind: "fallback", folder, changed: true };
}
