export const ATTACHMENT_FOLDER = "attachments";
export const NOTES_FOLDER = "notes";

export function isMarkdownFile(filename: string): boolean {
	return filename.toLowerCase().endsWith(".md");
}

export function createCanvasPaths(
	canvasName: string,
	fileName: string,
	isAttachment: boolean
): string {
	const folder = isAttachment ? ATTACHMENT_FOLDER : NOTES_FOLDER;
	return `${canvasName}/${folder}/${fileName}`;
}

export function getUniqueName(
	fileName: string,
	folder: string,
	usedNames: Set<string>
): string {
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

export function extractLinkTarget(original: string, isWiki: boolean): string {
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

export function rewriteLink(original: string, newPath: string, subpath = ""): string {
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

export function safeDecodeURI(value: string): string {
	try {
		return decodeURI(value);
	} catch {
		return value;
	}
}
