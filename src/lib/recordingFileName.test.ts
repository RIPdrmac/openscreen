import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { recordingBaseName } from "./recordingFileName";

describe("recordingBaseName", () => {
	const originalTz = process.env.TZ;
	beforeEach(() => {
		// Local time is the point of the name, so pin the zone the test reads it in.
		process.env.TZ = "UTC";
	});
	afterEach(() => {
		process.env.TZ = originalTz;
	});

	it("names a take by the local date and time it started, with milliseconds", () => {
		expect(recordingBaseName(Date.UTC(2026, 11, 10, 14, 3, 22, 481))).toBe(
			"RiP_2026-12-10_14-03-22_481",
		);
	});

	it("zero-pads every field so names sort chronologically", () => {
		expect(recordingBaseName(Date.UTC(2027, 0, 2, 3, 4, 5, 6))).toBe("RiP_2027-01-02_03-04-05_006");
	});

	it("gives two takes in the same second different names", () => {
		const first = Date.UTC(2026, 11, 10, 14, 3, 22, 100);
		expect(recordingBaseName(first)).not.toBe(recordingBaseName(first + 1));
	});

	it("contains no character a Windows or macOS file name refuses", () => {
		expect(recordingBaseName(Date.now())).toMatch(/^[A-Za-z0-9_-]+$/);
	});

	it("refuses an id that is not a timestamp", () => {
		expect(() => recordingBaseName(Number.NaN)).toThrow(RangeError);
	});
});
