// biome-ignore lint/suspicious/noControlCharactersInRegex: URL sanitizer strips control chars by design
const URL_CONTROL = /[\u0000-\u0020\u007f]+/g;
const INLINE_IMAGE = /^data:image\/(png|jpe?g|gif|webp|avif)(;[a-z0-9=._-]+)*,/i;

function stripUrlControl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const url = raw.replace(URL_CONTROL, "");
  if (!url || url.length > 4096) return null;
  return url;
}

function isInlineImageUrl(url: string): boolean {
  return INLINE_IMAGE.test(url);
}

/**
 * Accept safe URL shapes for links. For images, only inline raster data URLs
 * are accepted by default; hosts that need remote images must resolve them
 * explicitly through `HostCapabilities.images`.
 */
export function safeSurfaceUrl(raw: unknown, kind: "link" | "image" = "link"): string | null {
  const url = stripUrlControl(raw);
  if (!url) return null;
  if (kind === "image") {
    return isInlineImageUrl(url) ? url : null;
  }
  if (/^https?:\/\//i.test(url)) return url;
  if (/^(mailto|tel):/i.test(url)) return url;
  if (url.startsWith("#") || url.startsWith("?")) return url;
  if (/^\/(?!\/)/.test(url)) return url;
  if (/^\.{1,2}\//.test(url)) return url;
  return null;
}

/**
 * Validate a URL returned by a trusted host image resolver. The resolver owns
 * the network decision; this still rejects non-web and script-capable schemes.
 */
export function safeResolvedImageUrl(raw: unknown): string | null {
  const url = stripUrlControl(raw);
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (isInlineImageUrl(url)) return url;
  if (/^blob:/i.test(url)) return url;
  if (/^\/(?!\/)/.test(url)) return url;
  if (/^\.{1,2}\//.test(url)) return url;
  return null;
}
