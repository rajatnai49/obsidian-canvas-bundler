import { App, PluginSettingTab, Setting } from 'obsidian';
import type CanvasBundlePlugin from './main';

export type CompressionLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface CanvasBundleSettings {
	/** Max Markdown link hops from canvas notes (-1 = unlimited, 0 = canvas notes only). */
	maxLinkDepth: number;
	/** ZIP compression level (0 = no compression, 9 = smallest/slowest). */
	compressionLevel: CompressionLevel;
}

export const DEFAULT_SETTINGS: CanvasBundleSettings = {
	maxLinkDepth: -1,
	compressionLevel: 6,
};

export class CanvasBundleSettingTab extends PluginSettingTab {
	plugin: CanvasBundlePlugin;

	constructor(app: App, plugin: CanvasBundlePlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Max link depth")
			.setDesc(
				"How many Markdown link hops to follow from notes on the canvas. Attachments in exported notes are always included."
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("-1", "Unlimited (all linked notes)")
					.addOption("0", "0 (canvas notes only)")
					.addOption("1", "1 (direct links only)")
					.addOption("2", "2 (two hops)")
					.addOption("3", "3 (three hops)")
					.setValue(String(this.plugin.settings.maxLinkDepth))
					.onChange(async (value) => {
						this.plugin.settings.maxLinkDepth = Number(value);
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Compression level")
			.setDesc("Higher values produce smaller archives but take longer to compress.")
			.addSlider((slider) =>
				slider
					.setLimits(0, 9, 1)
					.setValue(this.plugin.settings.compressionLevel)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.compressionLevel = value as CompressionLevel;
						await this.plugin.saveSettings();
					})
			);
	}
}
