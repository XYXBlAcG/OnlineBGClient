import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

const cookieName = "onlinebg_access";
const cookieMaxAge = 60 * 60 * 24 * 30;
const attemptWindowMs = 60_000;
const attemptLimit = 10;
const loginPath = "/access";

const loginPage = (error: string, next: string) => `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>OnlineBGClient 服务器</title>
<style>
  :root { color-scheme: light; font-family: system-ui, -apple-system, "PingFang SC", sans-serif; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f6f1e7; color: #2c2a26; }
  form { display: grid; gap: 14px; width: min(340px, calc(100vw - 48px)); padding: 28px; border-radius: 18px; background: #fffdf8; box-shadow: 0 18px 48px rgb(60 48 30 / 16%); }
  h1 { margin: 0; font-size: 18px; }
  label { display: grid; gap: 6px; font-size: 13px; color: #6d675c; }
  input { padding: 10px 12px; border: 1px solid #ddd4c2; border-radius: 10px; background: #fff; font-size: 15px; }
  input:focus-visible { outline: 2px solid #2f8f7a; outline-offset: 1px; }
  button { padding: 10px 12px; border: 0; border-radius: 10px; background: #2f8f7a; color: #fff; font-size: 15px; cursor: pointer; }
  p { margin: 0; min-height: 18px; font-size: 13px; color: #b04a3a; }
</style>
</head>
<body>
<form method="post" action="${loginPath}">
  <h1>进入游戏服务器</h1>
  <input type="hidden" name="next" value="${escapeHtml(next)}" />
  <label>访问口令
    <input type="password" name="password" autocomplete="current-password" autofocus required />
  </label>
  <p role="alert">${escapeHtml(error)}</p>
  <button type="submit">进入</button>
</form>
</body>
</html>`;

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function safeNext(value: unknown) {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function secureRequest(request: IncomingMessage) {
  const forwarded = request.headers["x-forwarded-proto"];
  const protocol = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return protocol?.split(",")[0]?.trim() === "https";
}

export class AccessGuard {
  private readonly password?: string;
  private readonly token?: string;
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(password = process.env.ACCESS_PASSWORD?.trim()) {
    if (!password) return;
    this.password = password;
    const key = createHash("sha256")
      .update(`onlinebg-access:${password}`)
      .digest();
    this.token = createHmac("sha256", key)
      .update("server-access-token")
      .digest("hex");
  }

  get enabled() {
    return !!this.password;
  }

  allows(request: IncomingMessage): boolean {
    if (!this.token) return true;
    const token = this.readCookie(request);
    if (!token) return false;
    const expected = Buffer.from(this.token, "utf8");
    const actual = Buffer.from(token, "utf8");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  handle(request: IncomingMessage, response: ServerResponse): boolean {
    if (!this.enabled) return false;
    if (request.url === "/health") return false;
    if (this.allows(request)) return false;
    const url = new URL(request.url || "/", "http://localhost");
    if (url.pathname === loginPath && request.method === "POST")
      void this.login(request, response);
    else this.render(response, 200, "", safeNext(url.pathname + url.search));
    return true;
  }

  private async login(request: IncomingMessage, response: ServerResponse) {
    const client = request.socket.remoteAddress || "unknown";
    if (!this.attemptAllowed(client)) {
      this.render(response, 429, "尝试次数过多，请稍后重试。", "/");
      return;
    }
    const body = await readBody(request);
    const form = new URLSearchParams(body);
    const next = safeNext(form.get("next"));
    if (!this.matches(form.get("password") ?? "")) {
      this.render(response, 401, "访问口令不正确。", next);
      return;
    }
    response.setHeader(
      "Set-Cookie",
      `${cookieName}=${this.token}; Path=/; Max-Age=${cookieMaxAge}; HttpOnly; SameSite=Lax${
        secureRequest(request) ? "; Secure" : ""
      }`,
    );
    response.writeHead(303, { Location: next, "Cache-Control": "no-store" });
    response.end();
  }

  private matches(value: string) {
    const expected = Buffer.from(this.password ?? "", "utf8");
    const actual = Buffer.from(value, "utf8");
    if (actual.length !== expected.length) {
      timingSafeEqual(expected, expected);
      return false;
    }
    return timingSafeEqual(actual, expected);
  }

  private attemptAllowed(client: string) {
    const now = Date.now();
    const entry = this.attempts.get(client);
    if (!entry || entry.resetAt <= now) {
      this.attempts.set(client, { count: 1, resetAt: now + attemptWindowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= attemptLimit;
  }

  private render(
    response: ServerResponse,
    status: number,
    error: string,
    next: string,
  ) {
    response.writeHead(status, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
    });
    response.end(loginPage(error, next));
  }

  private readCookie(request: IncomingMessage) {
    for (const part of (request.headers.cookie ?? "").split(";")) {
      const [name, ...rest] = part.trim().split("=");
      if (name === cookieName) return rest.join("=");
    }
    return undefined;
  }
}

function readBody(request: IncomingMessage) {
  return new Promise<string>((resolve) => {
    const chunks: Buffer[] = [];
    let length = 0;
    request.on("data", (chunk: Buffer) => {
      length += chunk.length;
      if (length <= 2048) chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", () => resolve(""));
  });
}
