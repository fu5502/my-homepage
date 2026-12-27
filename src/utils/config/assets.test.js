import { beforeEach, describe, expect, it, vi } from "vitest";

const { fs, admin, config } = vi.hoisted(() => ({
  fs: {
    readdir: vi.fn(),
    stat: vi.fn(),
    mkdir: vi.fn(),
    writeFile: vi.fn(),
    rename: vi.fn(),
    unlink: vi.fn(),
    readFile: vi.fn(),
  },
  admin: {
    readBookmarksModel: vi.fn(),
    readServicesModel: vi.fn(),
    readSettingsModel: vi.fn(),
  },
  config: {
    CONF_DIR: "/conf",
  },
}));

vi.mock("fs", () => ({
  promises: fs,
}));

vi.mock("utils/config/admin", () => admin);
vi.mock("utils/config/config", () => config);

import {
  AssetInUseError,
  buildSafeAssetFilename,
  cleanupUnusedAssets,
  collectAssetReferences,
  deleteAsset,
  readAssetFile,
  sanitizeSvg,
  saveAsset,
  validateAssetFilename,
  validateCategory,
} from "./assets";

describe("utils/config/assets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    admin.readBookmarksModel.mockResolvedValue([]);
    admin.readServicesModel.mockResolvedValue([]);
    admin.readSettingsModel.mockResolvedValue({});
  });

  it("validates category and safe filenames while rejecting traversal and unsupported extensions", () => {
    expect(validateCategory("icons")).toBe("icons");
    expect(validateCategory("wallpapers")).toBe("wallpapers");
    expect(() => validateCategory("scripts")).toThrow();

    expect(validateAssetFilename("github-1234.png")).toBe("github-1234.png");
    expect(() => validateAssetFilename("../secret.png")).toThrow();
    expect(() => validateAssetFilename(".hidden.png")).toThrow();
    expect(() => validateAssetFilename("sub/icon.png")).toThrow();
    expect(() => validateAssetFilename("evil.js")).toThrow();
  });

  it("sanitizes dangerous SVG scripts, foreignObject, events, and javascript URIs", () => {
    const dirty = `<svg onload="alert(1)"><script>alert(2)</script><foreignObject><div>x</div></foreignObject><a href="javascript:alert(3)"><circle onclick='x()' /></a></svg>`;
    const clean = sanitizeSvg(dirty);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("<foreignObject");
    expect(clean).not.toContain("onload");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("<circle");
  });

  it("builds safe filenames from arbitrary input", () => {
    const name = buildSafeAssetFilename("My Icon!!.PNG");
    expect(name).toMatch(/^my-icon-[0-9a-f]{8}\.png$/);
  });

  it("collects references across bookmarks, services, wallpaper, favicon, and layout icons", async () => {
    admin.readBookmarksModel.mockResolvedValue([
      { name: "Dev", bookmarks: [{ name: "GitHub", icon: "/api/assets/icons/gh.png" }] },
    ]);
    admin.readServicesModel.mockResolvedValue([
      { name: "NAS", services: [{ name: "FnOS", icon: "/api/assets/icons/fnos.webp" }] },
    ]);
    admin.readSettingsModel.mockResolvedValue({
      background: { image: "/api/assets/wallpapers/hero.jpg" },
      favicon: "/api/assets/icons/fav.ico",
      layout: { Dev: { icon: "/api/assets/icons/gh.png" } },
    });

    const refs = await collectAssetReferences();
    expect(refs.get("/api/assets/icons/gh.png")).toEqual(["书签: Dev / GitHub", "分组图标: Dev"]);
    expect(refs.get("/api/assets/icons/fnos.webp")).toEqual(["服务: NAS / FnOS"]);
    expect(refs.get("/api/assets/wallpapers/hero.jpg")).toEqual(["全局背景壁纸"]);
    expect(refs.get("/api/assets/icons/fav.ico")).toEqual(["站点图标 (favicon)"]);
  });

  it("saves sanitized SVG assets atomically and enforces size limit", async () => {
    fs.mkdir.mockResolvedValue();
    fs.writeFile.mockResolvedValue();
    fs.rename.mockResolvedValue();

    const res = await saveAsset("icons", {
      filename: "logo.svg",
      buffer: Buffer.from('<svg><script>bad()</script><rect width="1" height="1"/></svg>'),
      mimeType: "image/svg+xml",
    });

    expect(res.url).toMatch(/^\/api\/assets\/icons\/logo-[0-9a-f]{8}\.svg$/);
    const writtenContent = fs.writeFile.mock.calls[0][1].toString("utf8");
    expect(writtenContent).not.toContain("<script");
    expect(fs.rename).toHaveBeenCalledTimes(1);

    await expect(
      saveAsset("icons", {
        filename: "big.png",
        buffer: Buffer.alloc(2 * 1024 * 1024 + 10),
        mimeType: "image/png",
      }),
    ).rejects.toThrow(/上限为 2MB/);
  });

  it("prevents deleting an in-use asset and cleans only unused assets", async () => {
    admin.readBookmarksModel.mockResolvedValue([
      { name: "Dev", bookmarks: [{ name: "GitHub", icon: "/api/assets/icons/used.png" }] },
    ]);

    await expect(deleteAsset("icons", "used.png")).rejects.toBeInstanceOf(AssetInUseError);
    expect(fs.unlink).not.toHaveBeenCalled();

    fs.readdir.mockResolvedValue([
      { name: "used.png", isFile: () => true },
      { name: "unused.png", isFile: () => true },
    ]);
    fs.stat.mockResolvedValue({ size: 128, mtime: new Date("2026-01-01T00:00:00Z") });
    fs.unlink.mockResolvedValue();

    const result = await cleanupUnusedAssets("icons");
    expect(result).toEqual({ deleted: ["unused.png"], skippedInUse: 1 });
    expect(fs.unlink).toHaveBeenCalledTimes(1);
  });

  it("returns null when reading a missing asset file", async () => {
    const err = new Error("missing");
    err.code = "ENOENT";
    fs.readFile.mockRejectedValue(err);
    await expect(readAssetFile("wallpapers", "missing.jpg")).resolves.toBeNull();
  });
});
