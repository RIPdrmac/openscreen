import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordingBaseName } from "../../src/lib/recordingFileName";
import { moveTake, takeBaseName, takeFiles, takeStartedAt } from "./moveTake";

const BASE = "RiP_2026-12-10_14-03-22_481";
let root: string;
let dev: string;
let creative: string;

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), "rip-move-"));
	dev = path.join(root, "Dev sessions");
	creative = path.join(root, "Creative sessions");
	mkdirSync(dev);
});
afterEach(() => {
	rmSync(root, { recursive: true, force: true });
});

/** A take as the capture paths leave it, plus an older take that must stay put. */
function recordTake() {
	for (const name of [`${BASE}.mp4`, `${BASE}-webcam.mp4`, `${BASE}.mp4.cursor.json`]) {
		writeFileSync(path.join(dev, name), name);
	}
	writeFileSync(
		path.join(dev, `${BASE}.session.json`),
		JSON.stringify({
			screenVideoPath: path.join(dev, `${BASE}.mp4`),
			webcamVideoPath: path.join(dev, `${BASE}-webcam.mp4`),
			createdAt: 1,
		}),
	);
	writeFileSync(path.join(dev, "RiP_2026-12-10_14-03-22_480.mp4"), "older take");
}

describe("take names", () => {
	it("finds the take a screen or webcam video belongs to", () => {
		expect(takeBaseName(`/x/${BASE}.mp4`)).toBe(BASE);
		expect(takeBaseName(`/x/${BASE}-webcam.webm`)).toBe(BASE);
		expect(takeBaseName("/x/holiday.mp4")).toBeNull();
	});

	it("reads back the start time recordingBaseName wrote", () => {
		const id = new Date(2026, 11, 10, 14, 3, 22, 481).getTime();
		expect(takeStartedAt(recordingBaseName(id))).toBe(id);
	});

	it("picks only the take's own files, not a take one millisecond apart", () => {
		expect(
			takeFiles(
				[`${BASE}.mp4`, `${BASE}-webcam.mp4`, "RiP_2026-12-10_14-03-22_4810.mp4", "notes.txt"],
				BASE,
			),
		).toEqual([`${BASE}.mp4`, `${BASE}-webcam.mp4`]);
	});
});

describe("moveTake", () => {
	it("moves every file of the take and nothing else", async () => {
		recordTake();
		await moveTake(BASE, dev, creative);
		expect(readdirSync(creative).sort()).toEqual(
			[
				`${BASE}-webcam.mp4`,
				`${BASE}.mp4`,
				`${BASE}.mp4.cursor.json`,
				`${BASE}.session.json`,
			].sort(),
		);
		expect(readdirSync(dev)).toEqual(["RiP_2026-12-10_14-03-22_480.mp4"]);
	});

	it("points the manifest at the videos' new place", async () => {
		recordTake();
		const { session } = await moveTake(BASE, dev, creative);
		const onDisk = JSON.parse(readFileSync(path.join(creative, `${BASE}.session.json`), "utf8"));
		expect(onDisk).toEqual(session);
		expect(onDisk).toMatchObject({
			screenVideoPath: path.join(creative, `${BASE}.mp4`),
			webcamVideoPath: path.join(creative, `${BASE}-webcam.mp4`),
			createdAt: 1,
		});
	});

	it("moves back again, so a wrong switch can be undone", async () => {
		recordTake();
		await moveTake(BASE, dev, creative);
		await moveTake(BASE, creative, dev);
		const manifest = JSON.parse(readFileSync(path.join(dev, `${BASE}.session.json`), "utf8"));
		expect(manifest.screenVideoPath).toBe(path.join(dev, `${BASE}.mp4`));
	});

	it("refuses to overwrite a file already in the target folder", async () => {
		recordTake();
		mkdirSync(creative);
		writeFileSync(path.join(creative, `${BASE}.mp4`), "someone else's");
		await expect(moveTake(BASE, dev, creative)).rejects.toThrow("already exists");
		expect(readdirSync(dev)).toHaveLength(5);
	});

	it("puts everything back when a file cannot move (Windows: still open)", async () => {
		recordTake();
		let calls = 0;
		const rename = vi.fn(async (from: string, to: string) => {
			calls += 1;
			if (calls === 3) throw Object.assign(new Error("EBUSY"), { code: "EBUSY" });
			await fs.rename(from, to);
		});
		await expect(moveTake(BASE, dev, creative, rename)).rejects.toThrow("EBUSY");
		expect(readdirSync(dev)).toHaveLength(5);
		expect(readdirSync(creative)).toEqual([]);
	});
});
