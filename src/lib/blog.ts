import type { CollectionEntry } from "astro:content";

export type PostEntry = CollectionEntry<"blog">;
export type LlmTag = PostEntry["data"]["llmTag"];

const FILE_DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})-/;
const LLM_TAG_LABEL: Record<LlmTag, string> = {
  "hand-written": "Written by human",
  "llm-driven": "Driven by LLM",
};

function getBaseName(postId: string): string {
  const parts = postId.split("/");
  return parts[parts.length - 1] ?? postId;
}

function parseDateFromId(postId: string): Date | null {
  const baseName = getBaseName(postId);
  const match = FILE_DATE_RE.exec(baseName);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (Number.isNaN(date.valueOf())) {
    return null;
  }
  return date;
}

export function getPostDate(post: PostEntry): Date {
  if (post.data.pubDatetime && !Number.isNaN(post.data.pubDatetime.valueOf())) {
    return post.data.pubDatetime;
  }

  return parseDateFromId(post.id) ?? new Date(0);
}

export function toPostSlug(postId: string): string {
  const baseName = getBaseName(postId);
  const slug = baseName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .toLowerCase();

  if (!slug) {
    throw new Error(`Could not generate slug for post id: ${postId}`);
  }

  return slug;
}

export function buildSlugIndex(posts: PostEntry[]): Map<string, PostEntry> {
  const index = new Map<string, PostEntry>();

  for (const post of posts) {
    const slug = toPostSlug(post.id);
    const existing = index.get(slug);
    if (existing) {
      throw new Error(`Slug collision for "${slug}": "${existing.id}" and "${post.id}"`);
    }
    index.set(slug, post);
  }

  return index;
}

export function getPostPath(postId: string): string {
  return `/posts/${toPostSlug(postId)}/`;
}

export function getPostMarkdownPath(postId: string): string {
  return `/posts/${toPostSlug(postId)}.md`;
}

export function getLlmTagLabel(llmTag: LlmTag): string {
  return LLM_TAG_LABEL[llmTag];
}

const CJK_CHAR_RE = /[\u4e00-\u9fff\u3400-\u4dbf\u3040-\u30ff\uac00-\ud7af]/g;
const LATIN_WORD_RE = /[a-zA-Z0-9]+(?:[_.'-][a-zA-Z0-9]+)*/g;
const WORD_COUNT_FORMATTER = new Intl.NumberFormat("en-US");

/**
 * Counts readable words in Markdown prose:
 * - Excludes fenced code blocks, HTML comments, embed tags, and link/image URLs
 * - Counts each CJK ideograph/kana/hangul character as 1 word and each Latin/numeric token as 1 word
 */
export function countMarkdownWords(raw: string): number {
  const cleaned = raw
    .replace(/^```[\s\S]*?^```/gm, " ")
    .replace(/^~~~[\s\S]*?^~~~/gm, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(?:iframe|audio|video|script|style)\b[\s\S]*?<\/(?:iframe|audio|video|script|style)>/gi, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, " $1 ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, " $1 ")
    .replace(/`([^`]+)`/g, " $1 ")
    .replace(/<\/?[a-zA-Z][^>]*>/g, " ")
    .replace(/\$\$?([^$\n]+)\$\$?/g, " $1 ");

  const cjkCount = cleaned.match(CJK_CHAR_RE)?.length ?? 0;
  const latinText = cleaned.replace(CJK_CHAR_RE, " ");
  const latinCount = latinText.match(LATIN_WORD_RE)?.length ?? 0;
  return cjkCount + latinCount;
}

export function getPostWordCount(post: Pick<PostEntry, "body">): number {
  return countMarkdownWords(post.body ?? "");
}

export function formatWordCount(count: number): string {
  return `${WORD_COUNT_FORMATTER.format(count)} 字`;
}

export function sortPosts(posts: PostEntry[]): PostEntry[] {
  return [...posts].sort((a, b) => getPostDate(b).valueOf() - getPostDate(a).valueOf());
}

export function getTagMap(posts: PostEntry[]): Map<string, PostEntry[]> {
  const map = new Map<string, PostEntry[]>();

  for (const post of posts) {
    for (const tag of post.data.tags ?? []) {
      if (!map.has(tag)) {
        map.set(tag, []);
      }
      map.get(tag)!.push(post);
    }
  }

  return map;
}

export function getTagCloud(posts: PostEntry[], limit = 50): Array<{ name: string; count: number; size: number }> {
  const tags = Array.from(getTagMap(posts).entries()).map(([name, entries]) => {
    const count = entries.length;
    return {
      name,
      count,
      size: 100 + Math.log(count || 1) * 20,
    };
  });

  tags.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  const sliced = limit ? tags.slice(0, limit) : tags;
  return sliced.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

export function sortPostsByTitle(posts: PostEntry[]): PostEntry[] {
  return [...posts].sort((a, b) => a.data.title.localeCompare(b.data.title, "en", { sensitivity: "base" }));
}

export function sortPostsByDate(posts: PostEntry[]): PostEntry[] {
  return [...posts].sort((a, b) => getPostDate(b).valueOf() - getPostDate(a).valueOf());
}
