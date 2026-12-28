import { configSchema } from "../src/domain/protocol";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("../src/client/diagnostics", () => ({ recordClientLog: vi.fn() }));
import { NetworkConnection } from "../src/client/connection";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("retries a connection which never receives its authoritative snapshot and cancels deadlines on close", () => {
  vi.useFakeTimers();
  const instances: Socket[] = [];
  class Socket {
    static OPEN = 1;
    static CONNECTING = 0;
    readyState = 0;
    onclose?: (event: { code: number }) => void;
    close = vi.fn(() => {
      this.readyState = 3;
      this.onclose?.({ code: 1006 });
    });
    constructor(_url: URL) {
      instances.push(this);
    }
  }
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), { hidden: false }),
  );
  const statuses: string[] = [];
  const connection = new NetworkConnection(
    "https://example.test",
    {
      type: "create",
      name: "test",
      config: configSchema.parse({
        kind: "uno",
        humans: 2,
        ai: [],
        team: false,
        training: false,
      }),
    },
    () => {},
    (s) => statuses.push(s),
  );
  vi.advanceTimersByTime(15000);
  expect(instances[0].close).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1000);
  expect(instances).toHaveLength(2);
  connection.close();
  vi.advanceTimersByTime(60000);
  expect(instances).toHaveLength(2);
  expect(statuses).toContain("同步超时，正在重新连接");
});

it("满房拒绝首次入座后停止自动重试，留给好友重新选择旁观", () => {
  vi.useFakeTimers();
  const sockets: Socket[] = [];
  class Socket {
    onmessage?: (event: { data: string }) => void;
    close = vi.fn();
    constructor() {
      sockets.push(this);
    }
  }
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("localStorage", { getItem: () => null });
  const receive = vi.fn();
  const status = vi.fn();
  new NetworkConnection(
    "https://example.test",
    { type: "join", name: "青山", room: "friends" },
    receive,
    status,
  );
  const error = { type: "error", message: "真人席位已满" };
  sockets[0].onmessage?.({ data: JSON.stringify(error) });
  expect(receive).toHaveBeenCalledWith(error);
  expect(status).toHaveBeenLastCalledWith("未加入房间");
  expect(sockets[0].close).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(30000);
  expect(sockets).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);
});
