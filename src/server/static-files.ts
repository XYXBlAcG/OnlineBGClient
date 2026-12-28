import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".hdr": "image/vnd.radiance",
  ".wasm": "application/wasm",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".zip": "application/zip",
};

const compressible = new Set([
  ".html",
  ".js",
  ".mjs",
  ".css",
  ".json",
  ".map",
  ".txt",
  ".svg",
  ".wasm",
  ".gltf",
  ".xml",
]);

const minCompressBytes = 1024;
const cacheLimitBytes = 64 * 1024 * 1024;
const cacheLimitEntries = 300;
const cache = new Map<string, CachedFile>();
let cachedBytes = 0;

interface CachedFile {
  mtimeMs: number;
  size: number;
  body: Buffer;
  etag: string;
  gzip?: Buffer;
  br?: Buffer;
}

export interface StaticFileResult {
  status: 200 | 304;
  headers: Record<string, string>;
  body: Buffer;
}

function drop(key: string) {
  const entry = cache.get(key);
  if (!entry) return;
  cachedBytes -=
    entry.body.length + (entry.gzip?.length ?? 0) + (entry.br?.length ?? 0);
  cache.delete(key);
}

function remember(key: string, entry: CachedFile) {
  const bytes =
    entry.body.length + (entry.gzip?.length ?? 0) + (entry.br?.length ?? 0);
  if (bytes > cacheLimitBytes / 4) return;
  drop(key);
  cache.set(key, entry);
  cachedBytes += bytes;
  while (
    (cache.size > cacheLimitEntries || cachedBytes > cacheLimitBytes) &&
    cache.size > 1
  ) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    drop(oldest);
  }
}

async function cachedFile(target: string) {
  const info = await stat(target).catch(() => null);
  if (!info?.isFile()) return null;
  const existing = cache.get(target);
  if (
    existing &&
    existing.mtimeMs === info.mtimeMs &&
    existing.size === info.size
  )
    return existing;
  const body = await readFile(target);
  const entry: CachedFile = {
    mtimeMs: info.mtimeMs,
    size: info.size,
    body,
    etag: `"${createHash("sha1").update(body).digest("base64url").slice(0, 27)}"`,
  };
  remember(target, entry);
  return entry;
}

function quality(header: string, coding: string) {
  let wildcard: number | undefined;
  for (const part of header.split(",")) {
    const [token, ...params] = part.trim().toLowerCase().split(";");
    if (!token) continue;
    const q = params
      .map((param) => param.trim())
      .find((param) => param.startsWith("q="));
    const value = q ? Number(q.slice(2)) : 1;
    if (!Number.isFinite(value)) continue;
    if (token === coding) return value;
    if (token === "*") wildcard = value;
  }
  return wildcard ?? 0;
}

function encodingFor(
  header: string,
  ext: string,
  size: number,
): "br" | "gzip" | null {
  if (size < minCompressBytes || !compressible.has(ext)) return null;
  const br = quality(header, "br");
  const gzip = quality(header, "gzip");
  if (br <= 0 && gzip <= 0) return null;
  return gzip > br ? "gzip" : "br";
}

function cacheControl(target: string) {
  const path = target.split(sep).join("/");
  if (path.endsWith("/index.html")) return "no-cache";
  if (/\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[^/.]+$/.test(path))
    return "public, max-age=31536000, immutable";
  return "public, max-age=3600";
}

function ifNoneMatchMatches(header: string, etag: string) {
  return header
    .split(",")
    .map((value) => value.trim())
    .some((value) => value === "*" || value === etag);
}

export async function readStaticFile({
  root,
  pathname,
  method = "GET",
  acceptEncoding = "",
  ifNoneMatch = "",
}: {
  root: string;
  pathname: string;
  method?: string;
  acceptEncoding?: string;
  ifNoneMatch?: string;
}): Promise<StaticFileResult | null> {
  if (method !== "GET" && method !== "HEAD") return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const target = resolve(root, `.${decoded === "/" ? "/index.html" : decoded}`);
  const fromRoot = relative(root, target);
  if (fromRoot === ".." || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot))
    return null;
  const entry = await cachedFile(target);
  if (!entry) return null;
  const ext = extname(target).toLowerCase();
  const encoding = encodingFor(acceptEncoding, ext, entry.body.length);
  const etag = encoding ? `${entry.etag.slice(0, -1)}-${encoding}"` : entry.etag;
  const headers: Record<string, string> = {
    ETag: etag,
    "Cache-Control": cacheControl(target),
  };
  if (compressible.has(ext)) headers.Vary = "Accept-Encoding";
  if (ifNoneMatchMatches(ifNoneMatch, etag))
    return { status: 304, headers, body: Buffer.alloc(0) };
  headers["Content-Type"] = mime[ext] ?? "application/octet-stream";
  let body = entry.body;
  if (encoding === "br") {
    if (!entry.br) {
      entry.br = brotliCompressSync(entry.body, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
      });
      if (cache.get(target) === entry) cachedBytes += entry.br.length;
    }
    body = entry.br;
    headers["Content-Encoding"] = "br";
  } else if (encoding === "gzip") {
    if (!entry.gzip) {
      entry.gzip = gzipSync(entry.body, { level: 6 });
      if (cache.get(target) === entry) cachedBytes += entry.gzip.length;
    }
    body = entry.gzip;
    headers["Content-Encoding"] = "gzip";
  }
  headers["Content-Length"] = String(body.length);
  return {
    status: 200,
    headers,
    body: method === "HEAD" ? Buffer.alloc(0) : body,
  };
}
