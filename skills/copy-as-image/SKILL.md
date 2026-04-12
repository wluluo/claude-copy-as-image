---
name: copy-as-image
version: 1.0.0
description: Copy Claude's last response as a beautiful terminal-style image to your clipboard. Use when you want to share Claude's output in Slack, docs, or presentations.
metadata:
  requires:
    bins: ["node"]
---

# Copy as Image

Capture the last meaningful Claude response as a styled terminal screenshot image and copy it to the clipboard.

## Selecting the right response

Look back through the conversation and find your **last substantial assistant response**. Skip over any of the following:

- One-line or very short replies (e.g. "Done.", "OK", "Sure")
- Slash command outputs (messages that start with `/`)
- Tool invocation confirmations
- This current skill invocation itself

Pick the most recent assistant message that has **meaningful multi-line content** (explanations, code, analysis, etc.).

## Steps

1. Write that response text to a randomly named temporary file:

```bash
TMPFILE=$(mktemp /tmp/claude-response-XXXXXX.md)
cat > "$TMPFILE" << 'CLAUDE_EOF'
<paste the full text of the chosen response here>
CLAUDE_EOF
echo "$TMPFILE"
```

2. Run the copy-as-image script. First ensure dependencies are installed, then run:

```bash
cd "${CLAUDE_SKILL_DIR}/scripts" && (test -d ../node_modules || npm install --prefix .. --production) && node copy-as-image.mjs "$TMPFILE"
```

3. Clean up the temp markdown file (the PNG image is kept separately):

```bash
rm -f "$TMPFILE"
```

4. The script outputs two things:
   - Copies the image to the system clipboard
   - Saves the PNG to a file and prints the path

5. Tell the user:
   - "Image copied to clipboard! Paste anywhere with Cmd+V (macOS) or Ctrl+V (Linux)."
   - Show the saved PNG file path so they can find it later.

## Important Notes

- Only requires **Node.js** (no bun/deno needed)
- Works on **macOS** (uses `osascript`) and **Linux** (requires `xclip` or `xsel`)
- The image uses a dark terminal theme with One Dark syntax highlighting
- Output is rendered at 2x resolution for Retina/HiDPI displays
