/**
 * The base name every capture path gives a take's files, from the take's numeric id
 * (the epoch milliseconds it was started at). Shared by the renderer and the main
 * process because both build file names for the same take independently — the main
 * process names the screen file on the native paths, the renderer names the webcam
 * file — and the two must agree byte for byte.
 *
 * Local time, so the name matches the clock the person was looking at when they hit
 * record. Milliseconds stay in the name: Restart discards one take and starts the next
 * within the same second, and two takes sharing a name would let the discard of the
 * first delete the second.
 *
 * `RiP_2026-12-10_14-03-22_481` → `RiP_2026-12-10_14-03-22_481.mp4`,
 * `RiP_2026-12-10_14-03-22_481-webcam.mp4`, …
 */
export const RECORDING_NAME_PREFIX = "RiP_";

const pad = (value: number, width = 2) => String(value).padStart(width, "0");

export function recordingBaseName(recordingId: number): string {
	const at = new Date(recordingId);
	if (!Number.isFinite(recordingId) || Number.isNaN(at.getTime())) {
		throw new RangeError(`recording id is not a timestamp: ${recordingId}`);
	}
	const date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
	const time = `${pad(at.getHours())}-${pad(at.getMinutes())}-${pad(at.getSeconds())}`;
	return `${RECORDING_NAME_PREFIX}${date}_${time}_${pad(at.getMilliseconds(), 3)}`;
}
