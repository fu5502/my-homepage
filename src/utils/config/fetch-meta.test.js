import { beforeEach, describe, expect, it, vi } from "vitest";

const { admin, assets } = vi.hoisted(() => ({
  admin: {
    readBookmarksModel: vi.fn(),
    readServicesModel: vi.fn(),
  },
  assets: {
    MAX_ASSET_BYTES: { icons: 2 * 1024 * 1024, wallpapers: 15 * 1024 * 1024 },
    saveAsset: vi.fn(),
  },
}));

vi.mock("utils/config/admin", () => admin);
vi.mock("utils/config/assets", () => assets);

import { extractHtmlMeta, findDuplicateUrls, normalizeUrlForDedup, suggestAbbr, validateFetchUrl } from "./fetch-meta";

describe("utils/config/fetch-meta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    admin.readBookmarksModel.mockResolvedValue([]);
    admin.readServicesModel.mockResolvedValue([]);
  });

  it("allows public and LAN http/https URLs while blocking non-http and cloud metadata hosts", () => {
    expect(validateFetchUrl("https://github.com/").hostname).toBe("github.com");
    expect(validateFetchUrl("http://192.168.1.100:5666/").hostname).toBe("192.168.1.100");
    expect(validateFetchUrl("http://10.0.0.5:8080/").hostname).toBe("10.0.0.5");

    expect(() => validateFetchUrl("file:///etc/passwd")).toThrow();
    expect(() => validateFetchUrl("javascript:alert(1)")).toThrow();
    expect(() => validateFetchUrl("http://169.254.169.254/latest/meta-data/")).toThrow();
    expect(() => validateFetchUrl("http://metadata.google.internal/computeMetadata/v1/")).toThrow();
    expect(() => validateFetchUrl("http://[fe80::1]/")).toThrow();
  });

  it("normalizes URLs for duplicate comparison", () => {
    expect(normalizeUrlForDedup("HTTPS://GitHub.com:443/")).toBe("https://github.com");
    expect(normalizeUrlForDedup("http://nas.local:80/panel/")).toBe("http://nas.local/panel");
    expect(normalizeUrlForDedup("http://nas.local:5000/app#top")).toBe("http://nas.local:5000/app");
  });

  it("extracts HTML title, description, icons, and abbr", () => {
    const html = `
      <html><head>
        <title>My Lab &amp; NAS</title>
        <meta name="description" content="Private homelab &quot;dashboard&quot;" />
        <link rel="apple-touch-icon" href="/apple-icon.png" />
        <link rel="icon" href="assets/fav.svg" />
      </head></html>
    `;
    const meta = extractHtmlMeta(html, "https://lab.example.com/home");
    expect(meta.title).toBe("My Lab & NAS");
    expect(meta.description).toBe('Private homelab "dashboard"');
    expect(meta.abbr).toBe("ML");
    expect(meta.icons.map((i) => i.url)).toEqual([
      "https://lab.example.com/apple-icon.png",
      "https://lab.example.com/assets/fav.svg",
      "https://lab.example.com/favicon.ico",
    ]);
  });

  it("generates sensible abbreviations", () => {
    expect(suggestAbbr("Home Assistant", "http://ha.local")).toBe("HA");
    expect(suggestAbbr("GitHub", "https://github.com")).toBe("GI");
    expect(suggestAbbr("飞牛私有云", "http://192.168.1.2")).toBe("飞牛");
  });

  it("detects duplicate URLs across bookmarks and services", async () => {
    admin.readBookmarksModel.mockResolvedValue([
      { name: "Dev", bookmarks: [{ name: "GitHub", href: "https://github.com/" }] },
    ]);
    admin.readServicesModel.mockResolvedValue([
      { name: "NAS", services: [{ name: "FnOS", href: "http://192.168.1.2:5666" }] },
    ]);

    expect(await findDuplicateUrls("https://GITHUB.com:443")).toEqual([
      { kind: "bookmark", group: "Dev", name: "GitHub", href: "https://github.com/" },
    ]);
    expect(await findDuplicateUrls("http://192.168.1.2:5666/")).toEqual([
      { kind: "service", group: "NAS", name: "FnOS", href: "http://192.168.1.2:5666" },
    ]);
  });
});
