import path from "node:path";
import { describe, expect, it } from "vitest";
import { type DriveProbe, findDriveFolder, findMyDriveRoots } from "./googleDrive";

/** A fake file system: the directories that exist, by full path in the platform's syntax. */
function probe(platform: NodeJS.Platform, homeDir: string, dirs: string[]): DriveProbe {
	const p = platform === "win32" ? path.win32 : path.posix;
	const set = new Set(dirs);
	return {
		platform,
		homeDir,
		isDirectory: (dir) => set.has(dir),
		list: (dir) => dirs.filter((d) => p.dirname(d) === dir && d !== dir).map((d) => p.basename(d)),
	};
}

const MAC_HOME = "/Users/mac";
const CLOUD = "/Users/mac/Library/CloudStorage";
const WIN_HOME = "C:\\Users\\mac";

describe("findDriveFolder on macOS", () => {
	it("finds THC_CREATIVE in Drive for desktop's CloudStorage folder", () => {
		const fs = probe("darwin", MAC_HOME, [
			CLOUD,
			`${CLOUD}/GoogleDrive-me@example.com`,
			`${CLOUD}/GoogleDrive-me@example.com/My Drive`,
			`${CLOUD}/GoogleDrive-me@example.com/My Drive/THC_CREATIVE`,
		]);
		expect(findDriveFolder(fs, "THC_CREATIVE")).toEqual({
			folder: `${CLOUD}/GoogleDrive-me@example.com/My Drive/THC_CREATIVE`,
			exists: true,
		});
	});

	it("picks the signed-in account that actually has the folder", () => {
		const fs = probe("darwin", MAC_HOME, [
			CLOUD,
			`${CLOUD}/GoogleDrive-a@example.com`,
			`${CLOUD}/GoogleDrive-a@example.com/My Drive`,
			`${CLOUD}/GoogleDrive-b@example.com`,
			`${CLOUD}/GoogleDrive-b@example.com/My Drive`,
			`${CLOUD}/GoogleDrive-b@example.com/My Drive/THC_CREATIVE`,
		]);
		expect(findDriveFolder(fs, "THC_CREATIVE")?.folder).toBe(
			`${CLOUD}/GoogleDrive-b@example.com/My Drive/THC_CREATIVE`,
		);
	});

	it("finds it in a shared drive", () => {
		const fs = probe("darwin", MAC_HOME, [
			CLOUD,
			`${CLOUD}/GoogleDrive-me@example.com`,
			`${CLOUD}/GoogleDrive-me@example.com/My Drive`,
			`${CLOUD}/GoogleDrive-me@example.com/Shared drives`,
			`${CLOUD}/GoogleDrive-me@example.com/Shared drives/Studio`,
			`${CLOUD}/GoogleDrive-me@example.com/Shared drives/Studio/THC_CREATIVE`,
		]);
		expect(findDriveFolder(fs, "THC_CREATIVE")?.folder).toBe(
			`${CLOUD}/GoogleDrive-me@example.com/Shared drives/Studio/THC_CREATIVE`,
		);
	});

	it("puts a missing folder at the top of My Drive", () => {
		const fs = probe("darwin", MAC_HOME, [
			CLOUD,
			`${CLOUD}/GoogleDrive-me@example.com`,
			`${CLOUD}/GoogleDrive-me@example.com/My Drive`,
		]);
		expect(findDriveFolder(fs, "THC_CREATIVE")).toEqual({
			folder: `${CLOUD}/GoogleDrive-me@example.com/My Drive/THC_CREATIVE`,
			exists: false,
		});
	});

	it("ignores other CloudStorage providers", () => {
		const fs = probe("darwin", MAC_HOME, [CLOUD, `${CLOUD}/Dropbox`, `${CLOUD}/Dropbox/My Drive`]);
		expect(findMyDriveRoots(fs)).toEqual([]);
	});
});

describe("findDriveFolder on Windows", () => {
	it("finds THC_CREATIVE on the streaming drive letter", () => {
		const fs = probe("win32", WIN_HOME, ["G:\\My Drive", "G:\\My Drive\\THC_CREATIVE"]);
		expect(findDriveFolder(fs, "THC_CREATIVE")).toEqual({
			folder: "G:\\My Drive\\THC_CREATIVE",
			exists: true,
		});
	});

	it("finds it when Drive streams to a letter other than G", () => {
		const fs = probe("win32", WIN_HOME, ["H:\\My Drive", "H:\\My Drive\\THC_CREATIVE"]);
		expect(findDriveFolder(fs, "THC_CREATIVE")?.folder).toBe("H:\\My Drive\\THC_CREATIVE");
	});

	it("finds it in mirror mode under the user's profile", () => {
		const fs = probe("win32", WIN_HOME, [
			"C:\\Users\\mac\\My Drive",
			"C:\\Users\\mac\\My Drive\\THC_CREATIVE",
		]);
		expect(findDriveFolder(fs, "THC_CREATIVE")?.folder).toBe(
			"C:\\Users\\mac\\My Drive\\THC_CREATIVE",
		);
	});

	it("finds it in a shared drive on the streaming letter", () => {
		const fs = probe("win32", WIN_HOME, [
			"G:\\My Drive",
			"G:\\Shared drives",
			"G:\\Shared drives\\Studio",
			"G:\\Shared drives\\Studio\\THC_CREATIVE",
		]);
		expect(findDriveFolder(fs, "THC_CREATIVE")?.folder).toBe(
			"G:\\Shared drives\\Studio\\THC_CREATIVE",
		);
	});
});

describe("findDriveFolder without Drive", () => {
	it("answers null when Drive is not installed or not mounted yet", () => {
		expect(findDriveFolder(probe("darwin", MAC_HOME, []), "THC_CREATIVE")).toBeNull();
		expect(findDriveFolder(probe("win32", WIN_HOME, []), "THC_CREATIVE")).toBeNull();
	});
});
