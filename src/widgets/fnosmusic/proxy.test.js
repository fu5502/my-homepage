import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { httpProxy, getServiceWidget, logger } = vi.hoisted(() => ({
  httpProxy: vi.fn(),
  getServiceWidget: vi.fn(),
  logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("utils/logger", () => ({
  default: () => logger,
}));
vi.mock("utils/config/service-helpers", () => ({
  default: getServiceWidget,
}));
vi.mock("utils/proxy/http", () => ({
  httpProxy,
}));

import fnosmusicProxyHandler, { clearFnosmusicCache } from "./proxy";

const mockJson = (payload) => [200, "application/json", Buffer.from(JSON.stringify(payload))];

describe("widgets/fnosmusic/proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearFnosmusicCache();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns 400 for missing service or group", async () => {
    const req = { query: { group: "", service: "" } };
    const res = createMockRes();

    await fnosmusicProxyHandler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: "Invalid proxy service type" });
  });

  it("returns 400 for missing widget or key", async () => {
    getServiceWidget.mockResolvedValueOnce(null);
    const req = { query: { group: "g", service: "s" } };
    const res = createMockRes();

    await fnosmusicProxyHandler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: "Invalid proxy service type" });

    getServiceWidget.mockResolvedValueOnce({ type: "fnosmusic", url: "http://nas" });
    const res2 = createMockRes();
    await fnosmusicProxyHandler(req, res2);
    expect(res2.statusCode).toBe(400);
    expect(res2.body).toEqual({ error: "Missing widget key" });
  });

  it("fetches stats and play history successfully when helper is offline", async () => {
    getServiceWidget.mockResolvedValue({
      type: "fnosmusic",
      url: "http://192.168.99.147:5666",
      key: "test-token",
    });

    httpProxy
      .mockRejectedValueOnce(new Error("helper offline"))
      .mockResolvedValueOnce(mockJson({ code: 0, msg: "", data: { total: 4454 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, msg: "", data: { total: 313 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, msg: "", data: { total: 242 } }))
      .mockResolvedValueOnce(
        mockJson({
          code: 0,
          msg: "",
          data: {
            list: [
              {
                guid: "test-guid",
                title: "惩罚",
                artists: [{ name: "阿杜" }],
                album: { name: "坚持到底" },
                duration: 224938,
                updatedAt: 1788247992,
              },
            ],
          },
        }),
      );

    const req = { query: { group: "media", service: "fnos_music" } };
    const res = createMockRes();

    await fnosmusicProxyHandler(req, res);

    expect(httpProxy).toHaveBeenCalledTimes(5);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      stats: {
        songs: 4454,
        albums: 313,
        artists: 242,
      },
      nowPlaying: {
        title: "惩罚",
        artist: "阿杜",
        album: "坚持到底",
        duration: 224938,
      },
    });
  });

  it("hides nowPlaying and skips play-history when playback has ended", async () => {
    getServiceWidget.mockResolvedValue({
      type: "fnosmusic",
      url: "http://192.168.99.147:5666",
      key: "test-token",
    });

    httpProxy
      .mockResolvedValueOnce(
        mockJson({
          code: 0,
          data: {
            title: "已播完的歌",
            artist: "周杰伦",
            album: "专辑",
            duration: 200000,
            isPlaying: false,
          },
        }),
      )
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 10 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 2 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 1 } }));

    const req = { query: { group: "media", service: "fnos_music" } };
    const res = createMockRes();

    await fnosmusicProxyHandler(req, res);

    expect(httpProxy).toHaveBeenCalledTimes(4);
    expect(res.statusCode).toBe(200);
    expect(res.body.stats).toEqual({ songs: 10, albums: 2, artists: 1 });
    expect(res.body.nowPlaying).toBeNull();
  });

  it("retries transient 500 error with Connection: close and succeeds", async () => {
    vi.useFakeTimers();
    getServiceWidget.mockResolvedValue({
      type: "fnosmusic",
      url: "http://192.168.99.147:5666",
      key: "test-token",
    });

    httpProxy
      .mockResolvedValueOnce(
        mockJson({
          code: 0,
          data: { title: "Song", artist: "Artist", album: "Album", duration: 180000, isPlaying: true },
        }),
      )
      .mockResolvedValueOnce([500, "application/json", Buffer.from(JSON.stringify({ error: { message: "hang up" } }))])
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 50 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 10 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 5 } }));

    const req = { query: { group: "media", service: "fnos_music" } };
    const res = createMockRes();

    const handlerPromise = fnosmusicProxyHandler(req, res);
    await vi.advanceTimersByTimeAsync(1000);
    await handlerPromise;

    expect(res.statusCode).toBe(200);
    expect(res.body.stats).toEqual({ songs: 50, albums: 10, artists: 5 });
    expect(httpProxy.mock.calls[2][1].headers.Connection).toBe("close");
  });

  it("serves stats from fresh cache on subsequent polls", async () => {
    getServiceWidget.mockResolvedValue({
      type: "fnosmusic",
      url: "http://192.168.99.147:5666",
      key: "test-token",
    });

    httpProxy
      .mockResolvedValueOnce(mockJson({ code: 0, data: { isPlaying: false } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 100 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 20 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 10 } }));

    const req = { query: { group: "media", service: "fnos_music" } };
    const res1 = createMockRes();
    await fnosmusicProxyHandler(req, res1);
    expect(res1.statusCode).toBe(200);

    httpProxy.mockClear();
    httpProxy.mockResolvedValueOnce(mockJson({ code: 0, data: { isPlaying: false } }));

    const res2 = createMockRes();
    await fnosmusicProxyHandler(req, res2);

    expect(httpProxy).toHaveBeenCalledTimes(1);
    expect(res2.statusCode).toBe(200);
    expect(res2.body.stats).toEqual({ songs: 100, albums: 20, artists: 10 });
  });

  it("falls back to stale stats cache when upstream returns 500 after fresh TTL", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);

    getServiceWidget.mockResolvedValue({
      type: "fnosmusic",
      url: "http://192.168.99.147:5666",
      key: "test-token",
    });

    httpProxy
      .mockResolvedValueOnce(mockJson({ code: 0, data: { isPlaying: false } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 100 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 20 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 10 } }));

    const req = { query: { group: "media", service: "fnos_music" } };
    const res1 = createMockRes();
    await fnosmusicProxyHandler(req, res1);
    expect(res1.statusCode).toBe(200);

    await vi.advanceTimersByTimeAsync(65 * 1000);
    httpProxy.mockReset();

    httpProxy
      .mockResolvedValueOnce(mockJson({ code: 0, data: { isPlaying: false } }))
      .mockResolvedValue([500, "application/json", Buffer.from("")]);

    const res2 = createMockRes();
    const handlerPromise = fnosmusicProxyHandler(req, res2);
    await vi.advanceTimersByTimeAsync(10 * 1000);
    await handlerPromise;

    expect(res2.statusCode).toBe(200);
    expect(res2.body.stats).toEqual({ songs: 100, albums: 20, artists: 10 });
  });

  it("fails fast without retrying and clears cache on 401 auth error", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);

    getServiceWidget.mockResolvedValue({
      type: "fnosmusic",
      url: "http://192.168.99.147:5666",
      key: "test-token",
    });

    httpProxy
      .mockResolvedValueOnce(mockJson({ code: 0, data: { isPlaying: false } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 100 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 20 } }))
      .mockResolvedValueOnce(mockJson({ code: 0, data: { total: 10 } }));

    const req = { query: { group: "media", service: "fnos_music" } };
    await fnosmusicProxyHandler(req, createMockRes());

    await vi.advanceTimersByTimeAsync(65 * 1000);
    httpProxy.mockReset();

    httpProxy
      .mockResolvedValueOnce(mockJson({ code: 0, data: { isPlaying: false } }))
      .mockResolvedValueOnce([401, "application/json", Buffer.from("")]);

    const res2 = createMockRes();
    await fnosmusicProxyHandler(req, res2);

    expect(httpProxy).toHaveBeenCalledTimes(2);
    expect(res2.statusCode).toBe(500);
    expect(res2.body).toEqual({ error: { message: "fnOS Music API HTTP error: 401" } });
  });
});
