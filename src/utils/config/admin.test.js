import { beforeEach, describe, expect, it, vi } from "vitest";

const { fs, config } = vi.hoisted(() => ({
  fs: {
    readFile: vi.fn(),
    writeFile: vi.fn(),
    rename: vi.fn(),
    readdir: vi.fn(),
  },
  config: {
    CONF_DIR: "/conf",
    default: vi.fn(),
  },
}));

vi.mock("fs", () => ({
  promises: fs,
}));

vi.mock("utils/config/config", () => ({
  CONF_DIR: config.CONF_DIR,
  default: config.default,
}));

import {
  importBookmarksBatch,
  moveBookmark,
  moveService,
  readAllConfigs,
  readSettingsModel,
  reorderBookmarks,
  reorderServices,
  updateBookmark,
  updateService,
  writeAllConfigs,
  writeSettingsModel,
} from "./admin";

describe("utils/config/admin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Bookmarks", () => {
    it("updateBookmark preserves position when editing within the same group", async () => {
      const initialYaml = `
---
- Dev:
    - GitHub:
        - href: https://github.com
    - GitLab:
        - href: https://gitlab.com
    - Gitea:
        - href: https://gitea.io
`;
      fs.readFile.mockResolvedValue(initialYaml);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      // Edit GitLab (middle element at index 1)
      const updatedModel = await updateBookmark({
        oldGroup: "Dev",
        oldName: "GitLab",
        group: "Dev",
        name: "GitLab CE",
        href: "https://gitlab.example.com",
        abbr: "GL",
      });

      const devGroup = updatedModel.find((g) => g.name === "Dev");
      expect(devGroup).toBeDefined();
      expect(devGroup.bookmarks.map((b) => b.name)).toEqual(["GitHub", "GitLab CE", "Gitea"]);
      expect(devGroup.bookmarks[1]).toEqual({
        name: "GitLab CE",
        href: "https://gitlab.example.com",
        abbr: "GL",
      });
    });

    it("updateBookmark preserves position when editing the first element", async () => {
      const initialYaml = `
---
- Dev:
    - GitHub:
        - href: https://github.com
    - GitLab:
        - href: https://gitlab.com
`;
      fs.readFile.mockResolvedValue(initialYaml);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      const updatedModel = await updateBookmark({
        oldGroup: "Dev",
        oldName: "GitHub",
        group: "Dev",
        name: "GitHub Enterprise",
        href: "https://github.corp.com",
      });

      const devGroup = updatedModel.find((g) => g.name === "Dev");
      expect(devGroup.bookmarks.map((b) => b.name)).toEqual(["GitHub Enterprise", "GitLab"]);
    });

    it("updateBookmark moves to new group when group changed", async () => {
      const initialYaml = `
---
- Dev:
    - GitHub:
        - href: https://github.com
- Ops:
    - Grafana:
        - href: https://grafana.com
`;
      fs.readFile.mockResolvedValue(initialYaml);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      const updatedModel = await updateBookmark({
        oldGroup: "Dev",
        oldName: "GitHub",
        group: "Ops",
        name: "GitHub",
        href: "https://github.com",
      });

      const devGroup = updatedModel.find((g) => g.name === "Dev");
      const opsGroup = updatedModel.find((g) => g.name === "Ops");
      expect(devGroup.bookmarks).toHaveLength(0);
      expect(opsGroup.bookmarks.map((b) => b.name)).toEqual(["Grafana", "GitHub"]);
    });

    it("reorderBookmarks updates bookmark order within group", async () => {
      const initialYaml = `
---
- Dev:
    - GitHub:
        - href: https://github.com
    - GitLab:
        - href: https://gitlab.com
    - Gitea:
        - href: https://gitea.io
`;
      fs.readFile.mockResolvedValue(initialYaml);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      const updatedModel = await reorderBookmarks({
        group: "Dev",
        order: ["Gitea", "GitHub", "GitLab"],
      });

      const devGroup = updatedModel.find((g) => g.name === "Dev");
      expect(devGroup.bookmarks.map((b) => b.name)).toEqual(["Gitea", "GitHub", "GitLab"]);
    });
  });

  describe("Services", () => {
    it("updateService preserves position when editing within the same group", async () => {
      const initialYaml = `
---
- Media:
    - Plex:
        href: https://plex.tv
    - Jellyfin:
        href: https://jellyfin.org
    - Emby:
        href: https://emby.media
`;
      fs.readFile.mockResolvedValue(initialYaml);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      // Edit Jellyfin (middle element at index 1)
      const updatedModel = await updateService({
        oldGroup: "Media",
        oldName: "Jellyfin",
        group: "Media",
        name: "Jellyfin Server",
        href: "https://jellyfin.local:8096",
        icon: "jellyfin.png",
      });

      const mediaGroup = updatedModel.find((g) => g.name === "Media");
      expect(mediaGroup).toBeDefined();
      expect(mediaGroup.services.map((s) => s.name)).toEqual(["Plex", "Jellyfin Server", "Emby"]);
      expect(mediaGroup.services[1]).toEqual({
        name: "Jellyfin Server",
        href: "https://jellyfin.local:8096",
        icon: "jellyfin.png",
      });
    });

    it("updateService preserves position when editing the first element", async () => {
      const initialYaml = `
---
- Media:
    - Plex:
        href: https://plex.tv
    - Jellyfin:
        href: https://jellyfin.org
`;
      fs.readFile.mockResolvedValue(initialYaml);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      const updatedModel = await updateService({
        oldGroup: "Media",
        oldName: "Plex",
        group: "Media",
        name: "Plex Media Server",
        href: "https://plex.tv:32400",
      });

      const mediaGroup = updatedModel.find((g) => g.name === "Media");
      expect(mediaGroup.services.map((s) => s.name)).toEqual(["Plex Media Server", "Jellyfin"]);
    });

    it("updateService moves to new group when group changed", async () => {
      const initialYaml = `
---
- Media:
    - Plex:
        href: https://plex.tv
- Tools:
    - Portainer:
        href: https://portainer.io
`;
      fs.readFile.mockResolvedValue(initialYaml);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      const updatedModel = await updateService({
        oldGroup: "Media",
        oldName: "Plex",
        group: "Tools",
        name: "Plex",
        href: "https://plex.tv",
      });

      const mediaGroup = updatedModel.find((g) => g.name === "Media");
      const toolsGroup = updatedModel.find((g) => g.name === "Tools");
      expect(mediaGroup.services).toHaveLength(0);
      expect(toolsGroup.services.map((s) => s.name)).toEqual(["Portainer", "Plex"]);
    });

    it("reorderServices updates service order within group", async () => {
      const initialYaml = `
---
- Media:
    - Plex:
        href: https://plex.tv
    - Jellyfin:
        href: https://jellyfin.org
    - Emby:
        href: https://emby.media
`;
      fs.readFile.mockResolvedValue(initialYaml);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      const updatedModel = await reorderServices({
        group: "Media",
        order: ["Emby", "Plex", "Jellyfin"],
      });

      const mediaGroup = updatedModel.find((g) => g.name === "Media");
      expect(mediaGroup.services.map((s) => s.name)).toEqual(["Emby", "Plex", "Jellyfin"]);
    });
  });

  describe("importBookmarksBatch and asset backups", () => {
    it("appends imported bookmarks atomically and suffixes duplicate names", async () => {
      const initialYaml = `
---
- Dev:
    - GitHub:
        - href: https://github.com
`;
      fs.readFile.mockResolvedValue(initialYaml);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      const res = await importBookmarksBatch([
        { group: "Dev", name: "GitHub", href: "https://github.com/explore", abbr: "GH" },
        { group: "Media", name: "Jellyfin", href: "http://192.168.1.2:8096", abbr: "JF" },
      ]);

      expect(res.added).toBe(2);
      expect(res.model.find((g) => g.name === "Dev").bookmarks.map((b) => b.name)).toEqual(["GitHub", "GitHub (2)"]);
      expect(res.model.find((g) => g.name === "Media").bookmarks[0].name).toBe("Jellyfin");
      expect(fs.rename).toHaveBeenCalledTimes(1);
    });

    it("includes assets in backup when requested and restores them safely", async () => {
      fs.readdir.mockImplementation(async (dir) => {
        const d = String(dir).replace(/\\/g, "/");
        if (d === "/conf") return [{ name: "settings.yaml", isFile: () => true }];
        if (d.endsWith("/assets/icons")) return [{ name: "gh.png", isFile: () => true }];
        if (d.endsWith("/assets/wallpapers")) return [{ name: "bg.jpg", isFile: () => true }];
        return [];
      });
      fs.readFile.mockImplementation(async (file) => {
        const f = String(file).replace(/\\/g, "/");
        if (f.endsWith("settings.yaml")) return Buffer.from("title: Test\n");
        if (f.endsWith("gh.png")) return Buffer.from("icon-bytes");
        if (f.endsWith("bg.jpg")) return Buffer.from("wall-bytes");
        throw Object.assign(new Error("missing"), { code: "ENOENT" });
      });

      const withAssets = await readAllConfigs({ includeAssets: true });
      expect(Object.keys(withAssets.files).sort()).toEqual([
        "assets/icons/gh.png",
        "assets/wallpapers/bg.jpg",
        "settings.yaml",
      ]);

      const withoutAssets = await readAllConfigs({ includeAssets: false });
      expect(Object.keys(withoutAssets.files)).toEqual(["settings.yaml"]);

      fs.mkdir = vi.fn().mockResolvedValue();
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();
      const restored = await writeAllConfigs({
        files: {
          "settings.yaml": { content: "title: Restored\n", encoding: "utf8" },
          "assets/icons/gh.png": { content: Buffer.from("icon-bytes").toString("base64"), encoding: "base64" },
          "assets/icons/../evil.png": { content: "bad", encoding: "utf8" },
          "assets/other/nope.png": { content: "bad", encoding: "utf8" },
        },
      });
      expect(restored.written).toEqual(["settings.yaml", "assets/icons/gh.png"]);
    });

    it("moves bookmarks and services between groups while preserving raw fields", async () => {
      fs.readFile.mockResolvedValue(`
---
- Dev:
    - GitHub:
        - href: https://github.com
          description: code
- Ops:
    - Grafana:
        - href: https://grafana.com
`);
      fs.writeFile.mockResolvedValue();
      fs.rename.mockResolvedValue();

      const bmModel = await moveBookmark({ oldGroup: "Dev", name: "GitHub", targetGroup: "Ops" });
      expect(bmModel.find((g) => g.name === "Dev").bookmarks).toHaveLength(0);
      expect(bmModel.find((g) => g.name === "Ops").bookmarks[1]).toEqual({
        name: "GitHub",
        href: "https://github.com",
        description: "code",
      });

      fs.readFile.mockResolvedValue(`
---
- GroupA:
    - NAS:
        href: http://192.168.1.2
        ping: "{{HOMEPAGE_VAR_NAS_PING}}"
        widget:
          type: customapi
          url: http://192.168.1.2/api
        options:
          - cpu
- GroupB: []
`);
      const svcModel = await moveService({ oldGroup: "GroupA", name: "NAS", targetGroup: "GroupB" });
      expect(svcModel.find((g) => g.name === "GroupA").services).toHaveLength(0);
      expect(svcModel.find((g) => g.name === "GroupB").services[0]).toEqual({
        name: "NAS",
        href: "http://192.168.1.2",
        ping: "{{HOMEPAGE_VAR_NAS_PING}}",
        widget: { type: "customapi", url: "http://192.168.1.2/api" },
        options: ["cpu"],
      });
    });

    it("round-trips serviceCardStyle and per-group layout.cardStyle in settings", async () => {
      let savedYaml = "";
      fs.readFile.mockImplementation(async () => savedYaml || "---\ntitle: Demo\n");
      fs.writeFile.mockImplementation(async (target, content) => {
        if (String(target).endsWith(".tmp")) savedYaml = content;
      });
      fs.rename.mockResolvedValue();

      await writeSettingsModel({
        title: "Demo",
        serviceCardStyle: "icon-top",
        layout: {
          AI: { style: "row", columns: 12, cardStyle: "icon-top" },
          Monitor: { style: "row", columns: 5, cardStyle: "default" },
        },
      });

      const reloaded = await readSettingsModel();
      expect(reloaded.serviceCardStyle).toBe("icon-top");
      expect(reloaded.layout.AI.cardStyle).toBe("icon-top");
      expect(reloaded.layout.AI.columns).toBe(12);
      expect(reloaded.layout.Monitor.cardStyle).toBe("default");
    });
  });
});
