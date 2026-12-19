// biome-ignore lint/suspicious/noControlCharactersInRegex: URL sanitizer matches control chars by design
const URL_CONTROL = /[\u0000-\u0020\u007f]+/g;

/** Accept only URL shapes that are safe to place in href or src attributes. */
export function safeProgramUrl(raw: unknown, kind: "link" | "image" = "link"): string | null {
  if (typeof raw !== "string") return null;
  const url = raw.replace(URL_CONTROL, "");
  if (!url || url.length > 4096) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (kind === "link" && /^(mailto|tel):/i.test(url)) return url;
  if (kind === "image") {
    if (/^data:image\/(png|jpe?g|gif|webp|avif)(;[a-z0-9=._-]+)*,/i.test(url)) return url;
    if (/^blob:/i.test(url)) return url;
  }
  if (url.startsWith("#") || url.startsWith("?")) return url;
  if (/^\/(?!\/)/.test(url)) return url;
  if (/^\.{1,2}\//.test(url)) return url;
  if (kind === "image" && /^\/\//.test(url)) return url;
  return null;
}
