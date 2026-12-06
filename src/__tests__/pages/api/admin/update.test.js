import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

import handler from "pages/api/admin/update";

const ENV_KEYS = [
  "WATCHTOWER_HTTP_API_URL",
  "WATCHTOWER_HTTP_API_TOKEN",
  "HOMEPAGE_UPDATE_REPO",
  "HOMEPAGE_UPDATE_BRANCH",
  "NEXT_PUBLIC_VERSION",
  "NEXT_PUBLIC_REVISION",
  "NEXT_PUBLIC_BUILDTIME",
];

describe("pages/api/admin/update", () => {
  const savedEnv = {};

  beforeEach(() => {
    ENV_KEYS.forEach((k) => {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    ENV_KEYS.forEach((k) => {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    });
    vi.unstubAllGlobals();
  });

  it("returns hasUpdate=true and enabled=true on GET when remote commit differs without leaking token", async () => {
    process.env.WATCHTOWER_HTTP_API_TOKEN = "super-secret-token";
    process.env.NEXT_PUBLIC_VERSION = "1.0.0";
    process.env.NEXT_PUBLIC_REVISION = "1111111aaaaaaa";
    process.env.NEXT_PUBLIC_BUILDTIME = "2026-12-06T00:00:00Z";

    const mockFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        sha: "2222222bbbbbbb3333333ccccccc4444444ddddd",
        html_url: "https://github.com/fu5502/my-homepage/commit/2222222",
        commit: {
          message: "feat: new update\n\ndetails",
          committer: { date: "2026-12-06T08:00:00Z" },
        },
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const req = { method: "GET" };
    const res = createMockRes();

    await handler(req, res);

    expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.body).toEqual({
      enabled: true,
      repo: "fu5502/my-homepage",
      branch: "main",
      current: {
        version: "1.0.0",
        revision: "1111111aaaaaaa",
        shortRevision: "1111111",
        buildTime: "2026-12-06T00:00:00Z",
      },
      latest: {
        revision: "2222222bbbbbbb3333333ccccccc4444444ddddd",
        shortRevision: "2222222",
        message: "feat: new update",
        date: "2026-12-06T08:00:00Z",
        url: "https://github.com/fu5502/my-homepage/commit/2222222",
      },
      hasUpdate: true,
      checkError: null,
    });
    expect(JSON.stringify(res.body)).not.toContain("super-secret-token");
  });

  it("returns hasUpdate=false on GET when local revision matches remote commit", async () => {
    process.env.NEXT_PUBLIC_REVISION = "abcdef1234567";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          sha: "abcdef1234567890abcdef1234567890abcdef12",
          html_url: "https://github.com/fu5502/my-homepage/commit/abcdef1",
          commit: {
            message: "chore: same version",
            author: { date: "2026-12-06T08:00:00Z" },
          },
        }),
      }),
    );

    const req = { method: "GET" };
    const res = createMockRes();

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.body.enabled).toBe(false);
    expect(res.body.hasUpdate).toBe(false);
    expect(res.body.checkError).toBeNull();
  });

  it("still returns 200 with checkError on GET when GitHub API request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("network timeout")));

    const req = { method: "GET" };
    const res = createMockRes();

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.body.latest).toBeNull();
    expect(res.body.hasUpdate).toBeNull();
    expect(res.body.checkError).toContain("network timeout");
  });

  it("returns 400 on POST when WATCHTOWER_HTTP_API_TOKEN is missing", async () => {
    const req = { method: "POST" };
    const res = createMockRes();

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.body.error).toContain("WATCHTOWER_HTTP_API_TOKEN");
  });

  it("calls Watchtower /v1/update with Bearer token on POST and returns 200 when up to date", async () => {
    process.env.WATCHTOWER_HTTP_API_URL = "http://watchtower:8080/";
    process.env.WATCHTOWER_HTTP_API_TOKEN = "my-token-123";

    const mockFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
    });
    vi.stubGlobal("fetch", mockFetch);

    const req = { method: "POST" };
    const res = createMockRes();

    await handler(req, res);

    expect(mockFetch).toHaveBeenCalledWith(
      "http://watchtower:8080/v1/update",
      expect.objectContaining({
        method: "POST",
        headers: { Authorization: "Bearer my-token-123" },
      }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.body).toEqual({
      triggered: true,
      restarted: false,
      message: "Watchtower 检查完成，当前镜像已是最新，无需重启",
    });
  });

  it("returns 502 on POST when Watchtower rejects token with 401", async () => {
    process.env.WATCHTOWER_HTTP_API_TOKEN = "wrong-token";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: false, status: 401 }));

    const req = { method: "POST" };
    const res = createMockRes();

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.body.error).toContain("Token");
  });

  it("returns 502 on POST when Watchtower is unreachable", async () => {
    process.env.WATCHTOWER_HTTP_API_TOKEN = "my-token-123";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("connect ECONNREFUSED")));

    const req = { method: "POST" };
    const res = createMockRes();

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.body.error).toContain("无法连接到 Watchtower");
  });

  it("returns 405 for unsupported HTTP methods", async () => {
    const req = { method: "DELETE" };
    const res = createMockRes();

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(405);
    expect(res.body).toEqual({ error: "Method not allowed" });
  });
});
