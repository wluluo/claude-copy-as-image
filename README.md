# claude-copy-as-image

A Claude Code skill that copies Claude's response as a beautiful styled image to your clipboard.

![Screenshot](screenshot.png)

## Features

- Converts Claude's markdown response to a styled PNG image
- Dark terminal theme with **One Dark** syntax highlighting
- macOS window chrome (red/yellow/green traffic lights)
- Gradient background with soft drop shadow
- CJK (Chinese/Japanese/Korean) text support
- Auto word-wrap for long lines
- Retina/HiDPI ready (2x resolution)
- Only requires **Node.js** (no bun/deno/etc.)
- One command: `/copy-as-image`

## Install

```bash
npx skills add chyroc/claude-copy-as-image -y -g
```

Then use `/copy-as-image` in any Claude Code session.

## Requirements

- **Node.js** >= 18
- **macOS**: Works out of the box (uses `osascript`)
- **Linux**: Requires `xclip` or `xsel` (`sudo apt install xclip`)

## How it works

```
Claude's markdown → parse → styled SVG → PNG (@resvg/resvg-js) → clipboard
```

1. Claude writes its last meaningful response to a temp file
2. The script parses markdown into styled text spans (headings, bold, code, lists, links)
3. Renders to SVG with gradient background, floating card, window chrome, and drop shadow
4. Converts SVG to PNG using `@resvg/resvg-js` (pure JS/WASM, no native deps)
5. Copies PNG to system clipboard and saves to a temp file

## Standalone usage

```bash
cd skills/copy-as-image && npm install
echo "# Hello **World**" | node scripts/copy-as-image.mjs
```

## License

MIT
