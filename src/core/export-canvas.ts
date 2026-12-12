import { strToU8, zip, type Zippable } from 'fflate';
import { App, parseLinktext, TFile } from 'obsidian';
import type {
	CanvasData,
	CanvasFileData,
	CanvasGroupData,
	CanvasTextData,
} from 'obsidian/canvas';
import type { CompressionLevel } from '../settings';

const ATTACHMENT_FOLDER = "attachments"
const NOTES_FOLDER = "notes"

interface FileToProcess {
	file: TFile
	newFileName: string;
	depth: number;
}

export interface ExportCanvasOptions {
	maxLinkDepth?: number;
	compressionLevel?: CompressionLevel;
}

export interface MissingReference {
	source: string;
	target: string;
}

export interface ExportCanvasResult {
	zipData: Uint8Array;
	notesCount: number;
	attachmentsCount: number;
	missing: MissingReference[];
}

export default async function export_canvas(
	canvasRaw: string,
	app: App,
	canvasName: string,
	canvasPath: string,
	options: ExportCanvasOptions = {}
): Promise<ExportCanvasResult> {
	// User settings
	const maxLinkDepth = options.maxLinkDepth ?? -1;
	const compressionLevel = options.compressionLevel ?? 6;

	const visitedNotes = new Set<string>();
	const usedNames = new Set<string>();
	const filePathNameMapping = new Map<string, string>();

	// For export summary
	const missing: MissingReference[] = [];
	const seenMissing = new Set<string>();
	let attachmentsCount = 0;

	const canvasObjectData = JSON.parse(canvasRaw) as CanvasData
	const nodes = canvasObjectData.nodes

	let canvasFileNodes: CanvasFileData[] = [];
	let canvasAttachmentNodes: CanvasFileData[] = [];
	let canvasGroupNodes: CanvasGroupData[] = [];
	const canvasTextNodes: CanvasTextData[] = [];

	nodes.forEach((node) => {
		if (node.type == "file" && isMarkdownFile(node.file)) {
			canvasFileNodes.push(node)
		} else if (node.type == "file") {
			canvasAttachmentNodes.push(node)
		} else if (node.type == "group") {
			canvasGroupNodes.push(node)
		} else if (node.type === "text") {
			canvasTextNodes.push(node);
		}
	})

	const zipEntries: Zippable = {}

	// Handles Canvas Attachment Nodes
	for (let attachmentNode of canvasAttachmentNodes) {
		const file = app.vault.getFileByPath(attachmentNode.file)
		if (!(file instanceof TFile)) {
			recordMissing(canvasPath, attachmentNode.file);
			continue
		}
		const uniqueName = await addAttachment(file)

		attachmentNode.file = createCanvasPaths(canvasName, uniqueName, true)
	}

	// Handles background images of the Group Nodes
	for (let groupNode of canvasGroupNodes) {
		let bgImage = groupNode.background
		if (!bgImage) continue;

		const file = app.vault.getFileByPath(bgImage)
		if (!(file instanceof TFile)) {
			recordMissing(canvasPath, bgImage);
			continue
		}

		const uniqueName = await addAttachment(file)

		groupNode.background = createCanvasPaths(canvasName, uniqueName, true)
	}

	// Handles File Nodes
	let filesToProcess: FileToProcess[] = []

	// Files directly inside of the Canvas
	for (const fileNode of canvasFileNodes) {
		const file = app.vault.getFileByPath(fileNode.file);
		if (!(file instanceof TFile)) {
			recordMissing(canvasPath, fileNode.file);
			continue;
		}

		const uniqueName = queueNote(file, 0);
		fileNode.file = createCanvasPaths(canvasName, uniqueName, false);
	}

	// Handles links and embeds inside Canvas Text Nodes
	for (const textNode of canvasTextNodes) {
		if (!textNode.text) continue;
		textNode.text = await rewriteCanvasText(textNode.text);
	}

	while (filesToProcess.length > 0) {
		const next = filesToProcess.shift();
		if (!next) break;
		const { file: current, newFileName, depth } = next;

		if (visitedNotes.has(current.path)) continue
		visitedNotes.add(current.path)

		let data = await app.vault.read(current)

		const cache = app.metadataCache.getFileCache(current);
		const bodyRefs = [...(cache?.links ?? []), ...(cache?.embeds ?? [])];
		const replacements: { start: number; end: number; text: string }[] = [];

		for (const ref of bodyRefs) {
			const { path: linkpath, subpath } = parseLinktext(ref.link);
			if (!linkpath) continue; // Same-file heading/block link

			const target = app.metadataCache.getFirstLinkpathDest(linkpath, current.path);
			if (!(target instanceof TFile)) {
				recordMissing(current.path, linkpath);
				continue;
			}

			const relativePath = await bundleReferencedFile(target, "note", depth + 1);
			if (!relativePath) continue;

			replacements.push({
				start: ref.position.start.offset,
				end: ref.position.end.offset,
				text: rewriteLink(ref.original, relativePath, subpath),
			});
		}

		// Apply body replacements back-to-front first so frontmatter edits never shift offsets
		replacements.sort((a, b) => b.start - a.start);
		for (const replacement of replacements) {
			data =
				data.slice(0, replacement.start) +
				replacement.text +
				data.slice(replacement.end);
		}

		// Rewrite links stored in YAML frontmatter (Properties)
		const fmLinks = cache?.frontmatterLinks ?? [];
		const fmPos = cache?.frontmatterPosition;
		if (fmLinks.length > 0 && fmPos) {
			let frontmatter = data.slice(0, fmPos.end.offset);
			const body = data.slice(fmPos.end.offset);

			for (const fmLink of fmLinks) {
				const { path: linkpath, subpath } = parseLinktext(fmLink.link);
				if (!linkpath) continue;

				const target = app.metadataCache.getFirstLinkpathDest(linkpath, current.path);
				if (!(target instanceof TFile)) {
					recordMissing(current.path, linkpath);
					continue;
				}

				const relativePath = await bundleReferencedFile(target, "note", depth + 1);
				if (!relativePath) continue;

				const rewritten = rewriteLink(fmLink.original, relativePath, subpath);
				frontmatter = frontmatter.replace(fmLink.original, () => rewritten);
			}

			data = frontmatter + body;
		}

		zipEntries[`${canvasName}/${NOTES_FOLDER}/${newFileName}`] = strToU8(data);
	}

	zipEntries[`${canvasName}/${canvasName}.canvas`] = strToU8(
		JSON.stringify(canvasObjectData, null, "\t")
	);

	if (missing.length > 0) {
		const report = [
			`Missing or unresolved files skipped during export of "${canvasName}.canvas":`,
			"",
			...missing.map((item) => `- ${item.target} (referenced in ${item.source})`),
		].join("\n");
		zipEntries[`${canvasName}/_missing-links.txt`] = strToU8(report);
	}

	const zipData = await zipAsync(zipEntries, compressionLevel);

	return {
		zipData,
		notesCount: visitedNotes.size,
		attachmentsCount,
		missing,
	};

	async function addAttachment(file: TFile): Promise<string> {
		const existing = filePathNameMapping.get(file.path);
		if (existing) return existing;

		const uniqueName = getUniqueName(file.name, ATTACHMENT_FOLDER);
		const buffer = await app.vault.readBinary(file);
		zipEntries[`${canvasName}/${ATTACHMENT_FOLDER}/${uniqueName}`] = new Uint8Array(buffer);
		filePathNameMapping.set(file.path, uniqueName);
		attachmentsCount += 1;

		return uniqueName;
	}

	function getUniqueName(fileName: string, folder: string): string {
		const dotIndex = fileName.lastIndexOf(".");
		const hasExt = dotIndex > 0;
		const stem = hasExt ? fileName.slice(0, dotIndex) : fileName;
		const ext = hasExt ? fileName.slice(dotIndex) : "";

		let candidate = fileName;
		let counter = 2;

		while (usedNames.has(`${folder}/${candidate.toLowerCase()}`)) {
			candidate = `${stem}-${counter}${ext}`;
			counter += 1;
		}

		usedNames.add(`${folder}/${candidate.toLowerCase()}`);
		return candidate;
	}

	function queueNote(file: TFile, depth: number): string {
		const existing = filePathNameMapping.get(file.path);
		if (existing) return existing;

		const uniqueName = getUniqueName(file.name, NOTES_FOLDER);
		filePathNameMapping.set(file.path, uniqueName);
		filesToProcess.push({ file, newFileName: uniqueName, depth });
		return uniqueName;
	}

	async function bundleReferencedFile(
		file: TFile,
		context: "note" | "canvas-text",
		nextDepth: number
	): Promise<string | null> {
		if (isMarkdownFile(file.name)) {
			const existing = filePathNameMapping.get(file.path);
			if (existing) {
				return context === "note" ? existing : `${NOTES_FOLDER}/${existing}`;
			}

			if (maxLinkDepth !== -1 && nextDepth > maxLinkDepth) {
				return null;
			}

			const uniqueName = queueNote(file, nextDepth);
			return context === "note" ? uniqueName : `${NOTES_FOLDER}/${uniqueName}`;
		}

		const uniqueName = await addAttachment(file);
		return context === "note"
			? `../${ATTACHMENT_FOLDER}/${uniqueName}`
			: `${ATTACHMENT_FOLDER}/${uniqueName}`;
	}

	async function rewriteCanvasText(text: string): Promise<string> {
		// Match fenced code blocks, inline code, wikilinks, or markdown links in one pass
		const tokenRegex =
			/```[\s\S]*?```|`[^`\n]+`|(!?\[\[[^\]\n]+\]\])|(!?\[[^\]\n]*\]\([^)\n]+\))/g;
		const replacements: { start: number; end: number; text: string }[] = [];

		for (const match of text.matchAll(tokenRegex)) {
			const original = match[0];
			const isWiki = Boolean(match[1]);
			const isMd = Boolean(match[2]);
			if (!isWiki && !isMd) continue; // Skip code blocks / inline code

			const rawTarget = extractLinkTarget(original, isWiki);
			if (!rawTarget || /^[a-z][a-z0-9+.-]*:/i.test(rawTarget)) continue; // Skip external URLs

			const { path: linkpath, subpath } = parseLinktext(rawTarget);
			if (!linkpath) continue;

			const target = app.metadataCache.getFirstLinkpathDest(linkpath, canvasPath);
			if (!(target instanceof TFile)) {
				recordMissing(canvasPath, linkpath);
				continue;
			}

			const relativePath = await bundleReferencedFile(target, "canvas-text", 0);
			if (!relativePath) continue;

			const start = match.index ?? 0;
			replacements.push({
				start,
				end: start + original.length,
				text: rewriteLink(original, relativePath, subpath),
			});
		}

		let result = text;
		replacements.sort((a, b) => b.start - a.start);
		for (const replacement of replacements) {
			result =
				result.slice(0, replacement.start) +
				replacement.text +
				result.slice(replacement.end);
		}
		return result;
	}

	function recordMissing(source: string, target: string): void {
		const key = `${source}\0${target}`;
		if (seenMissing.has(key)) return;
		seenMissing.add(key);
		missing.push({ source, target });
	}
}

function isMarkdownFile(filename: string): boolean {
	return filename.toLowerCase().endsWith(".md");
}

function createCanvasPaths(canvasName: string, fileName: string, isAttachment: boolean): string {
	const folder = isAttachment ? ATTACHMENT_FOLDER : NOTES_FOLDER
	return `${canvasName}/${folder}/${fileName}`
}

function extractLinkTarget(original: string, isWiki: boolean): string {
	if (isWiki) {
		const openLen = original.startsWith("![[") ? 3 : 2;
		const inner = original.slice(openLen, -2);
		const pipeIndex = inner.indexOf("|");
		return (pipeIndex !== -1 ? inner.slice(0, pipeIndex) : inner).trim();
	}

	const mdMatch = original.match(/^!?\[[^\]]*\]\((.+?)\)$/);
	const matchedTarget = mdMatch?.[1];
	if (!matchedTarget) return "";

	let target = matchedTarget.trim();
	if (target.startsWith("<") && target.endsWith(">")) {
		target = target.slice(1, -1);
	}
	return safeDecodeURI(target);
}

function rewriteLink(original: string, newPath: string, subpath = ""): string {
	const isWikiEmbed = original.startsWith("![[");
	const isWiki = original.startsWith("[[") || isWikiEmbed;

	if (isWiki) {
		const open = isWikiEmbed ? "![[" : "[[";
		const inner = original.slice(open.length, -2);
		const pipeIndex = inner.indexOf("|");
		const alias = pipeIndex !== -1 ? inner.slice(pipeIndex) : "";
		return `${open}${newPath}${subpath}${alias}]]`;
	}

	const mdMatch = original.match(/^(!?\[[^\]]*\]\()(.+?)(\))$/);
	if (mdMatch?.[1] !== undefined && mdMatch[3] !== undefined) {
		const encodedTarget =
			encodeURI(newPath) + (subpath ? encodeURI(safeDecodeURI(subpath)) : "");
		return `${mdMatch[1]}${encodedTarget}${mdMatch[3]}`;
	}

	return original;
}

function safeDecodeURI(value: string): string {
	try {
		return decodeURI(value);
	} catch {
		return value;
	}
}

function zipAsync(
	entries: Zippable,
	level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = 6
): Promise<Uint8Array> {
	return new Promise((resolve, reject) => {
		zip(entries, { level }, (err, data) => {
			if (err) {
				reject(err);
			} else {
				resolve(data);
			}
		});
	});
}


