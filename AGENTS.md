# AGENTS.md — Claude Code Plugin Development Guide

Lessons learned from building the `copy-as-image` Claude Code plugin.
This document captures reusable patterns for creating Claude Code plugins.

## Plugin Directory Structure

A Claude Code plugin follows a conventional layout with auto-discovery:

```
my-plugin/
├── .claude-plugin/
│   └── plugin.json           # Manifest (only file that goes here)
├── skills/                   # Slash commands
│   └── my-skill/
│       └── SKILL.md
├── hooks/
│   └── hooks.json            # Lifecycle event handlers
├── scripts/                  # Helper scripts referenced by skills/hooks
│   └── main.ts
├── package.json              # Dependencies (if any)
└── README.md
```

**Critical rule**: Only `plugin.json` goes inside `.claude-plugin/`. All component
directories (`skills/`, `hooks/`, `agents/`, `commands/`) must be at the plugin root.

## Plugin Manifest (`.claude-plugin/plugin.json`)

Minimal viable manifest — `name` is the only required field:

```json
{
  "name": "my-plugin",
  "version": "1.0.0",
  "description": "What this plugin does",
  "author": { "name": "Your Name" },
  "keywords": ["relevant", "tags"]
}
```

The `name` field is used for namespacing: skills appear as `/my-plugin:skill-name`
in the UI (though the primary skill can be invoked without the prefix).

## Skills (Slash Commands)

A skill is a `SKILL.md` file inside `skills/<name>/`. It defines what happens when
a user types `/<name>` in Claude Code.

### SKILL.md Format

```markdown
---
description: One-line description of when to use this skill
disable-model-invocation: true
allowed-tools: Bash(bun *), Bash(cat *)
---

# Skill Title

Instructions for Claude on what to do when this skill is invoked.
Can reference plugin scripts via ${CLAUDE_PLUGIN_ROOT}.
```

### Key Frontmatter Fields

| Field | Purpose |
|-------|---------|
| `description` | When Claude should auto-invoke this skill (also shown in UI) |
| `disable-model-invocation` | `true` = only user can trigger, Claude won't auto-invoke |
| `allowed-tools` | Pre-approve tool patterns so Claude doesn't ask permission |

### Referencing Plugin Files from Skills

Always use `${CLAUDE_PLUGIN_ROOT}` — never hardcode paths:

```bash
bun "${CLAUDE_PLUGIN_ROOT}/scripts/main.ts"
```

This variable is substituted both in skill content (as text) and in hook/MCP configs.

## Hooks

Hooks run scripts at specific lifecycle points. Configure in `hooks/hooks.json`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "your shell command here"
          }
        ]
      }
    ]
  }
}
```

### Auto-Install Dependencies Pattern

Use `SessionStart` + `${CLAUDE_PLUGIN_DATA}` to install deps on first run and
re-install when `package.json` changes. `CLAUDE_PLUGIN_DATA` persists across
sessions and plugin updates.

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "diff -q \"${CLAUDE_PLUGIN_ROOT}/package.json\" \"${CLAUDE_PLUGIN_DATA}/package.json\" >/dev/null 2>&1 || (cd \"${CLAUDE_PLUGIN_DATA}\" && cp \"${CLAUDE_PLUGIN_ROOT}/package.json\" . && bun install --production) || rm -f \"${CLAUDE_PLUGIN_DATA}/package.json\""
          }
        ]
      }
    ]
  }
}
```

Logic: `diff` returns nonzero when cached `package.json` is missing or differs →
copy + install → if install fails, `rm` cached file so next session retries.

### Available Hook Events

| Event | When | Can block? |
|-------|------|-----------|
| `SessionStart` | Session begins | No |
| `UserPromptSubmit` | User submits prompt | Yes |
| `PreToolUse` | Before tool executes | Yes (allow/deny) |
| `PostToolUse` | After tool completes | No |
| `Stop` | Claude finishes responding | Yes (exit 2 continues) |
| `Notification` | Notification sent | No |

## Environment Variables

| Variable | Available in | Description |
|----------|-------------|-------------|
| `${CLAUDE_PLUGIN_ROOT}` | Skills, hooks, MCP configs | Plugin install directory (read-only) |
| `${CLAUDE_PLUGIN_DATA}` | Skills, hooks, MCP configs | Persistent data dir (survives updates) |
| `$CLAUDE_PROJECT_DIR` | Hook scripts (env var) | User's project directory |
| `$CLAUDE_TRANSCRIPT_PATH` | Hook scripts (env var) | Path to conversation transcript (JSONL) |

## Dependency Strategy

### Zero Dependencies When Possible

Pure TypeScript functions need no npm packages. For this plugin:

- `parseAnsi()` — zero deps, hand-written ANSI escape parser
- `ansiToSvg()` — zero deps, string concatenation to build SVG
- `escapeXml()` — zero deps, simple regex replacements
- Only `@resvg/resvg-js` is needed (SVG→PNG), and it's pure WASM — no native compilation

### Choosing Libraries

Prefer WASM-based packages over native addons for portability:

| Need | Good choice | Avoid |
|------|------------|-------|
| SVG → PNG | `@resvg/resvg-js` (WASM) | `canvas`, `sharp` (native) |
| HTTP server | `Bun.serve()` (built-in) | `express` |
| SQLite | `bun:sqlite` (built-in) | `better-sqlite3` |
| File I/O | `Bun.file` (built-in) | `fs-extra` |

## Cross-Platform Clipboard

### macOS (osascript)

```typescript
const script = `set the clipboard to (read (POSIX file "${pngPath}") as «class PNGf»)`;
execSync(`osascript -e '${script}'`, { timeout: 10000 });
```

The `«class PNGf»` type annotation tells macOS to treat the data as PNG image data
on the clipboard. This is the only reliable way to put image data on macOS clipboard
from CLI.

### Linux (xclip)

```typescript
execSync(`xclip -selection clipboard -t image/png -i "${pngPath}"`, { timeout: 10000 });
```

Requires `xclip` or `xsel` to be installed (`sudo apt install xclip`).

## SVG Rendering Tips

### Retina/HiDPI Support

Set actual SVG dimensions to 2x, use `viewBox` at 1x:

```typescript
const width = calculatedWidth * 2;
const height = calculatedHeight * 2;
`<svg width="${width}" height="${height}" viewBox="0 0 ${width / 2} ${height / 2}">`
```

This renders crisp images on Retina displays while displaying at the correct logical size.

### Monospace Font Fallback Chain

```css
font-family: 'Fira Code', Menlo, Monaco, 'Courier New', monospace;
```

When rendering SVG to PNG with `@resvg/resvg-js`, enable `loadSystemFonts: true`
so it can find locally installed fonts.

## Testing a Plugin Locally

```bash
# Method 1: clone and use --plugin-dir (recommended for development)
git clone https://github.com/chyroc/claude-copy-as-image.git
claude --plugin-dir ./claude-copy-as-image

# Method 2: Test scripts directly
echo "test input" | bun ./claude-copy-as-image/scripts/main.ts

# Method 3: Validate plugin structure
claude --debug  # shows plugin loading details
```

After loading with `--plugin-dir`, use `/reload-plugins` to pick up changes
without restarting the session.

## Distribution

### Via GitHub Marketplace

1. Add `.claude-plugin/marketplace.json` to your repo:

```json
{
  "name": "chyroc-claude-copy-as-image",
  "owner": { "name": "chyroc" },
  "plugins": [
    {
      "name": "copy-as-image",
      "source": ".",
      "description": "Copy Claude's terminal output as a beautiful styled image to clipboard"
    }
  ]
}
```

2. Users install with:

```bash
/plugin marketplace add chyroc/claude-copy-as-image
/plugin install claude-screenshot@chyroc-claude-copy-as-image
```

### Installation Scopes

| Scope | Settings file | Use case |
|-------|--------------|----------|
| `user` | `~/.claude/settings.json` | Personal, all projects (default) |
| `project` | `.claude/settings.json` | Team, shared via git |
| `local` | `.claude/settings.local.json` | Personal, this project only |

## Common Pitfalls

1. **Putting components inside `.claude-plugin/`** — Only `plugin.json` (and
   `marketplace.json`) belong there. Skills, hooks, agents go at root level.

2. **Hardcoding paths** — Always use `${CLAUDE_PLUGIN_ROOT}`. Plugin files are
   copied to a cache on install; absolute paths break.

3. **Forgetting `chmod +x`** — Hook scripts must be executable.

4. **Large dependencies** — Use the `SessionStart` hook + `${CLAUDE_PLUGIN_DATA}`
   pattern to install deps lazily, not at plugin install time.

5. **Not bumping version** — Claude Code uses the version in `plugin.json` to
   detect updates. If you change code without bumping version, users won't
   get the update due to caching.
