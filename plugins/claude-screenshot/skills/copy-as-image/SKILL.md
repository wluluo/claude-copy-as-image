---
description: Copy Claude's last response as a beautiful terminal-style image to your clipboard. Use when you want to share Claude's output in Slack, docs, or presentations.
disable-model-invocation: true
allowed-tools: Bash(bun *), Bash(cat *)
---

# Copy as Image

Capture the last Claude response as a styled terminal screenshot image and copy it to the clipboard.

## Steps

1. First, get the current conversation's transcript path from the environment variable `$CLAUDE_TRANSCRIPT_PATH`. If it's not available, tell the user that the transcript is not accessible and this command cannot run.

2. Extract the last assistant message from the transcript. The transcript is a JSONL file where each line is a JSON object. Find the last line where `"type"` is `"assistant"` and extract its rendered text content.

3. Pipe that ANSI text content through the copy-as-image script:

```bash
echo "$LAST_RESPONSE_TEXT" | bun "${CLAUDE_PLUGIN_ROOT}/scripts/copy-as-image.ts"
```

4. If the script succeeds, tell the user: "Image copied to clipboard! You can paste it anywhere with Cmd+V (macOS) or Ctrl+V (Linux)."

5. If the script fails, show the error message and suggest checking that dependencies are installed by running `cd "${CLAUDE_PLUGIN_ROOT}" && bun install`.

## Important Notes

- This works on **macOS** (uses `osascript`) and **Linux** (requires `xclip` or `xsel`)
- The image uses a dark terminal theme with syntax highlighting preserved
- Output is rendered at 2x resolution for Retina/HiDPI displays
- Font: Fira Code → Menlo → Monaco → Courier New (uses first available)
