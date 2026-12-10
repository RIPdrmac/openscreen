// One global key that starts a take or stops the one running. Main-process only: it reads
// the state main.ts already tracks and drives the HUD through the two events the tray and
// the editor's Record button already use, so there is no second recording path to keep in
// step with the first.
import { globalShortcut } from "electron";

export interface RecordHotkeyState {
	/** A take is capturing (main.ts `isRecording`). */
	recording: boolean;
	/** A take is being prepared (native helper starting, source being resolved). */
	startPending: boolean;
	/** What the app's main window currently is. */
	window: "none" | "hud" | "editor";
	editorHasUnsavedChanges: boolean;
}

export type RecordHotkeyAction =
	/** Send the HUD the tray's stop. */
	| "stop"
	/** A take is already on its way; a second start would race it. */
	| "ignore"
	/** The HUD is up: press its Record button (which also cancels a running countdown). */
	| "press-hud-record"
	/** No window, or a clean editor: hand over to the HUD, which starts the take itself. */
	| "start-new-recording"
	/** Handing over closes the editor without its save prompt, so refuse and say why. */
	| "blocked-unsaved-edits";

export function decideRecordHotkeyAction(state: RecordHotkeyState): RecordHotkeyAction {
	if (state.recording) return "stop";
	if (state.startPending) return "ignore";
	if (state.window === "hud") return "press-hud-record";
	if (state.window === "editor" && state.editorHasUnsavedChanges) return "blocked-unsaved-edits";
	return "start-new-recording";
}

let registered: string | null = null;

/** Registers the record key, replacing any earlier one. False when the OS or another app
 *  holds it: the caller says so, and the tray's Start/Stop items still work. */
export function registerRecordHotkey(accelerator: string, onTrigger: () => void): boolean {
	if (registered) {
		globalShortcut.unregister(registered);
		registered = null;
	}
	let ok = false;
	try {
		ok = globalShortcut.register(accelerator, onTrigger);
	} catch (error) {
		// An accelerator Electron cannot parse throws rather than returning false.
		console.warn(`[rip] record hotkey "${accelerator}" is not a valid accelerator:`, error);
		return false;
	}
	if (ok) {
		registered = accelerator;
		console.log(`[rip] Record hotkey registered: ${accelerator}`);
	} else {
		console.warn(`[rip] Record hotkey ${accelerator} is taken by another app or the OS.`);
	}
	return ok;
}

/** How the key reads in a menu: ⌘⌥R on macOS, Ctrl+Alt+R elsewhere. */
export function formatAccelerator(accelerator: string, platform: NodeJS.Platform): string {
	const parts = accelerator.split("+");
	if (platform !== "darwin") {
		return parts
			.map((part) =>
				part === "CommandOrControl" || part === "CmdOrCtrl" || part === "Control" ? "Ctrl" : part,
			)
			.join("+");
	}
	const symbols: Record<string, string> = {
		CommandOrControl: "⌘",
		CmdOrCtrl: "⌘",
		Command: "⌘",
		Cmd: "⌘",
		Control: "⌃",
		Ctrl: "⌃",
		Alt: "⌥",
		Option: "⌥",
		Shift: "⇧",
	};
	return parts.map((part) => symbols[part] ?? part).join("");
}
