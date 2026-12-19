import { fallbackAudioTitle, resolveBundledAudioPath } from "./audio-assets";
import { renderMathInTextNode, unwrapDisplayMathParagraphs } from "./math";

export interface EnhanceTypographyOptions {
  filePath?: string;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function readAttr(tag: string, name: string): string | undefined {
  const regex = new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`, "i");
  const match = regex.exec(tag);
  return match ? (match[1] ?? match[2] ?? "") : undefined;
}

/**
 * Upgrades raw `<audio src="..." data-title="..." data-artist="..."></audio>` tags
 * in Markdown into a compact, theme-aware audio player card, resolving co-located
 * relative audio paths into bundled Vite assets at build time.
 */
export function enhanceAudioPlayers(html: string, filePath?: string): string {
  if (!html.includes("<audio")) return html;

  const replaceAudio = (openTag: string): string => {
    const rawSrc = readAttr(openTag, "src");
    if (!rawSrc) return openTag;

    const resolvedSrc = resolveBundledAudioPath(filePath, rawSrc) ?? rawSrc;
    const title = (readAttr(openTag, "data-title") ?? readAttr(openTag, "title") ?? "").trim() || fallbackAudioTitle(rawSrc);
    const artist = (readAttr(openTag, "data-artist") ?? "").trim();

    const safeSrc = escapeHtmlAttr(resolvedSrc);
    const safeTitle = escapeHtmlAttr(title);
    const safeArtist = artist ? escapeHtmlAttr(artist) : "";

    return [
      `<div class="audio-player" data-audio-player>`,
      `  <audio preload="metadata" src="${safeSrc}"></audio>`,
      `  <button type="button" class="audio-toggle" aria-label="Play ${safeTitle}" aria-pressed="false">`,
      `    <svg class="audio-icon-play" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>`,
      `    <svg class="audio-icon-pause" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/></svg>`,
      `  </button>`,
      `  <div class="audio-meta">`,
      `    <div class="audio-header">`,
      `      <span class="audio-title" title="${safeTitle}">${safeTitle}</span>`,
      safeArtist ? `      <span class="audio-artist" title="${safeArtist}">${safeArtist}</span>` : "",
      `    </div>`,
      `    <div class="audio-controls">`,
      `      <input type="range" class="audio-seek" min="0" max="1000" value="0" step="1" aria-label="Seek ${safeTitle}" style="--progress: 0%" />`,
      `      <span class="audio-time" aria-live="off">0:00 / --:--</span>`,
      `    </div>`,
      `  </div>`,
      `</div>`,
    ]
      .filter(Boolean)
      .join("");
  };

  return html.replace(
    /<p>\s*(<audio\b[^>]*>)\s*<\/audio>\s*<\/p>|(<audio\b[^>]*>)\s*<\/audio>/gi,
    (_full, pAudioTag?: string, bareAudioTag?: string) => replaceAudio(pAudioTag ?? bareAudioTag ?? ""),
  );
}

/**
 * Build-time HTML typography enhancements for Chinese + technical long-form prose.
 *
 * Runs on rendered Markdown/MDX HTML during static generation (zero runtime cost):
 * 1. Wraps `<table>...</table>` in `<div class="table-wrap">` for mobile horizontal scrolling.
 * 2. Inserts zero-width `<wbr>` break opportunities inside inline `<code>` tokens (never inside `<pre>`),
 *    so long identifiers like `ifindex_to_mvmmeta` or `169.254.68.6` wrap cleanly on narrow screens.
 * 3. Wraps adjacent full-width CJK punctuation marks (e.g. `），`, `》。`, `（“`) with
 *    `<span class="cjk-punc-squeeze">` as a progressive fallback for browsers without
 *    native CSS `text-spacing-trim: normal`.
 */

const VOID_OR_RAW_SKIP_TAGS = new Set(["pre", "script", "style", "svg", "textarea"]);

// Closing full-width punctuation whose right half is empty space
const CLOSING_CJK_PUNC = /[，。、；：！？）》】」』”’〉》]/;
// Opening full-width punctuation whose left half is empty space
const OPENING_CJK_PUNC = /[（《【「『“‘〈]/;
// Full-width stop/comma marks that look overly loose when followed by closing/opening marks
const ALL_SQUEEZABLE_LEFT = /[，。、；：！？）》】」』”’〉（《【「『“‘〈]/;

/**
 * Insert `<wbr>` after natural identifier delimiters inside inline `<code>` text,
 * without touching HTML entities (e.g. `&amp;`, `&#39;`).
 */
export function addInlineCodeBreakPoints(text: string): string {
  // Only bother for tokens long enough to hurt narrow viewports
  if (text.length < 10) {
    return text;
  }

  // Split by HTML entities so we never insert `<wbr>` inside an entity like `&lt;`
  return text
    .split(/(&(?:#\d+|#x[\da-fA-F]+|[a-zA-Z][\w-]*);)/g)
    .map((segment, idx) => {
      // Odd indices are captured HTML entities — leave untouched
      if (idx % 2 === 1) return segment;
      // Insert `<wbr>` after `_`, `/`, `-`, `.`, `:` when followed by a non-delimiter char
      // Keep `->` intact and avoid splitting consecutive delimiters like `://` or `::`
      return segment.replace(/(->|[_/\-.:])(?=[^\s_/\-.:>])/g, "$1<wbr>");
    })
    .join("");
}

/**
 * Squeeze consecutive full-width CJK punctuation pairs by wrapping the trailing/leading
 * half-width whitespace contributor in a span that CSS tightens ONLY when
 * `@supports not (text-spacing-trim: normal)`.
 */
export function squeezeCjkPunctuation(text: string): string {
  if (!ALL_SQUEEZABLE_LEFT.test(text)) {
    return text;
  }

  let out = "";
  const chars = Array.from(text);

  for (let i = 0; i < chars.length; i++) {
    const prev = chars[i - 1];
    const curr = chars[i];
    const next = chars[i + 1];

    // Two opening punctuation marks in a row, e.g. `（“`, `「『`: tighten left side of second mark
    if (prev && OPENING_CJK_PUNC.test(prev) && OPENING_CJK_PUNC.test(curr)) {
      out += `<span class="cjk-punc-l">${curr}</span>`;
      continue;
    }

    // Closing/stop punctuation followed by another closing or opening punctuation
    // e.g. `），`, `》。`, `：“`, `，「`, `）、`: tighten right side of first mark
    if (next && CLOSING_CJK_PUNC.test(curr) && (CLOSING_CJK_PUNC.test(next) || OPENING_CJK_PUNC.test(next))) {
      out += `<span class="cjk-punc-r">${curr}</span>`;
      continue;
    }

    out += curr;
  }

  return out;
}

/**
 * Upgrade standalone `<p><img ... alt="..."></p>` into `<figure class="prose-figure">`
 * with a centered `<figcaption>` when `alt` is non-empty.
 */
export function wrapCaptionedFigures(html: string): string {
  return html.replace(
    /<p>\s*(<img\b[^>]*>)\s*<\/p>/gi,
    (full, imgTag: string) => {
      const altMatch = /\balt=(?:"([^"]*)"|'([^']*)')/i.exec(imgTag);
      const altText = (altMatch?.[1] ?? altMatch?.[2] ?? "").trim();
      if (!altText) {
        return full;
      }
      return `<figure class="prose-figure">${imgTag}<figcaption>${altText}</figcaption></figure>`;
    },
  );
}

/**
 * Tokenize HTML into tags and text nodes so transformations never touch
 * attributes, comments, `<pre>`, `<script>`, `<style>`, or `<svg>` blocks.
 */
export function enhanceTypographyHtml(
  html: string,
  options: EnhanceTypographyOptions = {},
): string {
  const tokenRegex = /(<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>)/g;
  const parts = html.split(tokenRegex);

  let skipDepth = 0;
  let codeDepth = 0;
  const result: string[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;

    // HTML comment
    if (part.startsWith("<!--")) {
      result.push(part);
      continue;
    }

    // HTML tag
    if (part.startsWith("<")) {
      const tagMatch = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/.exec(part);
      if (tagMatch) {
        const isClosing = tagMatch[1] === "/";
        const tagName = tagMatch[2].toLowerCase();
        const isSelfClosing = part.endsWith("/>");

        if (VOID_OR_RAW_SKIP_TAGS.has(tagName) && !isSelfClosing) {
          if (isClosing) {
            skipDepth = Math.max(0, skipDepth - 1);
          } else {
            skipDepth++;
          }
          result.push(part);
          continue;
        }

        if (skipDepth === 0 && tagName === "code" && !isSelfClosing) {
          if (isClosing) {
            codeDepth = Math.max(0, codeDepth - 1);
          } else {
            codeDepth++;
          }
          result.push(part);
          continue;
        }

        if (skipDepth === 0 && tagName === "table") {
          if (isClosing) {
            result.push(part, "</div>");
          } else {
            result.push('<div class="table-wrap">', part);
          }
          continue;
        }
      }

      result.push(part);
      continue;
    }

    // Text node
    if (skipDepth > 0) {
      result.push(part);
    } else if (codeDepth > 0) {
      result.push(addInlineCodeBreakPoints(part));
    } else {
      result.push(renderMathInTextNode(part, squeezeCjkPunctuation));
    }
  }

  return enhanceAudioPlayers(
    unwrapDisplayMathParagraphs(wrapCaptionedFigures(result.join(""))),
    options.filePath,
  );
}
