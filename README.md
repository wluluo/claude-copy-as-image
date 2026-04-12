# claude-copy-as-image

> Turn Claude's responses into beautiful, shareable images — right from your terminal.

Ever wanted to share Claude's brilliant answer on Slack, Twitter, or in a presentation? Just type `/copy-as-image` and paste. That's it.

![Screenshot](screenshot.png)

## Quick Start

```bash
npx skills add chyroc/claude-copy-as-image -y -g
```

Then in any Claude Code session:

```
/copy-as-image
```

The image is copied to your clipboard. **Cmd+V** to paste anywhere.

## What It Does

`/copy-as-image` takes Claude's last meaningful response and turns it into a Carbon/Ray.so-style screenshot with:

- **One Dark** syntax highlighting for code blocks
- **macOS window chrome** — the familiar red/yellow/green traffic lights
- **Gradient background** with a soft floating drop shadow
- **Markdown rendering** — headings, bold, inline code, lists, links all styled
- **CJK support** — Chinese, Japanese, Korean text renders correctly
- **Auto word-wrap** — long lines wrap cleanly within the card
- **Retina ready** — 2x resolution for crisp images on HiDPI displays

## Use Cases

- Share Claude's code explanations on **Slack** or **Discord**
- Drop Claude's analysis into **Notion**, **Google Docs**, or **Confluence**
- Add polished code screenshots to **presentations** or **blog posts**
- Post Claude's answers on **Twitter/X** or **LinkedIn**
- Save beautifully formatted responses for **documentation**

## Requirements

| | Requirement |
|---|---|
| Runtime | **Node.js** >= 18 |
| macOS | Works out of the box |
| Linux | `xclip` or `xsel` (`sudo apt install xclip`) |

## How It Works

```
/copy-as-image
     │
     ▼
Claude recalls last response
     │
     ▼
Markdown → parse headings, code, lists, bold, links
     │
     ▼
Render styled SVG (gradient bg + shadow + window chrome + One Dark theme)
     │
     ▼
SVG → PNG via @resvg/resvg-js (pure WASM, zero native deps)
     │
     ▼
PNG → system clipboard + saved to temp file
```

## Standalone Usage

You can also use the script directly outside of Claude Code:

```bash
cd skills/copy-as-image && npm install
echo "# Hello **World**" | node scripts/copy-as-image.mjs

# Or from a file
node scripts/copy-as-image.mjs my-notes.md
```

## License

MIT
