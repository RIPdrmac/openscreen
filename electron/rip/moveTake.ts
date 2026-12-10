// Moves one take (every file that shares its base name: the screen video, the webcam video,
// the cursor sidecar, the session manifest) from one session subfolder to another, so a take
// recorded as Dev can follow a switch to Creative and back.
//
// All or nothing: a file that cannot move puts back the ones that already did. On Windows
// that is the expected failure while something still holds the video open.
import fs from "node:fs/promises";
import path from "node:path";
import { RECORDING_NAME_PREFIX } from "../../src/lib/recordingFileName";

const TAKE_NAME = /^RiP_(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})_(\d{3})$/;

/** The base name of the take a video file belongs to: `RiP_…_481` for `RiP_…_481-webcam.mp4`. */
export function takeBaseName(videoPath: string): string | null {
	const stem = path.parse(videoPath).name.replace(/-webcam$/, "");
	return TAKE_NAME.test(stem) ? stem : null;
}

/** When the take started, from its name (local time, as `recordingBaseName` wrote it). */
export function takeStartedAt(base: string): number | null {
	const m = TAKE_NAME.exec(base);
	if (!m) return null;
	const [, y, mo, d, h, mi, s, ms] = m.map(Number);
	return new Date(y, mo - 1, d, h, mi, s, ms).getTime();
}

/** The take's files among a folder's entries: the base followed by "." or "-", nothing else. */
export function takeFiles(entries: string[], base: string): string[] {
	if (!base.startsWith(RECORDING_NAME_PREFIX)) return [];
	return entries.filter(
		(name) => name.startsWith(base) && (name[base.length] === "." || name[base.length] === "-"),
	);
}

export interface MovedTake {
	files: string[];
	/** The session manifest as rewritten, when the take had one. */
	session: Record<string, unknown> | null;
}

type Rename = (from: string, to: string) => Promise<void>;

async function exists(file: string): Promise<boolean> {
	try {
		await fs.lstat(file);
		return true;
	} catch {
		return false;
	}
}

/** A manifest path that pointed into `fromDir` now points at the same file in `toDir`. */
function relocated(value: unknown, fromDir: string, toDir: string): unknown {
	if (typeof value !== "string") return value;
	return path.resolve(path.dirname(value)) === path.resolve(fromDir)
		? path.join(toDir, path.basename(value))
		: value;
}

export async function moveTake(
	base: string,
	fromDir: string,
	toDir: string,
	rename: Rename = fs.rename,
): Promise<MovedTake> {
	if (path.resolve(fromDir) === path.resolve(toDir)) throw new Error("already in that folder");
	const files = takeFiles(await fs.readdir(fromDir), base);
	if (files.length === 0) throw new Error(`no files for ${base} in ${fromDir}`);
	await fs.mkdir(toDir, { recursive: true });
	for (const name of files) {
		if (await exists(path.join(toDir, name))) {
			throw new Error(`${name} already exists in ${toDir}`);
		}
	}

	const moved: string[] = [];
	try {
		for (const name of files) {
			await rename(path.join(fromDir, name), path.join(toDir, name));
			moved.push(name);
		}
	} catch (error) {
		for (const name of moved.reverse()) {
			await rename(path.join(toDir, name), path.join(fromDir, name)).catch(() => undefined);
		}
		throw error;
	}

	// The manifest holds absolute paths to the videos; without this the editor would look for
	// them in the folder they just left.
	const manifestName = files.find((name) => name === `${base}.session.json`);
	let session: Record<string, unknown> | null = null;
	if (manifestName) {
		const manifest = path.join(toDir, manifestName);
		const parsed = JSON.parse(await fs.readFile(manifest, "utf8")) as Record<string, unknown>;
		session = {
			...parsed,
			screenVideoPath: relocated(parsed.screenVideoPath, fromDir, toDir),
			...("webcamVideoPath" in parsed
				? { webcamVideoPath: relocated(parsed.webcamVideoPath, fromDir, toDir) }
				: {}),
		};
		await fs.writeFile(manifest, `${JSON.stringify(session, null, 2)}\n`, "utf8");
	}
	return { files, session };
}
