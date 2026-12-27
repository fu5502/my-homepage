import { beforeEach, describe, expect, it, vi } from "vitest";

const { admin, fetchMeta } = vi.hoisted(() => ({
  admin: {
    readBookmarksModel: vi.fn(),
    readServicesModel: vi.fn(),
    readSettingsModel: vi.fn(),
    writeBookmarksModel: vi.fn(),
    writeServicesModel: vi.fn(),
    writeSettingsModel: vi.fn(),
  },
  fetchMeta: {
    downloadRemoteAsset: vi.fn(),
  },
}));

vi.mock("utils/config/admin", () => admin);
vi.mock("utils/config/fetch-meta", () => fetchMeta);

import { isLocalIcon, localizeAllIcons, resolveRemoteIconUrl } from "./localize-icons";

describe("utils/config/localize-icons", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    admin.readBookmarksModel.mockResolvedValue([]);
    admin.readServicesModel.mockResolvedValue([]);
    admin.readSettingsModel.mockResolvedValue({});
    admin.writeBookmarksModel.mockResolvedValue();
    admin.writeServicesModel.mockResolvedValue();
    admin.writeSettingsModel.mockResolvedValue();
  });

  it("identifies local icons and resolves remote icon shortcuts", () => {
    expect(isLocalIcon("/api/assets/icons/gh.png")).toBe(true);
    expect(isLocalIcon("/icons/local.png")).toBe(true);
    expect(isLocalIcon("data:image/png;base64,abc")).toBe(true);
    expect(isLocalIcon("https://example.com/a.png")).toBe(false);

    expect(resolveRemoteIconUrl("/api/assets/icons/gh.png")).toBeNull();
    expect(resolveRemoteIconUrl("https://cdn.example.com/logo.png")).toBe("https://cdn.example.com/logo.png");
    expect(resolveRemoteIconUrl("sh-docker.svg")).toBe("https://cdn.jsdelivr.net/gh/selfhst/icons@main/svg/docker.svg");
    expect(resolveRemoteIconUrl("sh-plex")).toBe("https://cdn.jsdelivr.net/gh/selfhst/icons@main/png/plex.png");
    expect(resolveRemoteIconUrl("mdi-home-#ff0000")).toBe("https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/home.svg");
    expect(resolveRemoteIconUrl("si-github")).toBe("https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/github.svg");
    expect(resolveRemoteIconUrl("jellyfin.webp")).toBe(
      "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/webp/jellyfin.webp",
    );
  });

  it("deduplicates shared remote URLs, preserves failed entries, and writes only changed files", async () => {
    admin.readBookmarksModel.mockResolvedValue([
      {
        name: "Dev",
        bookmarks: [
          { name: "GitHub", href: "https://github.com", icon: "https://cdn.example.com/gh.png" },
          { name: "Already", href: "https://local.test", icon: "/api/assets/icons/keep.png" },
        ],
      },
    ]);
    admin.readServicesModel.mockResolvedValue([
      {
        name: "Tools",
        services: [
          { name: "GitHub Mirror", href: "https://gh.local", icon: "https://cdn.example.com/gh.png" },
          { name: "Broken", href: "https://broken.local", icon: "https://bad.example.com/404.png" },
        ],
      },
    ]);
    admin.readSettingsModel.mockResolvedValue({
      favicon: "/api/assets/icons/fav.ico",
    });

    fetchMeta.downloadRemoteAsset.mockImplementation(async (url) => {
      if (url.includes("gh.png")) return { url: "/api/assets/icons/gh-abcd.png" };
      throw new Error("HTTP 404");
    });

    const report = await localizeAllIcons({ concurrency: 2 });

    expect(fetchMeta.downloadRemoteAsset).toHaveBeenCalledTimes(2);
    expect(report.totalIcons).toBe(5);
    expect(report.alreadyLocal).toBe(2);
    expect(report.uniqueRemote).toBe(2);
    expect(report.downloadedCount).toBe(1);
    expect(report.updatedRefs).toBe(2);
    expect(report.changedFiles).toEqual(["bookmarks.yaml", "services.yaml"]);
    expect(report.failed).toHaveLength(1);
    expect(report.failed[0]).toMatchObject({ source: "服务: Tools / Broken", reason: "HTTP 404" });

    expect(admin.writeBookmarksModel).toHaveBeenCalledTimes(1);
    expect(admin.writeServicesModel).toHaveBeenCalledTimes(1);
    expect(admin.writeSettingsModel).not.toHaveBeenCalled();

    const savedServices = admin.writeServicesModel.mock.calls[0][0];
    expect(savedServices[0].services[0].icon).toBe("/api/assets/icons/gh-abcd.png");
    expect(savedServices[0].services[1].icon).toBe("https://bad.example.com/404.png");
  });
});
