# claude-copy-as-image

A Claude Code plugin that lets you copy Claude's terminal output as a beautiful styled image to your clipboard.

## Features

- Converts ANSI-colored terminal output to a styled PNG image
- Dark terminal theme with syntax highlighting preserved
- Retina/HiDPI ready (2x resolution)
- One command: `/copy-as-image`

## Install

### From GitHub

```bash
/plugin marketplace add chyroc/claude-copy-as-image
/plugin install claude-screenshot@chyroc-claude-copy-as-image
```

### Local development

```bash
git clone https://github.com/chyroc/claude-copy-as-image.git
claude --plugin-dir ./claude-copy-as-image
```

Then use `/copy-as-image` in your Claude Code session.

## Requirements

- **Runtime**: [Bun](https://bun.sh) (for running the TypeScript script)
- **macOS**: Works out of the box (uses `osascript`)
- **Linux**: Requires `xclip` or `xsel` (`sudo apt install xclip`)

## How it works

```
ANSI text → parseAnsi() → ansiToSvg() → @resvg/resvg-js → PNG → clipboard
```

1. Reads ANSI-escaped text from Claude's conversation transcript
2. Parses ANSI escape sequences into structured color/style spans
3. Renders to SVG with dark background, rounded corners, monospace font
4. Converts SVG to PNG using `@resvg/resvg-js` (pure JS/WASM, no native deps)
5. Copies PNG to system clipboard

## Standalone usage

You can also use the script directly:

```bash
echo -e "\033[1;34mHello\033[0m \033[32mWorld\033[0m" | bun scripts/copy-as-image.ts
```

## License

MIT
