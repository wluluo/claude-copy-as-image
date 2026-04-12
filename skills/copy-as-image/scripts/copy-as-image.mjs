#!/usr/bin/env node
/**
 * copy-as-image: Convert plain text to a beautiful terminal-style PNG image and copy to clipboard.
 *
 * Usage:
 *   node copy-as-image.mjs /path/to/text-file.txt
 *   echo "Hello World" | node copy-as-image.mjs
 *
 * Pipeline: text (file or stdin) → markdown render → SVG → PNG (@resvg/resvg-js) → clipboard
 */

import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync, unlinkSync, existsSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { execSync } from "child_process";

// ═══════════════════════════════════════════════════════════════════════
// Theme Colors (dark terminal style)
// ═══════════════════════════════════════════════════════════════════════

const THEME = {
  bg: { r: 30, g: 30, b: 30 },
  fg: { r: 229, g: 229, b: 229 },
  heading: { r: 86, g: 156, b: 255 },     // blue
  bold: { r: 255, g: 255, b: 255 },       // white
  code: { r: 206, g: 145, b: 120 },       // orange/brown
  codeBlock: { r: 40, g: 40, b: 40 },     // slightly lighter bg
  codeFg: { r: 212, g: 212, b: 212 },     // light gray
  bullet: { r: 86, g: 156, b: 255 },      // blue
  link: { r: 75, g: 178, b: 218 },        // cyan
  dim: { r: 128, g: 128, b: 128 },        // gray
  keyword: { r: 86, g: 156, b: 255 },     // blue (language keywords)
  string: { r: 152, g: 195, b: 121 },     // green
  comment: { r: 106, g: 115, b: 125 },    // dim gray
};

// ═══════════════════════════════════════════════════════════════════════
// Simple Markdown → Styled Lines Parser
// ═══════════════════════════════════════════════════════════════════════

function escapeXml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function rgbStr(c) {
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

/**
 * Parse markdown text into an array of lines, each line is an array of
 * { text, color, bold } spans. Handles headings, bold, inline code,
 * code blocks, bullet lists, and plain text.
 */
function parseMarkdown(text) {
  const rawLines = text.split("\n");
  const result = [];
  let inCodeBlock = false;

  for (const line of rawLines) {
    // Code block toggle
    if (line.trimStart().startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      result.push([{ text: line, color: THEME.dim, bold: false }]);
      continue;
    }

    // Inside code block — use code colors
    if (inCodeBlock) {
      result.push([{ text: line, color: THEME.codeFg, bold: false }]);
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,6})\s+(.*)/);
    if (headingMatch) {
      result.push([{ text: line, color: THEME.heading, bold: true }]);
      continue;
    }

    // Bullet list
    const bulletMatch = line.match(/^(\s*)([-*•])\s+(.*)/);
    if (bulletMatch) {
      const [, indent, bullet, rest] = bulletMatch;
      const spans = [
        { text: indent + bullet + " ", color: THEME.bullet, bold: false },
        ...parseInlineFormatting(rest),
      ];
      result.push(spans);
      continue;
    }

    // Numbered list
    const numMatch = line.match(/^(\s*)(\d+\.)\s+(.*)/);
    if (numMatch) {
      const [, indent, num, rest] = numMatch;
      const spans = [
        { text: indent + num + " ", color: THEME.bullet, bold: false },
        ...parseInlineFormatting(rest),
      ];
      result.push(spans);
      continue;
    }

    // Regular line with inline formatting
    if (line.trim() === "") {
      result.push([{ text: "", color: THEME.fg, bold: false }]);
    } else {
      result.push(parseInlineFormatting(line));
    }
  }

  return result;
}

/**
 * Parse inline markdown: **bold**, `inline code`, [links](url)
 */
function parseInlineFormatting(text) {
  const spans = [];
  let i = 0;

  while (i < text.length) {
    // Bold: **text** or __text__
    if ((text[i] === "*" && text[i + 1] === "*") || (text[i] === "_" && text[i + 1] === "_")) {
      const marker = text.slice(i, i + 2);
      const end = text.indexOf(marker, i + 2);
      if (end !== -1) {
        spans.push({ text: text.slice(i + 2, end), color: THEME.bold, bold: true });
        i = end + 2;
        continue;
      }
    }

    // Inline code: `text`
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end !== -1) {
        spans.push({ text: text.slice(i, end + 1), color: THEME.code, bold: false });
        i = end + 1;
        continue;
      }
    }

    // Link: [text](url) — just show the text part in link color
    if (text[i] === "[") {
      const closeBracket = text.indexOf("]", i);
      if (closeBracket !== -1 && text[closeBracket + 1] === "(") {
        const closeParen = text.indexOf(")", closeBracket + 2);
        if (closeParen !== -1) {
          spans.push({ text: text.slice(i + 1, closeBracket), color: THEME.link, bold: false });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Plain text — consume until next special char
    const start = i;
    while (i < text.length && text[i] !== "*" && text[i] !== "_" && text[i] !== "`" && text[i] !== "[") {
      i++;
    }
    if (i > start) {
      spans.push({ text: text.slice(start, i), color: THEME.fg, bold: false });
    }
  }

  if (spans.length === 0) {
    spans.push({ text: text, color: THEME.fg, bold: false });
  }
  return spans;
}

// ═══════════════════════════════════════════════════════════════════════
// SVG Renderer
// ═══════════════════════════════════════════════════════════════════════

function textToSvg(text) {
  const fontSize = 14;
  const lineHeight = 22;
  const paddingX = 48;
  const paddingY = 48;
  const borderRadius = 16;

  const lines = parseMarkdown(text);

  // Trim trailing empty lines
  while (lines.length > 0 && lines[lines.length - 1].every((s) => s.text.trim() === "")) {
    lines.pop();
  }

  const charWidthEstimate = fontSize * 0.6;
  const maxLineLength = Math.max(
    1,
    ...lines.map((spans) => spans.reduce((acc, s) => acc + s.text.length, 0))
  );

  // 2x dimensions for retina, viewBox at 1x
  const width = Math.ceil(maxLineLength * charWidthEstimate + paddingX * 2) * 2;
  const height = (lines.length * lineHeight + paddingY * 2) * 2;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width / 2} ${height / 2}">\n`;
  svg += `  <rect width="100%" height="100%" fill="${rgbStr(THEME.bg)}" rx="${borderRadius}" ry="${borderRadius}"/>\n`;
  svg += `  <style>\n`;
  svg += `    text { font-family: 'Fira Code', Menlo, Monaco, 'Courier New', monospace; font-size: ${fontSize}px; white-space: pre; }\n`;
  svg += `    .b { font-weight: bold; }\n`;
  svg += `  </style>\n`;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const spans = lines[lineIndex];
    const y = paddingY + (lineIndex + 1) * lineHeight - (lineHeight - fontSize) / 2;

    svg += `  <text x="${paddingX}" y="${y}" xml:space="preserve">`;
    for (const span of spans) {
      if (!span.text) continue;
      const boldClass = span.bold ? ' class="b"' : "";
      svg += `<tspan fill="${rgbStr(span.color)}"${boldClass}>${escapeXml(span.text)}</tspan>`;
    }
    svg += `</text>\n`;
  }

  svg += `</svg>`;
  return svg;
}

// ═══════════════════════════════════════════════════════════════════════
// SVG → PNG (via @resvg/resvg-js)
// ═══════════════════════════════════════════════════════════════════════

function findSystemFonts() {
  // Common monospace font paths by platform
  const candidates = process.platform === "darwin"
    ? [
        "/System/Library/Fonts/Menlo.ttc",
        "/System/Library/Fonts/Courier.ttc",
        "/System/Library/Fonts/Supplemental/Courier New.ttf",
        "/System/Library/Fonts/Monaco.ttf",
      ]
    : [
        // Linux common paths
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        "/usr/share/fonts/TTF/DejaVuSansMono.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
        "/usr/share/fonts/truetype/ubuntu/UbuntuMono-R.ttf",
      ];

  const found = [];
  for (const path of candidates) {
    if (existsSync(path)) found.push(readFileSync(path));
  }
  return found;
}

function svgToPng(svg, fontBuffers) {
  const opts = {
    font: {
      loadSystemFonts: true,
      fontBuffers: fontBuffers,
    },
  };
  const resvg = new Resvg(svg, opts);
  const pngData = resvg.render();
  return Buffer.from(pngData.asPng());
}

// ═══════════════════════════════════════════════════════════════════════
// Clipboard Integration
// ═══════════════════════════════════════════════════════════════════════

function copyToClipboard(pngFilePath) {
  const platform = process.platform;

  if (platform === "darwin") {
    const script = `set the clipboard to (read (POSIX file "${pngFilePath}") as «class PNGf»)`;
    execSync(`osascript -e '${script}'`, { timeout: 10000 });
  } else if (platform === "linux") {
    try {
      execSync(`xclip -selection clipboard -t image/png -i "${pngFilePath}"`, { timeout: 10000 });
    } catch {
      try {
        execSync(`xsel --clipboard --input < "${pngFilePath}"`, { timeout: 10000 });
      } catch {
        throw new Error("No clipboard tool found. Install xclip or xsel:\n  sudo apt install xclip");
      }
    }
  } else {
    throw new Error(`Unsupported platform: ${platform}. Only macOS and Linux are supported.`);
  }
}

// ═══════════════════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════════════════

async function main() {
  let text;

  // Read from file argument or stdin
  const filePath = process.argv[2];
  if (filePath) {
    text = readFileSync(filePath, "utf-8");
  } else {
    // Read from stdin
    const chunks = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk);
    }
    text = Buffer.concat(chunks).toString("utf-8");
  }

  if (!text.trim()) {
    console.error("Error: No input received.");
    console.error("Usage: node copy-as-image.mjs <file>  OR  echo 'text' | node copy-as-image.mjs");
    process.exit(1);
  }

  // Convert text → SVG → PNG
  const svg = textToSvg(text);
  const fontBuffers = findSystemFonts();
  const pngBuffer = svgToPng(svg, fontBuffers);

  // Write PNG to temp file
  const tmpFile = join(tmpdir(), `claude-copy-as-image-${Date.now()}.png`);
  writeFileSync(tmpFile, pngBuffer);

  // Copy to clipboard
  try {
    copyToClipboard(tmpFile);
    console.log(`Image copied to clipboard! (${pngBuffer.length} bytes)`);
  } catch (err) {
    console.error(`Failed to copy to clipboard: ${err}`);
    console.log(`PNG saved to: ${tmpFile}`);
    process.exit(1);
  } finally {
    try { unlinkSync(tmpFile); } catch {}
  }
}

main().catch((err) => {
  console.error(`Fatal error: ${err}`);
  process.exit(1);
});
