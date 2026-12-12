interface SaveFilePickerOptions {
	suggestedName?: string;
	types?: Array<{
		description?: string;
		accept: Record<string, string[]>;
	}>;
}

interface WritableFileStream {
	write(data: BufferSource): Promise<void>;
	close(): Promise<void>;
	abort(): Promise<void>;
}

export interface ZipFileHandle {
	createWritable(): Promise<WritableFileStream>;
}

type WindowWithFilePicker = Window & {
	showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<ZipFileHandle>;
};

export type PickSaveResult =
	| { status: "selected"; handle: ZipFileHandle }
	| { status: "cancelled" }
	| { status: "unsupported" };

export async function pickZipSaveLocation(suggestedName: string): Promise<PickSaveResult> {
	const picker = (window as WindowWithFilePicker).showSaveFilePicker;
	if (typeof picker !== "function") {
		return { status: "unsupported" };
	}

	try {
		const handle = await picker({
			suggestedName: `${suggestedName}.zip`,
			types: [
				{
					description: "ZIP archive",
					accept: { "application/zip": [".zip"] },
				},
			],
		});
		return { status: "selected", handle };
	} catch (error) {
		if (error instanceof DOMException && error.name === "AbortError") {
			return { status: "cancelled" };
		}
		throw error;
	}
}

export async function writeZipToHandle(handle: ZipFileHandle, data: Uint8Array): Promise<void> {
	const writable = await handle.createWritable();
	try {
		await writable.write(new Uint8Array(data));
		await writable.close();
	} catch (error) {
		await writable.abort();
		throw error;
	}
}

export function downloadZipFallback(fileName: string, data: Uint8Array): void {
	const blob = new Blob([new Uint8Array(data)], { type: "application/zip" });
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = `${fileName}.zip`;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(url);
}
