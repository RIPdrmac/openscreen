import { describe, expect, it, vi } from "vitest";

const register = vi.fn<(accelerator: string, callback: () => void) => boolean>();
const unregister = vi.fn<(accelerator: string) => void>();
vi.mock("electron", () => ({ globalShortcut: { register, unregister } }));

const { decideRecordHotkeyAction, formatAccelerator, registerRecordHotkey } = await import(
	"./recordHotkey"
);

const idle = {
	recording: false,
	startPending: false,
	window: "hud" as const,
	editorHasUnsavedChanges: false,
};

describe("decideRecordHotkeyAction", () => {
	it("stops a take that is recording, whatever window is up", () => {
		expect(decideRecordHotkeyAction({ ...idle, recording: true })).toBe("stop");
		expect(
			decideRecordHotkeyAction({
				...idle,
				recording: true,
				window: "editor",
				editorHasUnsavedChanges: true,
			}),
		).toBe("stop");
	});

	it("ignores the key while a take is being prepared, so it cannot start twice", () => {
		expect(decideRecordHotkeyAction({ ...idle, startPending: true })).toBe("ignore");
	});

	it("presses the HUD's own Record button when the HUD is up", () => {
		// Not start-new-recording: that recreates the HUD, which would throw away a running
		// countdown instead of cancelling it.
		expect(decideRecordHotkeyAction(idle)).toBe("press-hud-record");
	});

	it("hands a clean editor, or no window at all, over to the HUD", () => {
		expect(decideRecordHotkeyAction({ ...idle, window: "editor" })).toBe("start-new-recording");
		expect(decideRecordHotkeyAction({ ...idle, window: "none" })).toBe("start-new-recording");
	});

	it("refuses to close an editor holding unsaved edits", () => {
		expect(
			decideRecordHotkeyAction({ ...idle, window: "editor", editorHasUnsavedChanges: true }),
		).toBe("blocked-unsaved-edits");
	});
});

describe("registerRecordHotkey", () => {
	it("replaces the previous key instead of stacking a second one", () => {
		register.mockReturnValue(true);
		const onTrigger = () => undefined;
		expect(registerRecordHotkey("CommandOrControl+Alt+R", onTrigger)).toBe(true);
		expect(registerRecordHotkey("CommandOrControl+Alt+T", onTrigger)).toBe(true);
		expect(unregister).toHaveBeenCalledWith("CommandOrControl+Alt+R");
	});

	it("reports a key another app holds", () => {
		register.mockReturnValue(false);
		expect(registerRecordHotkey("CommandOrControl+Alt+R", () => undefined)).toBe(false);
	});

	it("reports an accelerator Electron cannot parse instead of throwing", () => {
		register.mockImplementation(() => {
			throw new Error("conversion failure");
		});
		expect(registerRecordHotkey("Hyper+Nope", () => undefined)).toBe(false);
	});
});

describe("formatAccelerator", () => {
	it("uses the macOS symbols on a Mac", () => {
		expect(formatAccelerator("CommandOrControl+Alt+R", "darwin")).toBe("⌘⌥R");
	});

	it("spells it out on Windows", () => {
		expect(formatAccelerator("CommandOrControl+Alt+R", "win32")).toBe("Ctrl+Alt+R");
	});
});
