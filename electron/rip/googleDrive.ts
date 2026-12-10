// Finds the Google Drive for desktop folder on this machine, so recordings can default to a
// folder inside it (THC_CREATIVE) and sync without anyone moving files.
//
// Where Drive puts "My Drive" depends on the OS, the Drive mode, and the client's age:
//   macOS   ~/Library/CloudStorage/GoogleDrive-<account>/My Drive   (Drive for desktop, both modes)
//           /Volumes/GoogleDrive/My Drive                           (older streaming builds)
//           ~/Google Drive/My Drive, ~/Google Drive                 (mirror / Backup and Sync)
//   Windows G:\My Drive (any letter: streaming mounts a virtual drive, G by default)
//           %USERPROFILE%\My Drive                                  (mirroring)
//           %USERPROFILE%\Google Drive                              (Backup and Sync)
// Shared drives sit beside My Drive, under "Shared drives".
//
// Pure apart from the injected file-system probes, so every platform's layout is tested on
// the Linux CI (path.win32 / path.posix by platform, never the host's `path`).
import path from "node:path";

export const DEFAULT_DRIVE_FOLDER_NAME = "THC_CREATIVE";

export interface DriveProbe {
	platform: NodeJS.Platform;
	homeDir: string;
	isDirectory(dir: string): boolean;
	/** Entry names in a directory, or [] when it cannot be read. */
	list(dir: string): string[];
}

function pathFor(platform: NodeJS.Platform) {
	return platform === "win32" ? path.win32 : path.posix;
}

/** Every "My Drive" folder on this machine, most likely first. */
export function findMyDriveRoots(probe: DriveProbe): string[] {
	const p = pathFor(probe.platform);
	const candidates: string[] = [];
	if (probe.platform === "darwin") {
		const cloudStorage = p.join(probe.homeDir, "Library", "CloudStorage");
		for (const entry of probe.list(cloudStorage).sort()) {
			if (entry.startsWith("GoogleDrive")) {
				candidates.push(p.join(cloudStorage, entry, "My Drive"));
			}
		}
		candidates.push(
			"/Volumes/GoogleDrive/My Drive",
			p.join(probe.homeDir, "Google Drive", "My Drive"),
			p.join(probe.homeDir, "My Drive"),
			p.join(probe.homeDir, "Google Drive"),
		);
	} else if (probe.platform === "win32") {
		// D..Z: A and B can be floppy-drive letters, and probing one can stall or prompt.
		for (const letter of "GDEFHIJKLMNOPQRSTUVWXYZ") {
			candidates.push(`${letter}:\\My Drive`);
		}
		candidates.push(
			p.join(probe.homeDir, "My Drive"),
			p.join(probe.homeDir, "Google Drive", "My Drive"),
			p.join(probe.homeDir, "Google Drive"),
		);
	} else {
		// No official Linux client. Rclone/insync users can point Settings at their mount.
		candidates.push(p.join(probe.homeDir, "Google Drive"), p.join(probe.homeDir, "My Drive"));
	}
	return candidates.filter(
		(dir, index) => candidates.indexOf(dir) === index && probe.isDirectory(dir),
	);
}

export interface DriveFolderMatch {
	folder: string;
	/** False when Drive is there but the folder is not yet: it will be created in My Drive. */
	exists: boolean;
}

/**
 * Where `folderName` lives in Google Drive. An existing folder wins, in My Drive or in a
 * shared drive and on any signed-in account. If none exists yet, it goes at the top of
 * the first My Drive. Null when Drive is not on this machine, or not mounted right now.
 */
export function findDriveFolder(probe: DriveProbe, folderName: string): DriveFolderMatch | null {
	const p = pathFor(probe.platform);
	const roots = findMyDriveRoots(probe);
	for (const root of roots) {
		const inMyDrive = p.join(root, folderName);
		if (probe.isDirectory(inMyDrive)) return { folder: inMyDrive, exists: true };
		const sharedDrives = p.join(p.dirname(root), "Shared drives");
		for (const drive of probe.list(sharedDrives)) {
			const inShared = p.join(sharedDrives, drive, folderName);
			if (probe.isDirectory(inShared)) return { folder: inShared, exists: true };
		}
	}
	return roots.length > 0 ? { folder: p.join(roots[0], folderName), exists: false } : null;
}
