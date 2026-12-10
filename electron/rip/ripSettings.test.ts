import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialiseRipRecordingsFolder, ripRecordingsFolder } from "./recordingsFolder";
import { DEFAULT_RIP_SETTINGS, RipSettingsStore } from "./ripSettings";

let userData: string;
beforeEach(() => {
	userData = mkdtempSync(path.join(tmpdir(), "rip-settings-"));
});
afterEach(() => {
	rmSync(userData, { recursive: true, force: true });
});

describe("RipSettingsStore", () => {
	it("reads defaults when there is no file yet", () => {
		expect(new RipSettingsStore(userData).get()).toEqual(DEFAULT_RIP_SETTINGS);
	});

	it("persists a change", () => {
		new RipSettingsStore(userData).set({ activePreset: "creative" });
		expect(new RipSettingsStore(userData).get().activePreset).toBe("creative");
		expect(
			JSON.parse(readFileSync(path.join(userData, "rip-settings.json"), "utf8")),
		).toMatchObject({ activePreset: "creative" });
	});

	it("falls back field by field on a hand-edited file", () => {
		writeFileSync(
			path.join(userData, "rip-settings.json"),
			JSON.stringify({ activePreset: "podcast", recordHotkey: "  Alt+F9 " }),
		);
		const settings = new RipSettingsStore(userData).get();
		expect(settings.activePreset).toBe(DEFAULT_RIP_SETTINGS.activePreset);
		expect(settings.recordHotkey).toBe("Alt+F9");
	});

	it("reads a corrupt file as defaults", () => {
		writeFileSync(path.join(userData, "rip-settings.json"), "{not json");
		expect(new RipSettingsStore(userData).get()).toEqual(DEFAULT_RIP_SETTINGS);
	});
});

describe("initialiseRipRecordingsFolder", () => {
	const DEFAULT = "/Users/me/Library/Application Support/Openscreen/recordings";
	const VIDEOS = "/Users/me/Movies";
	const DRIVE = "/Users/me/Library/CloudStorage/GoogleDrive-me/My Drive/THC_CREATIVE";

	/** The recordings-folder setting as main.ts holds it: a current folder, default or not. */
	function launch(drive: { folder: string; exists: boolean } | null, current = DEFAULT) {
		const folder = { current };
		const setRecordingsDir = vi.fn(async (dir: string) => {
			folder.current = dir;
			return dir;
		});
		return {
			folder,
			setRecordingsDir,
			deps: (store: RipSettingsStore) => ({
				store,
				videosDir: VIDEOS,
				findDriveFolder: () => drive,
				currentDir: () => folder.current,
				isUsingDefaultFolder: () => folder.current === DEFAULT,
				setRecordingsDir,
			}),
		};
	}

	it("points a fresh install at THC_CREATIVE in Google Drive, once", async () => {
		const store = new RipSettingsStore(userData);
		const run = launch({ folder: DRIVE, exists: true });
		expect(await initialiseRipRecordingsFolder(run.deps(store))).toEqual({
			kind: "drive",
			folder: DRIVE,
			created: false,
		});
		// A later change in Settings must stick.
		run.folder.current = DEFAULT;
		expect(await initialiseRipRecordingsFolder(run.deps(store))).toEqual({ kind: "unchanged" });
		expect(run.setRecordingsDir).toHaveBeenCalledTimes(1);
	});

	it("says when it had to create the Drive folder", async () => {
		const run = launch({ folder: DRIVE, exists: false });
		expect(await initialiseRipRecordingsFolder(run.deps(new RipSettingsStore(userData)))).toEqual({
			kind: "drive",
			folder: DRIVE,
			created: true,
		});
	});

	it("saves locally while Drive is missing, then moves to Drive once it appears", async () => {
		const store = new RipSettingsStore(userData);
		const first = launch(null);
		expect(await initialiseRipRecordingsFolder(first.deps(store))).toEqual({
			kind: "fallback",
			folder: ripRecordingsFolder(VIDEOS),
			changed: true,
		});
		// Next launch, Drive still not mounted: no second "moved" notice.
		const second = launch(null, first.folder.current);
		expect(await initialiseRipRecordingsFolder(second.deps(store))).toMatchObject({
			kind: "fallback",
			changed: false,
		});
		// Drive has mounted by the third launch.
		const third = launch({ folder: DRIVE, exists: true }, first.folder.current);
		expect(await initialiseRipRecordingsFolder(third.deps(store))).toMatchObject({
			kind: "drive",
		});
		expect(third.folder.current).toBe(DRIVE);
		expect(store.get().recordingsFolderInitialised).toBe(true);
	});

	it("leaves a folder the user already picked alone, even with Drive present", async () => {
		const store = new RipSettingsStore(userData);
		const run = launch({ folder: DRIVE, exists: true }, "/Volumes/Footage");
		expect(await initialiseRipRecordingsFolder(run.deps(store))).toEqual({ kind: "unchanged" });
		expect(run.setRecordingsDir).not.toHaveBeenCalled();
		expect(store.get().recordingsFolderInitialised).toBe(true);
	});

	it("tries again next launch if the Drive folder could not be created", async () => {
		const store = new RipSettingsStore(userData);
		const run = launch({ folder: DRIVE, exists: false });
		run.setRecordingsDir.mockRejectedValueOnce(new Error("EACCES"));
		await expect(initialiseRipRecordingsFolder(run.deps(store))).rejects.toThrow("EACCES");
		expect(store.get().recordingsFolderInitialised).toBe(false);
	});
});

describe("driveFolderName", () => {
	it("defaults to THC_CREATIVE", () => {
		expect(new RipSettingsStore(userData).get().driveFolderName).toBe("THC_CREATIVE");
	});

	it("refuses a path, so the setting cannot point outside Drive", () => {
		for (const name of ["../Desktop", "a/b", "a\\b", ".."]) {
			writeFileSync(
				path.join(userData, "rip-settings.json"),
				JSON.stringify({ driveFolderName: name }),
			);
			expect(new RipSettingsStore(userData).get().driveFolderName).toBe("THC_CREATIVE");
		}
	});
});
