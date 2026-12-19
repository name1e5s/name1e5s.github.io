import path from "node:path";

const contentAudio = import.meta.glob<string>(
  "/src/content/**/*.{mp3,m4a,ogg,opus,wav,flac,aac}",
  { eager: true, import: "default", query: "?url" },
);

export function isRelativeMediaPath(url: string): boolean {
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

/**
 * Resolves a relative audio file path (e.g. `./song.mp3`) against a content entry's `filePath`
 * to the Vite-bundled asset URL (`/_astro/song.<hash>.mp3`).
 * Returns `null` if the URL is not relative or no matching co-located audio file exists.
 */
export function resolveBundledAudioPath(filePath: string | undefined, rawUrl: string): string | null {
  if (!filePath || !isRelativeMediaPath(rawUrl)) return null;

  const key = resolveContentKey(filePath, rawUrl);
  if (!key) return null;

  return contentAudio[key] ?? null;
}

/**
 * Extracts a readable fallback title from an audio URL when `data-title` is omitted.
 */
export function fallbackAudioTitle(rawUrl: string): string {
  const clean = rawUrl.trim().split(/[?#]/)[0];
  const base = path.posix.basename(clean);
  let decoded = base;
  try {
    decoded = decodeURIComponent(base);
  } catch {
    // Keep raw basename
  }
  return decoded.replace(/\.[^.]+$/, "") || "Audio";
}
