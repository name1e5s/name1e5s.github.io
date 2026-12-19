import path from "node:path";
import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";
import { SITE } from "../config";
import { resolveBundledAudioPath } from "./audio-assets";

const contentImages = import.meta.glob<ImageMetadata>(
  "/src/content/**/*.{png,jpg,jpeg,webp,avif,gif,svg}",
  { eager: true, import: "default" },
);

function isRelativeAssetPath(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return false;
  return true;
}

function resolveContentKey(filePath: string, rawUrl: string): string | null {
  const cleanUrl = rawUrl.trim().split(/[?#]/)[0];
  let decoded = cleanUrl;
  try {
    decoded = decodeURIComponent(cleanUrl);
  } catch {
    // Keep raw path if percent-encoding is malformed
  }

  const normalizedEntry = filePath.replace(/\\/g, "/");
  const entryWithSlash = normalizedEntry.startsWith("/") ? normalizedEntry : `/${normalizedEntry}`;
  const entryDir = path.posix.dirname(entryWithSlash);
  const resolved = path.posix.normalize(path.posix.join(entryDir, decoded));
  return resolved.startsWith("/src/content/") ? resolved : null;
}

async function resolveBundledImageUrl(filePath: string, rawUrl: string): Promise<string | null> {
  if (!isRelativeAssetPath(rawUrl)) return null;

  const key = resolveContentKey(filePath, rawUrl);
  if (!key) return null;

  const metadata = contentImages[key];
  if (!metadata) return null;

  const optimized =
    metadata.format === "svg"
      ? { src: metadata.src }
      : await getImage({ src: metadata });

  return new URL(optimized.src, SITE.url).toString();
}

/**
 * Rewrites relative image references in raw Markdown (`![alt](./img.png)` and `<img src="./img.png">`)
 * to their bundled absolute URLs so raw `.md` endpoints and clipboard copies never contain 404 relative paths.
 * Skips fenced code blocks and inline code spans.
 */
export async function rewriteMarkdownRelativeImages(
  markdown: string,
  filePath?: string,
): Promise<string> {
  if (!filePath) return markdown;

  // Split out fenced code blocks (``` or ~~~) so code examples are never modified
  const segments = markdown.split(/(^```[\s\S]*?^```|^~~~[\s\S]*?^~~~)/gm);
  const rewrittenSegments: string[] = [];

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    if (i % 2 === 1) {
      rewrittenSegments.push(segment);
      continue;
    }

    // Split out inline code spans (`...`) within non-fenced text
    const inlineParts = segment.split(/(`+[^`]*?`+)/g);
    const rewrittenInline: string[] = [];

    for (let j = 0; j < inlineParts.length; j++) {
      const part = inlineParts[j];
      if (j % 2 === 1) {
        rewrittenInline.push(part);
        continue;
      }

      // 1. Rewrite Markdown image links: ![alt](url) or ![alt](<url> "title")
      let updated = await replaceAsync(
        part,
        /(!\[[^\]]*\]\()(<[^>]+>|[^\s)]+)((?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\))/g,
        async (full, prefix: string, target: string, suffix: string) => {
          const isAngleBracketed = target.startsWith("<") && target.endsWith(">");
          const rawUrl = isAngleBracketed ? target.slice(1, -1) : target;
          const bundledUrl = await resolveBundledImageUrl(filePath, rawUrl);
          if (!bundledUrl) return full;
          return `${prefix}${bundledUrl}${suffix}`;
        },
      );

      // 2. Rewrite raw HTML <img src="./..."> if present
      updated = await replaceAsync(
        updated,
        /(<img\b[^>]*?\bsrc=["'])([^"']+)(["'])/gi,
        async (full, prefix: string, rawUrl: string, suffix: string) => {
          const bundledUrl = await resolveBundledImageUrl(filePath, rawUrl);
          if (!bundledUrl) return full;
          return `${prefix}${bundledUrl}${suffix}`;
        },
      );

      // 3. Rewrite raw HTML <audio src="./..."> if present
      updated = updated.replace(
        /(<audio\b[^>]*?\bsrc=["'])([^"']+)(["'])/gi,
        (full, prefix: string, rawUrl: string, suffix: string) => {
          const bundledPath = resolveBundledAudioPath(filePath, rawUrl);
          if (!bundledPath) return full;
          const absoluteUrl = new URL(bundledPath, SITE.url).toString();
          return `${prefix}${absoluteUrl}${suffix}`;
        },
      );

      rewrittenInline.push(updated);
    }

    rewrittenSegments.push(rewrittenInline.join(""));
  }

  return rewrittenSegments.join("");
}

async function replaceAsync(
  input: string,
  regex: RegExp,
  replacer: (...args: string[]) => Promise<string>,
): Promise<string> {
  const matches: Array<{ index: number; length: number; replacement: Promise<string> }> = [];
  input.replace(regex, (...args) => {
    const match = args[0] as string;
    const offset = args[args.length - 2] as number;
    matches.push({
      index: offset,
      length: match.length,
      replacement: replacer(...(args.slice(0, -2) as string[])),
    });
    return match;
  });

  if (matches.length === 0) return input;

  const resolved = await Promise.all(matches.map((m) => m.replacement));
  let output = "";
  let lastIndex = 0;

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    output += input.slice(lastIndex, m.index) + resolved[i];
    lastIndex = m.index + m.length;
  }
  output += input.slice(lastIndex);
  return output;
}
