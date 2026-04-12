---
name: copy-as-image
version: 1.0.0
description: Copy Claude's last response as a beautiful terminal-style image to your clipboard. Use when you want to share Claude's output in Slack, docs, or presentations.
metadata:
  requires:
    bins: ["node"]
---

# Copy as Image

Capture the last Claude response as a styled terminal screenshot image and copy it to the clipboard.

## Steps

1. Recall your most recent assistant response (the message you showed the user right before this skill was invoked).

2. Write that response text to a temporary file:

```bash
cat > /tmp/claude-response.md << 'CLAUDE_EOF'
<paste the full text of your last response here>
CLAUDE_EOF
```

3. Run the copy-as-image script with Node.js. First ensure dependencies are installed, then run:

```bash
cd "${CLAUDE_SKILL_DIR}/scripts" && (test -d ../node_modules || npm install --prefix .. --production) && node copy-as-image.mjs /tmp/claude-response.md
```

4. Clean up the temp file:

```bash
rm -f /tmp/claude-response.md
```

5. If the script succeeds, tell the user: "Image copied to clipboard! You can paste it anywhere with Cmd+V (macOS) or Ctrl+V (Linux)."

6. If the script fails, show the error and suggest: `cd "${CLAUDE_SKILL_DIR}/.." && npm install`

## Important Notes

- Only requires **Node.js** (no bun/deno needed)
- Works on **macOS** (uses `osascript`) and **Linux** (requires `xclip` or `xsel`)
- The image uses a dark terminal theme with syntax highlighting for markdown
- Output is rendered at 2x resolution for Retina/HiDPI displays
- Font: Fira Code → Menlo → Monaco → Courier New (uses first available)
