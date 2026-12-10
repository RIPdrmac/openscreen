import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DriveFolderMatch } from "./googleDrive";
import {
	baseForPickedFolder,
	initialiseRipRecordingsFolder,
	ripRecordingsFolder,
	sessionFolder,
} from "./recordingsFolder";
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
	const VIDEOS = "/Users/me/Movies";
	const DRIVE = "/Users/me/Library/CloudStorage/GoogleDrive-me/My Drive/THC_CREATIVE";

	/** One launch. The base lives in the store, as in main.ts; `custom` is a folder picked
	 *  before this edition ran, which sets a recordings folder but no base. */
	function launch(store: RipSettingsStore, drive: DriveFolderMatch | null, custom = false) {
		const setRecordingsBase = vi.fn(async (base: string) => {
			store.set({ recordingsBase: base });
			return sessionFolder(base, store.get().activePreset);
		});
		const deps = {
			store,
			videosDir: VIDEOS,
			findDriveFolder: () => drive,
			isUsingDefaultFolder: () => !custom && store.get().recordingsBase === null,
			setRecordingsBase,
		};
		return { deps, setRecordingsBase };
	}

	it("points a fresh install at THC_CREATIVE in Google Drive, once", async () => {
		const store = new RipSettingsStore(userData);
		const first = launch(store, { folder: DRIVE, exists: true });
		expect(await initialiseRipRecordingsFolder(first.deps)).toEqual({
			kind: "drive",
			folder: DRIVE,
			created: false,
		});
		expect(store.get().recordingsBase).toBe(DRIVE);
		// A later change in Settings must stick.
		store.set({ recordingsBase: null });
		const second = launch(store, { folder: DRIVE, exists: true });
		expect(await initialiseRipRecordingsFolder(second.deps)).toEqual({ kind: "unchanged" });
		expect(second.setRecordingsBase).not.toHaveBeenCalled();
	});

	it("says when it had to create the Drive folder", async () => {
		const run = launch(new RipSettingsStore(userData), { folder: DRIVE, exists: false });
		expect(await initialiseRipRecordingsFolder(run.deps)).toEqual({
			kind: "drive",
			folder: DRIVE,
			created: true,
		});
	});

	it("saves locally while Drive is missing, then moves to Drive once it appears", async () => {
		const store = new RipSettingsStore(userData);
		expect(await initialiseRipRecordingsFolder(launch(store, null).deps)).toEqual({
			kind: "fallback",
			folder: ripRecordingsFolder(VIDEOS),
			changed: true,
		});
		// Next launch, Drive still not mounted: no second "moved" notice.
		expect(await initialiseRipRecordingsFolder(launch(store, null).deps)).toMatchObject({
			kind: "fallback",
			changed: false,
		});
		// Drive has mounted by the third launch.
		const third = launch(store, { folder: DRIVE, exists: true });
		expect(await initialiseRipRecordingsFolder(third.deps)).toMatchObject({ kind: "drive" });
		expect(store.get()).toMatchObject({ recordingsBase: DRIVE, recordingsFolderInitialised: true });
	});

	it("leaves a folder the user already picked alone, even with Drive present", async () => {
		const store = new RipSettingsStore(userData);
		const run = launch(store, { folder: DRIVE, exists: true }, true);
		expect(await initialiseRipRecordingsFolder(run.deps)).toEqual({ kind: "unchanged" });
		expect(run.setRecordingsBase).not.toHaveBeenCalled();
		expect(store.get().recordingsFolderInitialised).toBe(true);
	});

	it("tries again next launch if the Drive folder could not be created", async () => {
		const store = new RipSettingsStore(userData);
		const run = launch(store, { folder: DRIVE, exists: false });
		run.setRecordingsBase.mockRejectedValueOnce(new Error("EACCES"));
		await expect(initialiseRipRecordingsFolder(run.deps)).rejects.toThrow("EACCES");
		expect(store.get().recordingsFolderInitialised).toBe(false);
	});
});

describe("session subfolders", () => {
	// Built with the host's path rules, like the code under test, so this passes on the
	// Mac and the ProArt as well as on Linux CI.
	const BASE = path.resolve("Drive", "THC_CREATIVE");

	it("file dev and creative takes in their own subfolders of the base", () => {
		expect(sessionFolder(BASE, "dev")).toBe(path.join(BASE, "Dev sessions"));
		expect(sessionFolder(BASE, "creative")).toBe(path.join(BASE, "Creative sessions"));
	});

	it("take a picked subfolder's parent as the base, so subfolders never nest", () => {
		expect(baseForPickedFolder(path.join(BASE, "Dev sessions"))).toBe(BASE);
		expect(baseForPickedFolder(path.join(BASE, "Creative sessions") + path.sep)).toBe(BASE);
		expect(baseForPickedFolder(BASE)).toBe(BASE);
	});

	it("keep the base in the settings file, refusing a relative path", () => {
		const store = new RipSettingsStore(userData);
		store.set({ recordingsBase: BASE });
		expect(new RipSettingsStore(userData).get().recordingsBase).toBe(BASE);
		writeFileSync(
			path.join(userData, "rip-settings.json"),
			JSON.stringify({ recordingsBase: "THC_CREATIVE" }),
		);
		expect(new RipSettingsStore(userData).get().recordingsBase).toBeNull();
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
