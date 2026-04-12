#!/usr/bin/env bun
/**
 * copy-as-image: Convert ANSI terminal text to a beautiful PNG image and copy to clipboard.
 *
 * Usage:
 *   echo -e "\033[1;34mHello\033[0m" | bun copy-as-image.ts
 *   cat ansi-output.txt | bun copy-as-image.ts
 *   bun copy-as-image.ts < file.txt
 *
 * Pipeline: ANSI text (stdin) → parse → SVG → PNG (@resvg/resvg-js) → clipboard
 */

import { Resvg } from "@resvg/resvg-js";
import { writeFileSync, unlinkSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { execSync } from "child_process";

// ═══════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════

type AnsiColor = { r: number; g: number; b: number };
type TextSpan = { text: string; color: AnsiColor; bold: boolean };
type ParsedLine = TextSpan[];

// ═══════════════════════════════════════════════════════════════════════
// Constants
// ═══════════════════════════════════════════════════════════════════════

const DEFAULT_FG: AnsiColor = { r: 229, g: 229, b: 229 };
const DEFAULT_BG: AnsiColor = { r: 30, g: 30, b: 30 };

const ANSI_COLORS: Record<number, AnsiColor> = {
  30: { r: 0, g: 0, b: 0 },
  31: { r: 205, g: 49, b: 49 },
  32: { r: 13, g: 188, b: 121 },
  33: { r: 229, g: 229, b: 16 },
  34: { r: 36, g: 114, b: 200 },
  35: { r: 188, g: 63, b: 188 },
  36: { r: 17, g: 168, b: 205 },
  37: { r: 229, g: 229, b: 229 },
  90: { r: 102, g: 102, b: 102 },
  91: { r: 241, g: 76, b: 76 },
  92: { r: 35, g: 209, b: 139 },
  93: { r: 245, g: 245, b: 67 },
  94: { r: 59, g: 142, b: 234 },
  95: { r: 214, g: 112, b: 214 },
  96: { r: 41, g: 184, b: 219 },
  97: { r: 255, g: 255, b: 255 },
};

// ═══════════════════════════════════════════════════════════════════════
// ANSI Parser
// ═══════════════════════════════════════════════════════════════════════

function get256Color(index: number): AnsiColor {
  if (index < 16) {
    const standardColors: AnsiColor[] = [
      { r: 0, g: 0, b: 0 },
      { r: 128, g: 0, b: 0 },
      { r: 0, g: 128, b: 0 },
      { r: 128, g: 128, b: 0 },
      { r: 0, g: 0, b: 128 },
      { r: 128, g: 0, b: 128 },
      { r: 0, g: 128, b: 128 },
      { r: 192, g: 192, b: 192 },
      { r: 128, g: 128, b: 128 },
      { r: 255, g: 0, b: 0 },
      { r: 0, g: 255, b: 0 },
      { r: 255, g: 255, b: 0 },
      { r: 0, g: 0, b: 255 },
      { r: 255, g: 0, b: 255 },
      { r: 0, g: 255, b: 255 },
      { r: 255, g: 255, b: 255 },
    ];
    return standardColors[index] || DEFAULT_FG;
  }
  if (index < 232) {
    const i = index - 16;
    const r = Math.floor(i / 36);
    const g = Math.floor((i % 36) / 6);
    const b = i % 6;
    return {
      r: r === 0 ? 0 : 55 + r * 40,
      g: g === 0 ? 0 : 55 + g * 40,
      b: b === 0 ? 0 : 55 + b * 40,
    };
  }
  const gray = (index - 232) * 10 + 8;
  return { r: gray, g: gray, b: gray };
}

function parseAnsi(text: string): ParsedLine[] {
  const lines: ParsedLine[] = [];
  const rawLines = text.split("\n");

  for (const line of rawLines) {
    const spans: TextSpan[] = [];
    let currentColor = DEFAULT_FG;
    let bold = false;
    let i = 0;

    while (i < line.length) {
      if (line[i] === "\x1b" && line[i + 1] === "[") {
        let j = i + 2;
        while (j < line.length && !/[A-Za-z]/.test(line[j]!)) j++;
        if (line[j] === "m") {
          const codes = line
            .slice(i + 2, j)
            .split(";")
            .map(Number);
          let k = 0;
          while (k < codes.length) {
            const code = codes[k]!;
            if (code === 0) {
              currentColor = DEFAULT_FG;
              bold = false;
            } else if (code === 1) {
              bold = true;
            } else if (code >= 30 && code <= 37) {
              currentColor = ANSI_COLORS[code] || DEFAULT_FG;
            } else if (code >= 90 && code <= 97) {
              currentColor = ANSI_COLORS[code] || DEFAULT_FG;
            } else if (code === 39) {
              currentColor = DEFAULT_FG;
            } else if (code === 38) {
              if (codes[k + 1] === 5 && codes[k + 2] !== undefined) {
                currentColor = get256Color(codes[k + 2]!);
                k += 2;
              } else if (
                codes[k + 1] === 2 &&
                codes[k + 2] !== undefined &&
                codes[k + 3] !== undefined &&
                codes[k + 4] !== undefined
              ) {
                currentColor = {
                  r: codes[k + 2]!,
                  g: codes[k + 3]!,
                  b: codes[k + 4]!,
                };
                k += 4;
              }
            }
            k++;
          }
        }
        i = j + 1;
        continue;
      }

      const textStart = i;
      while (i < line.length && line[i] !== "\x1b") i++;
      const spanText = line.slice(textStart, i);
      if (spanText) spans.push({ text: spanText, color: currentColor, bold });
    }

    if (spans.length === 0)
      spans.push({ text: "", color: DEFAULT_FG, bold: false });
    lines.push(spans);
  }

  return lines;
}

// ═══════════════════════════════════════════════════════════════════════
// SVG Renderer
// ═══════════════════════════════════════════════════════════════════════

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function ansiToSvg(ansiText: string): string {
  const fontSize = 14;
  const lineHeight = 22;
  const paddingX = 48;
  const paddingY = 48;
  const borderRadius = 16;
  const bgColor = `rgb(${DEFAULT_BG.r}, ${DEFAULT_BG.g}, ${DEFAULT_BG.b})`;

  const lines = parseAnsi(ansiText);

  // Trim trailing empty lines
  while (
    lines.length > 0 &&
    lines[lines.length - 1]!.every((span) => span.text.trim() === "")
  ) {
    lines.pop();
  }

  const charWidthEstimate = fontSize * 0.6;
  const maxLineLength = Math.max(
    ...lines.map((spans) =>
      spans.reduce((acc, s) => acc + s.text.length, 0)
    )
  );

  // 2x dimensions for retina, viewBox at 1x
  const width = Math.ceil(maxLineLength * charWidthEstimate + paddingX * 2) * 2;
  const height = (lines.length * lineHeight + paddingY * 2) * 2;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width / 2} ${height / 2}">\n`;
  svg += `  <rect width="100%" height="100%" fill="${bgColor}" rx="${borderRadius}" ry="${borderRadius}"/>\n`;
  svg += `  <style>\n`;
  svg += `    text { font-family: 'Fira Code', Menlo, Monaco, 'Courier New', monospace; font-size: ${fontSize}px; white-space: pre; }\n`;
  svg += `    .b { font-weight: bold; }\n`;
  svg += `  </style>\n`;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const spans = lines[lineIndex]!;
    const y =
      paddingY + (lineIndex + 1) * lineHeight - (lineHeight - fontSize) / 2;

    svg += `  <text x="${paddingX}" y="${y}" xml:space="preserve">`;
    for (const span of spans) {
      if (!span.text) continue;
      const colorStr = `rgb(${span.color.r}, ${span.color.g}, ${span.color.b})`;
      const boldClass = span.bold ? ' class="b"' : "";
      svg += `<tspan fill="${colorStr}"${boldClass}>${escapeXml(span.text)}</tspan>`;
    }
    svg += `</text>\n`;
  }

  svg += `</svg>`;
  return svg;
}

// ═══════════════════════════════════════════════════════════════════════
// SVG → PNG (via @resvg/resvg-js)
// ═══════════════════════════════════════════════════════════════════════

function svgToPng(svg: string): Buffer {
  const resvg = new Resvg(svg, {
    font: {
      loadSystemFonts: true,
    },
  });
  const pngData = resvg.render();
  return Buffer.from(pngData.asPng());
}

// ═══════════════════════════════════════════════════════════════════════
// Clipboard Integration
// ═══════════════════════════════════════════════════════════════════════

function copyToClipboard(pngFilePath: string): void {
  const platform = process.platform;

  if (platform === "darwin") {
    // macOS: use osascript to copy PNG to clipboard
    const script = `set the clipboard to (read (POSIX file "${pngFilePath}") as «class PNGf»)`;
    execSync(`osascript -e '${script}'`, { timeout: 10000 });
  } else if (platform === "linux") {
    // Linux: try xclip, then xsel
    try {
      execSync(`xclip -selection clipboard -t image/png -i "${pngFilePath}"`, {
        timeout: 10000,
      });
    } catch {
      try {
        execSync(
          `xsel --clipboard --input < "${pngFilePath}"`,
          { timeout: 10000 }
        );
      } catch {
        throw new Error(
          "No clipboard tool found. Install xclip or xsel:\n  sudo apt install xclip"
        );
      }
    }
  } else {
    throw new Error(`Unsupported platform: ${platform}. Only macOS and Linux are supported.`);
  }
}

// ═══════════════════════════════════════════════════════════════════════
// Main: read stdin → ANSI → SVG → PNG → clipboard
// ═══════════════════════════════════════════════════════════════════════

async function main() {
  // Read ANSI text from stdin
  const chunks: Buffer[] = [];
  const reader = Bun.stdin.stream().getReader();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
  }

  const ansiText = Buffer.concat(chunks).toString("utf-8");

  if (!ansiText.trim()) {
    console.error("Error: No input received. Pipe ANSI text to stdin.");
    console.error("Usage: echo -e '\\033[1;34mHello\\033[0m' | bun copy-as-image.ts");
    process.exit(1);
  }

  // Convert ANSI → SVG
  const svg = ansiToSvg(ansiText);

  // Convert SVG → PNG
  const pngBuffer = svgToPng(svg);

  // Write PNG to temp file
  const tmpFile = join(tmpdir(), `claude-copy-as-image-${Date.now()}.png`);
  writeFileSync(tmpFile, pngBuffer);

  // Copy to clipboard
  try {
    copyToClipboard(tmpFile);
    console.log(`✅ Image copied to clipboard! (${pngBuffer.length} bytes)`);
    console.log(`📄 Saved to: ${tmpFile}`);
  } catch (err) {
    console.error(`❌ Failed to copy to clipboard: ${err}`);
    console.log(`📄 PNG saved to: ${tmpFile}`);
    process.exit(1);
  } finally {
    // Clean up temp file
    try {
      unlinkSync(tmpFile);
    } catch {
      // ignore cleanup errors
    }
  }
}

main().catch((err) => {
  console.error(`Fatal error: ${err}`);
  process.exit(1);
});
