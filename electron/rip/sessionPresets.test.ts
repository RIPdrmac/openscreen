import { describe, expect, it } from "vitest";
import { DEFAULT_RECORDING_PREFERENCES } from "../app-settings";
import {
	isSessionPresetId,
	matchingPreset,
	SESSION_PRESET_IDS,
	SESSION_PRESETS,
} from "./sessionPresets";

describe("session presets", () => {
	it("only patch keys the HUD's recording preferences already have", () => {
		for (const id of SESSION_PRESET_IDS) {
			for (const key of Object.keys(SESSION_PRESETS[id].preferences)) {
				expect(DEFAULT_RECORDING_PREFERENCES).toHaveProperty(key);
			}
		}
	});

	it("never choose a device, only whether to use one", () => {
		for (const id of SESSION_PRESET_IDS) {
			expect(Object.keys(SESSION_PRESETS[id].preferences).some((k) => k.includes("Device"))).toBe(
				false,
			);
		}
	});

	it("are told apart by the toggles they set", () => {
		expect(matchingPreset(SESSION_PRESETS.dev.preferences)).toBe("dev");
		expect(matchingPreset(SESSION_PRESETS.creative.preferences)).toBe("creative");
	});

	it("match nothing once a toggle has been changed by hand", () => {
		expect(matchingPreset({ ...SESSION_PRESETS.dev.preferences, camEnabled: true })).toBeNull();
	});

	it("recognise only their own ids", () => {
		expect(isSessionPresetId("dev")).toBe(true);
		expect(isSessionPresetId("podcast")).toBe(false);
		expect(isSessionPresetId(undefined)).toBe(false);
	});
});
