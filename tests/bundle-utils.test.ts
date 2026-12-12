import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	ATTACHMENT_FOLDER,
	NOTES_FOLDER,
	createCanvasPaths,
	extractLinkTarget,
	getUniqueName,
	isMarkdownFile,
	rewriteLink,
} from '../src/core/bundle-utils.ts';

describe("isMarkdownFile", () => {
	it("detects .md extensions case-insensitively", () => {
		assert.equal(isMarkdownFile("note.md"), true);
		assert.equal(isMarkdownFile("README.MD"), true);
		assert.equal(isMarkdownFile("v1.2.notes.md"), true);
	});

	it("rejects non-markdown and extensionless files named md", () => {
		assert.equal(isMarkdownFile("diagram.png"), false);
		assert.equal(isMarkdownFile("spec.pdf"), false);
		assert.equal(isMarkdownFile("md"), false);
	});
});

describe("createCanvasPaths", () => {
	it("builds canvas-prefixed paths for notes and attachments", () => {
		assert.equal(createCanvasPaths("My Board", "note.md", false), "My Board/notes/note.md");
		assert.equal(
			createCanvasPaths("My Board", "img.png", true),
			"My Board/attachments/img.png"
		);
	});
});

describe("getUniqueName", () => {
	it("appends numeric suffixes before the last dot for multi-dot names", () => {
		const used = new Set<string>();
		assert.equal(getUniqueName("v1.2.notes.md", NOTES_FOLDER, used), "v1.2.notes.md");
		assert.equal(getUniqueName("v1.2.notes.md", NOTES_FOLDER, used), "v1.2.notes-2.md");
		assert.equal(getUniqueName("v1.2.notes.md", NOTES_FOLDER, used), "v1.2.notes-3.md");
	});

	it("avoids overwriting pre-existing suffixed files", () => {
		const used = new Set<string>();
		assert.equal(getUniqueName("note-2.md", NOTES_FOLDER, used), "note-2.md");
		assert.equal(getUniqueName("note.md", NOTES_FOLDER, used), "note.md");
		assert.equal(getUniqueName("note.md", NOTES_FOLDER, used), "note-3.md");
	});

	it("treats collisions case-insensitively and scopes by folder", () => {
		const used = new Set<string>();
		assert.equal(getUniqueName("Note.md", NOTES_FOLDER, used), "Note.md");
		assert.equal(getUniqueName("note.md", NOTES_FOLDER, used), "note-2.md");
		assert.equal(getUniqueName("Note.md", ATTACHMENT_FOLDER, used), "Note.md");
	});

	it("handles dotfiles and extensionless files", () => {
		const used = new Set<string>();
		assert.equal(getUniqueName(".env", ATTACHMENT_FOLDER, used), ".env");
		assert.equal(getUniqueName(".env", ATTACHMENT_FOLDER, used), ".env-2");
		assert.equal(getUniqueName("Makefile", ATTACHMENT_FOLDER, used), "Makefile");
		assert.equal(getUniqueName("Makefile", ATTACHMENT_FOLDER, used), "Makefile-2");
	});
});

describe("extractLinkTarget", () => {
	it("extracts targets from wikilinks and wiki-embeds", () => {
		assert.equal(extractLinkTarget("[[Note]]", true), "Note");
		assert.equal(extractLinkTarget("[[Note#Heading|Custom Alias]]", true), "Note#Heading");
		assert.equal(extractLinkTarget("![[diagram.png|400]]", true), "diagram.png");
	});

	it("extracts and decodes targets from markdown links", () => {
		assert.equal(
			extractLinkTarget("[Read](My%20Note.md#Intro%201)", false),
			"My Note.md#Intro 1"
		);
		assert.equal(
			extractLinkTarget("!" + "[Alt](<My Image.png>)", false),
			"My Image.png"
		);
	});
});

describe("rewriteLink", () => {
	it("preserves aliases, embed markers, and subpaths in wikilinks", () => {
		assert.equal(rewriteLink("[[folder/old]]", "old.md"), "[[old.md]]");
		assert.equal(
			rewriteLink("[[folder/old#Section|Alias]]", "old-2.md", "#Section"),
			"[[old-2.md#Section|Alias]]"
		);
		assert.equal(
			rewriteLink("![[img.png|400]]", "../attachments/img.png"),
			"![[../attachments/img.png|400]]"
		);
	});

	it("URL-encodes markdown targets without double-encoding subpaths", () => {
		assert.equal(
			rewriteLink("[Doc](old.md#Sec%201)", "My Note.md", "#Sec%201"),
			"[Doc](My%20Note.md#Sec%201)"
		);
		assert.equal(
			rewriteLink("!" + "[Diagram](old.png)", "../attachments/my diagram.png"),
			"!" + "[Diagram](../attachments/my%20diagram.png)"
		);
	});
});
