import export_canvas from 'core/export-canvas';
import {
	downloadZipFallback,
	pickZipSaveLocation,
	writeZipToHandle,
} from 'core/save-zip';
import { Notice, Plugin } from 'obsidian';

export default class CanvasBundlePlugin extends Plugin {
	async onload() {
		this.addCommand({
			id: "export-canvas-as-zip",
			name: "Export canvas as zip",
			callback: async () => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "canvas") {
					new Notice("No active canvas found!");
					return;
				}

				try {
					const pick = await pickZipSaveLocation(file.basename);
					if (pick.status === "cancelled") {
						return;
					}

					const content = await this.app.vault.read(file);
					const result = await export_canvas(content, this.app, file.basename, file.path);

					if (pick.status === "selected") {
						await writeZipToHandle(pick.handle, result.zipData);
					} else {
						downloadZipFallback(file.basename, result.zipData);
					}

					const summary = `Exported ${result.notesCount} note(s), ${result.attachmentsCount} attachment(s)`;
					if (result.missing.length > 0) {
						console.warn("Canvas Bundle skipped missing files:", result.missing);
						new Notice(
							`${summary}. Skipped ${result.missing.length} missing file(s) — see _missing-links.txt.`,
							8000
						);
					} else {
						new Notice(`${summary}.`);
					}
				} catch (error) {
					console.error("Failed to export canvas bundle:", error);
					new Notice("Failed to export canvas bundle.");
				}
			},
		});
	}
}
