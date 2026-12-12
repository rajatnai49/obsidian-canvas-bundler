# Canvas Bundle

Canvas Bundle exports an Obsidian canvas and its connected files into a portable zip archive. Useful for cases when you want to share or back up a canvas without manually collecting every linked note, attachment, and canvas asset.

## Features

- Exports a `.canvas` file from the Command Palette or the `.canvas` file right-click / tab menu.
- Includes markdown notes used in canvas file nodes and links/embeds inside canvas text cards.
- Follows note links, embeds, and YAML frontmatter (Properties) links up to a configurable link depth, preserving `#heading` and `#^block` subpaths.
- Includes non-markdown attachments used by canvas nodes, note links/embeds, and group background images.
- Rewrites canvas paths and note links so the exported bundle stays connected.
- Handles duplicate and multi-dot filenames by generating unique names inside the bundle.
- Displays an export summary and writes a `_missing-links.txt` report if any referenced files could not be resolved.

## Usage

1. Run `Canvas Bundle: Export canvas as zip` from the Command Palette, or right-click a `.canvas` file and choose **Export canvas as zip**.
2. Choose where to save `<canvasName>.zip` in the Save As dialog.
3. Extract `<canvasName>.zip` to get a single `<canvasName>/` folder (`<canvasName>.canvas`, `notes/`, `attachments/`) and drop it into the **root** of an Obsidian vault.

You can configure **Max link depth** and **Compression level** under **Settings -> Canvas Bundle**.

## Limitations

- The extracted `<canvasName>/` folder must be placed in the root of an Obsidian vault (placing it inside a nested subfolder or opening it as a standalone vault will break `.canvas` node paths due to how Obsidian resolves vault-relative canvas paths).
- Missing or unresolved files are skipped and listed in `_missing-links.txt` inside the bundle.
- This plugin is desktop-only.

## Planned for future releases

- Include backlinks from exported text notes.
- Recursively process canvas files embedded inside exported notes.
- Import a bundled zip into any vault subfolder with automatic canvas path rewriting.

## Development

Install dependencies:

```bash
npm install
```

Start the development build:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
```

Run unit tests:

```bash
npm test
```

Run lint checks:

```bash
npm run lint
```

## Manual installation

Copy `main.js` and `manifest.json` into:

```text
<Vault>/.obsidian/plugins/canvas-bundle/
```

Then reload Obsidian and enable **Canvas Bundle** in **Settings -> Community plugins**.

