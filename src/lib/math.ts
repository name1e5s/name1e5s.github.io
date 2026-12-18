import katex from "katex";

const HTML_ENTITY_MAP: Record<string, string> = {
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&amp;": "&",
};

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(?:lt|gt|quot|#39|#x27|amp);/g, (entity) => HTML_ENTITY_MAP[entity] ?? entity);
}

/**
 * Guard against false-positive `$...$` matches such as 6502 assembly hex literals
 * (`$15 + $60 = $75`, `$6000-$7fff`, `($a0,$26)`) or prose currency amounts.
 */
export function isLikelyInlineLatex(rawExpr: string): boolean {
  const trimmed = rawExpr.trim();
  if (!trimmed) return false;

  // Incomplete trailing operator/punctuation usually means two unrelated `$hex` tokens
  if (/[+\-*/=,，。、；：！？）]$/.test(trimmed)) {
    return false;
  }

  // If it contains CJK characters, require explicit LaTeX command or equation sign
  if (/[\u4e00-\u9fff]/.test(trimmed) && !/[\\=]/.test(trimmed)) {
    return false;
  }

  // Reject bare hex/number followed by space without any math operators/commands
  if (/^[0-9a-fA-F]+[\s）)]/.test(trimmed) && !/[\\^_=()]/.test(trimmed)) {
    return false;
  }

  return true;
}

function renderKatex(expr: string, displayMode: boolean): string {
  const decoded = decodeHtmlEntities(expr).trim();
  const html = katex.renderToString(decoded, {
    displayMode,
    throwOnError: false,
    strict: false,
    trust: false,
  });
  return displayMode ? `<div class="math-display">${html}</div>` : html;
}

/**
 * Transforms `$$...$$` display math and `$...$` inline math inside a single HTML text node,
 * applying `transformPlainText` only to the non-math portions so KaTeX HTML is never altered.
 */
export function renderMathInTextNode(
  text: string,
  transformPlainText: (plain: string) => string,
): string {
  if (!text.includes("$")) {
    return transformPlainText(text);
  }

  // Match display math `$$...$$` first, then single-line inline math `$...$`
  // Skip escaped `\$`, and per Pandoc/GFM rules, a closing inline `$` cannot be followed by a digit
  const mathRegex = /(?<!\\)\$\$([\s\S]+?)(?<!\\)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$(?![0-9])/g;

  let out = "";
  let lastIndex = 0;

  for (const match of text.matchAll(mathRegex)) {
    const index = match.index ?? 0;
    const full = match[0];
    const displayExpr = match[1];
    const inlineExpr = match[2];

    if (displayExpr !== undefined) {
      out += transformPlainText(text.slice(lastIndex, index));
      out += renderKatex(displayExpr, true);
      lastIndex = index + full.length;
    } else if (inlineExpr !== undefined && isLikelyInlineLatex(inlineExpr)) {
      out += transformPlainText(text.slice(lastIndex, index));
      out += renderKatex(inlineExpr, false);
      lastIndex = index + full.length;
    }
  }

  if (lastIndex === 0) {
    return transformPlainText(text);
  }

  out += transformPlainText(text.slice(lastIndex));
  return out;
}

/**
 * Unwraps `<p><div class="math-display">...</div></p>` so display math blocks are valid HTML.
 */
export function unwrapDisplayMathParagraphs(html: string): string {
  return html.replace(/<p>\s*(<div class="math-display">[\s\S]*?<\/div>)\s*<\/p>/g, "$1");
}
