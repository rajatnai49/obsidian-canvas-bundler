import export_canvas from 'core/export-canvas';
import {
	downloadZipFallback,
	pickZipSaveLocation,
	writeZipToHandle,
} from 'core/save-zip';
import { Notice, Plugin, TFile } from 'obsidian';
import {
	CanvasBundleSettingTab,
	DEFAULT_SETTINGS,
	type CanvasBundleSettings,
} from './settings';

export default class CanvasBundlePlugin extends Plugin {
	settings: CanvasBundleSettings = DEFAULT_SETTINGS;

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new CanvasBundleSettingTab(this.app, this));

		this.addCommand({
			id: "export-canvas-as-zip",
			name: "Export canvas as zip",
			callback: async () => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "canvas") {
					new Notice("No active canvas found!");
					return;
				}
				await this.exportCanvasFile(file);
			},
		});

		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => {
				if (file instanceof TFile && file.extension === "canvas") {
					menu.addItem((item) => {
						item
							.setTitle("Export canvas as zip")
							.setIcon("archive")
							.onClick(() => {
								void this.exportCanvasFile(file);
							});
					});
				}
			})
		);
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<CanvasBundleSettings> | null
		);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	private async exportCanvasFile(file: TFile): Promise<void> {
		try {
			const pick = await pickZipSaveLocation(file.basename);
			if (pick.status === "cancelled") {
				return;
			}

			const content = await this.app.vault.read(file);
			const result = await export_canvas(
				content,
				this.app,
				file.basename,
				file.path,
				{
					maxLinkDepth: this.settings.maxLinkDepth,
					compressionLevel: this.settings.compressionLevel,
				}
			);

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
	}
}
