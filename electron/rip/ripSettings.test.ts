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
	it("points a fresh install at the Research in Public folder, once", async () => {
		const store = new RipSettingsStore(userData);
		const setRecordingsDir = vi.fn(async (dir: string) => dir);
		const deps = {
			store,
			videosDir: "/Users/me/Movies",
			isUsingDefaultFolder: () => true,
			setRecordingsDir,
		};
		expect(await initialiseRipRecordingsFolder(deps)).toBe(ripRecordingsFolder("/Users/me/Movies"));
		// A later reset to the default in Settings must stick.
		expect(await initialiseRipRecordingsFolder(deps)).toBeNull();
		expect(setRecordingsDir).toHaveBeenCalledTimes(1);
	});

	it("leaves a folder the user already picked alone", async () => {
		const setRecordingsDir = vi.fn(async (dir: string) => dir);
		await initialiseRipRecordingsFolder({
			store: new RipSettingsStore(userData),
			videosDir: "/Users/me/Movies",
			isUsingDefaultFolder: () => false,
			setRecordingsDir,
		});
		expect(setRecordingsDir).not.toHaveBeenCalled();
	});

	it("tries again next launch if the folder could not be created", async () => {
		const store = new RipSettingsStore(userData);
		await expect(
			initialiseRipRecordingsFolder({
				store,
				videosDir: "/nope",
				isUsingDefaultFolder: () => true,
				setRecordingsDir: async () => {
					throw new Error("EACCES");
				},
			}),
		).rejects.toThrow("EACCES");
		expect(store.get().recordingsFolderInitialised).toBe(false);
	});
});
