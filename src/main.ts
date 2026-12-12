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
					const zipped = await export_canvas(content, this.app, file.basename, file.path);

					if (pick.status === "selected") {
						await writeZipToHandle(pick.handle, zipped);
					} else {
						downloadZipFallback(file.basename, zipped);
					}

					new Notice("Canvas bundle exported.");
				} catch (error) {
					console.error("Failed to export canvas bundle:", error);
					new Notice("Failed to export canvas bundle.");
				}
			},
		});
	}
}
