// Every take, dev or creative, Mac or ProArt, lands in one folder you can find without
// opening the app: ~/Movies/Research in Public on macOS, Videos\Research in Public on
// Windows. It goes through the same custom-folder setting as Settings → Recordings
// folder, so the app's own picker can still move it.
import path from "node:path";
import type { RipSettingsStore } from "./ripSettings";

export const RIP_RECORDINGS_FOLDER_NAME = "Research in Public";

export function ripRecordingsFolder(videosDir: string): string {
	return path.join(videosDir, RIP_RECORDINGS_FOLDER_NAME);
}

export interface InitialiseRecordingsFolderDeps {
	store: Pick<RipSettingsStore, "get" | "set">;
	/** The OS videos folder: app.getPath("videos"). */
	videosDir: string;
	/** Whether recordings still go to the app's built-in default (nobody picked a folder). */
	isUsingDefaultFolder: () => boolean;
	setRecordingsDir: (dir: string) => Promise<string>;
}

/**
 * Points recordings at the Research in Public folder, once per installation. A folder the
 * user already picked is left alone, and so is a later reset to the default: the marker
 * is set either way, so this never runs a second time.
 */
export async function initialiseRipRecordingsFolder(
	deps: InitialiseRecordingsFolderDeps,
): Promise<string | null> {
	if (deps.store.get().recordingsFolderInitialised) return null;
	let applied: string | null = null;
	if (deps.isUsingDefaultFolder()) {
		applied = await deps.setRecordingsDir(ripRecordingsFolder(deps.videosDir));
	}
	deps.store.set({ recordingsFolderInitialised: true });
	return applied;
}
