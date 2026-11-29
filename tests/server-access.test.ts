import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { AccessGuard } from "../src/server/access";

const servers: ReturnType<typeof createServer>[] = [];

async function start(password?: string) {
  const guard = new AccessGuard(password);
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    if (guard.handle(request, response)) return;
    response.writeHead(200, { "Content-Type": "text/plain" });
    response.end("app");
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("missing address");
  return { guard, base: `http://127.0.0.1:${address.port}` };
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) => new Promise<void>((resolve) => server.close(() => resolve())),
    ),
  );
});

describe("server access guard", () => {
  it("lets every request through when no password is configured", async () => {
    const { base } = await start();
    const response = await fetch(`${base}/`);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("app");
  });

  it("asks for the password and keeps the invite link", async () => {
    const { base } = await start("secret");
    const page = await fetch(`${base}/?room=abc`);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('action="/access"');
    expect(html).toContain('name="next" value="/?room=abc"');
    expect(await (await fetch(`${base}/health`)).text()).toBe("app");
  });

  it("issues an http-only session cookie after the correct password", async () => {
    const { base } = await start("secret");
    const denied = await fetch(`${base}/access`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password: "wrong", next: "/" }),
      redirect: "manual",
    });
    expect(denied.status).toBe(401);
    const granted = await fetch(`${base}/access`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password: "secret", next: "/?room=abc" }),
      redirect: "manual",
    });
    expect(granted.status).toBe(303);
    expect(granted.headers.get("location")).toBe("/?room=abc");
    const cookie = granted.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    const session = cookie.split(";")[0]!;
    const allowed = await fetch(`${base}/`, { headers: { Cookie: session } });
    expect(await allowed.text()).toBe("app");
    expect(granted.headers.get("set-cookie")).not.toContain("Secure");
  });

  it("marks the cookie secure behind an https proxy and rejects bad next links", async () => {
    const { base } = await start("secret");
    const granted = await fetch(`${base}/access`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "x-forwarded-proto": "https",
      },
      body: new URLSearchParams({ password: "secret", next: "//evil.example" }),
      redirect: "manual",
    });
    expect(granted.status).toBe(303);
    expect(granted.headers.get("location")).toBe("/");
    expect(granted.headers.get("set-cookie")).toContain("; Secure");
  });

  it("throttles repeated password attempts", async () => {
    const { base } = await start("secret");
    for (let attempt = 0; attempt < 10; attempt++) {
      const response = await fetch(`${base}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ password: `bad-${attempt}`, next: "/" }),
        redirect: "manual",
      });
      expect(response.status).toBe(401);
    }
    const limited = await fetch(`${base}/access`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password: "secret", next: "/" }),
      redirect: "manual",
    });
    expect(limited.status).toBe(429);
  });

  it("checks websocket cookies against the same session token", async () => {
    const { guard, base } = await start("secret");
    expect(guard.enabled).toBe(true);
    expect(guard.allows({ headers: {} } as IncomingMessage)).toBe(false);
    const login = await fetch(`${base}/access`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password: "secret", next: "/" }),
      redirect: "manual",
    });
    const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0]!;
    expect(
      guard.allows({ headers: { cookie } } as unknown as IncomingMessage),
    ).toBe(true);
    expect(
      guard.allows({
        headers: { cookie: cookie.replace(/.$/, "0") },
      } as unknown as IncomingMessage),
    ).toBe(false);
  });
});
