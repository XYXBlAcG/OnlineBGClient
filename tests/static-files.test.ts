import { afterEach, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, request, type Server } from "node:http";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { readStaticFile } from "../src/server/static-files";

let root = "";
let server: Server | undefined;
afterEach(async () => {
  await new Promise<void>((resolve) =>
    server ? server.close(() => resolve()) : resolve(),
  );
  server = undefined;
  if (root) await rm(root, { recursive: true, force: true });
  root = "";
});

async function fixture() {
  root = await mkdtemp(join(tmpdir(), "bg-static-"));
  await mkdir(join(root, "assets"), { recursive: true });
  const html = '<!doctype html><meta charset="utf-8"><div id="app"></div>';
  const script = `console.log(${JSON.stringify("桌游".repeat(400))});`;
  await writeFile(join(root, "index.html"), html);
  await writeFile(join(root, "assets", "app-abcdef12.js"), script);
  await writeFile(join(root, "logo.png"), Buffer.alloc(2048, 7));
  return { html, script };
}

it("returns index.html with revalidation headers and a strong ETag", async () => {
  const { html } = await fixture();
  const result = await readStaticFile({ root, pathname: "/" });
  expect(result?.status).toBe(200);
  expect(result?.body.toString()).toBe(html);
  expect(result?.headers["Content-Type"]).toBe("text/html; charset=utf-8");
  expect(result?.headers["Cache-Control"]).toBe("no-cache");
  expect(result?.headers.ETag).toMatch(/^"[A-Za-z0-9_-]+"$/);
});

it("marks hashed assets immutable and leaves other files revalidating hourly", async () => {
  const { script } = await fixture();
  const hashed = await readStaticFile({
    root,
    pathname: "/assets/app-abcdef12.js",
  });
  expect(hashed?.headers["Cache-Control"]).toBe(
    "public, max-age=31536000, immutable",
  );
  expect(hashed?.body.toString()).toBe(script);
  const logo = await readStaticFile({ root, pathname: "/logo.png" });
  expect(logo?.headers["Cache-Control"]).toBe("public, max-age=3600");
});

it("answers conditional requests with 304 and no body", async () => {
  await fixture();
  const first = await readStaticFile({ root, pathname: "/index.html" });
  const second = await readStaticFile({
    root,
    pathname: "/index.html",
    ifNoneMatch: first!.headers.ETag,
  });
  expect(second?.status).toBe(304);
  expect(second?.body.length).toBe(0);
  expect(second?.headers.ETag).toBe(first?.headers.ETag);
});

it("serves gzip and prefers brotli when both are accepted", async () => {
  const { script } = await fixture();
  const gzip = await readStaticFile({
    root,
    pathname: "/assets/app-abcdef12.js",
    acceptEncoding: "gzip",
  });
  expect(gzip?.headers["Content-Encoding"]).toBe("gzip");
  expect(gzip?.headers.Vary).toBe("Accept-Encoding");
  expect(gunzipSync(gzip!.body).toString()).toBe(script);
  const br = await readStaticFile({
    root,
    pathname: "/assets/app-abcdef12.js",
    acceptEncoding: "gzip, br",
  });
  expect(br?.headers["Content-Encoding"]).toBe("br");
  expect(br?.headers.ETag).not.toBe(gzip?.headers.ETag);
  expect(brotliDecompressSync(br!.body).toString()).toBe(script);
  const identity = await readStaticFile({
    root,
    pathname: "/assets/app-abcdef12.js",
    acceptEncoding: "",
  });
  expect(identity?.headers["Content-Encoding"]).toBeUndefined();
  expect(identity?.body.toString()).toBe(script);
});

it("does not compress already-compressed formats", async () => {
  await fixture();
  const logo = await readStaticFile({
    root,
    pathname: "/logo.png",
    acceptEncoding: "br, gzip",
  });
  expect(logo?.headers["Content-Encoding"]).toBeUndefined();
  expect(logo?.headers.Vary).toBeUndefined();
  expect(logo?.body.length).toBe(2048);
});

it("rejects traversal, missing files and unsupported methods", async () => {
  await fixture();
  expect(
    await readStaticFile({ root, pathname: "/../outside.txt" }),
  ).toBeNull();
  expect(
    await readStaticFile({ root, pathname: "/%2e%2e/outside.txt" }),
  ).toBeNull();
  expect(await readStaticFile({ root, pathname: "/missing.js" })).toBeNull();
  expect(
    await readStaticFile({ root, pathname: "/", method: "POST" }),
  ).toBeNull();
});

it("keeps HEAD headers but sends no body", async () => {
  const { html } = await fixture();
  const result = await readStaticFile({ root, pathname: "/", method: "HEAD" });
  expect(result?.status).toBe(200);
  expect(result?.body.length).toBe(0);
  expect(result?.headers["Content-Length"]).toBe(String(html.length));
});

it("serves the built client over real HTTP with caching and compression", async () => {
  const { script } = await fixture();
  server = createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const file = await readStaticFile({
      root,
      pathname: url.pathname,
      method: req.method,
      acceptEncoding: req.headers["accept-encoding"] ?? "",
      ifNoneMatch: req.headers["if-none-match"] ?? "",
    });
    if (!file) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "missing" }));
      return;
    }
    res.writeHead(file.status, file.headers);
    res.end(req.method === "HEAD" ? undefined : file.body);
  });
  await new Promise<void>((resolve, reject) =>
    server!.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  const { port } = server.address() as { port: number };
  const first = await rawRequest(port, "/assets/app-abcdef12.js", {
    "Accept-Encoding": "gzip",
  });
  expect(first.status).toBe(200);
  expect(first.headers["content-encoding"]).toBe("gzip");
  expect(gunzipSync(first.body).toString()).toBe(script);
  const second = await rawRequest(port, "/assets/app-abcdef12.js", {
    "Accept-Encoding": "gzip",
    "If-None-Match": String(first.headers.etag),
  });
  expect(second.status).toBe(304);
  expect(second.body.length).toBe(0);
  const missing = await rawRequest(port, "/missing.js");
  expect(missing.status).toBe(404);
});

function rawRequest(
  port: number,
  path: string,
  headers: Record<string, string> = {},
) {
  return new Promise<{
    status: number;
    headers: Record<string, string | string[] | undefined>;
    body: Buffer;
  }>((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port, path, method: "GET", headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}
