import {
  readBookmarksModel,
  readServicesModel,
  readSettingsModel,
  writeBookmarksModel,
  writeServicesModel,
  writeSettingsModel,
} from "utils/config/admin";
import { downloadRemoteAsset } from "utils/config/fetch-meta";

const ICON_SET_URLS = {
  mdi: "https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/",
  si: "https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/",
};

export function isLocalIcon(icon) {
  const val = String(icon || "").trim();
  if (!val) return true;
  if (val.startsWith("/api/assets/") || val.startsWith("/icons/") || val.startsWith("/images/")) return true;
  if (val.startsWith("/") || val.startsWith("data:")) return true;
  return false;
}

export function resolveRemoteIconUrl(icon) {
  const val = String(icon || "").trim();
  if (!val || isLocalIcon(val)) return null;

  if (/^https?:\/\//i.test(val)) {
    return val;
  }

  const prefix = val.split("-")[0];
  if (prefix === "sh") {
    const clean = val.replace(/^sh-/, "").replace(/\.(svg|png|webp)$/i, "");
    const ext = val.endsWith(".svg") ? "svg" : val.endsWith(".webp") ? "webp" : "png";
    return `https://cdn.jsdelivr.net/gh/selfhst/icons@main/${ext}/${clean}.${ext}`;
  }

  if (prefix in ICON_SET_URLS) {
    let iconName = val.replace(`${prefix}-`, "").replace(/\.svg$/i, "");
    const colorMatches = val.match(/#[a-f0-9]{6}$/i);
    if (colorMatches?.length) {
      iconName = iconName.replace(`-${colorMatches[0]}`, "");
    }
    return `${ICON_SET_URLS[prefix]}${iconName}.svg`;
  }

  if (!val.includes("/") && /\.(svg|webp|png)$/i.test(val)) {
    const ext = val.toLowerCase().endsWith(".svg") ? "svg" : val.toLowerCase().endsWith(".webp") ? "webp" : "png";
    const clean = val.replace(/\.(svg|webp|png)$/i, "");
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/${ext}/${clean}.${ext}`;
  }

  return null;
}

function buildNameHint(icon, fallbackName) {
  const raw = String(fallbackName || icon || "icon").trim();
  const base = raw
    .toLowerCase()
    .replace(/^https?:\/\/[^/]+\/?/, "")
    .split(/[?#]/)[0]
    .split("/")
    .pop();
  return base || "icon";
}

async function runWithConcurrency(items, concurrency, worker) {
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      await worker(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => next()));
}

export async function localizeAllIcons({ concurrency = 6 } = {}) {
  const [bookmarksModel, servicesModel, settingsModel] = await Promise.all([
    readBookmarksModel(),
    readServicesModel(),
    readSettingsModel(),
  ]);

  let totalIcons = 0;
  let alreadyLocal = 0;
  const urlToSlots = new Map();

  const registerSlot = (iconValue, source, nameHint, apply) => {
    const trimmed = String(iconValue || "").trim();
    if (!trimmed) return;
    totalIcons += 1;

    if (isLocalIcon(trimmed)) {
      alreadyLocal += 1;
      return;
    }

    const remoteUrl = resolveRemoteIconUrl(trimmed);
    if (!remoteUrl) {
      alreadyLocal += 1;
      return;
    }

    if (!urlToSlots.has(remoteUrl)) {
      urlToSlots.set(remoteUrl, []);
    }
    urlToSlots.get(remoteUrl).push({ source, icon: trimmed, nameHint, apply });
  };

  let bookmarksChanged = false;
  let servicesChanged = false;
  let settingsChanged = false;

  (bookmarksModel || []).forEach((group) => {
    (group.bookmarks || []).forEach((bm) => {
      registerSlot(bm.icon, `书签: ${group.name} / ${bm.name}`, buildNameHint(bm.icon, bm.name), (localUrl) => {
        bm.icon = localUrl;
        bookmarksChanged = true;
      });
    });
  });

  (servicesModel || []).forEach((group) => {
    (group.services || []).forEach((svc) => {
      registerSlot(svc.icon, `服务: ${group.name} / ${svc.name}`, buildNameHint(svc.icon, svc.name), (localUrl) => {
        svc.icon = localUrl;
        servicesChanged = true;
      });
    });
  });

  if (settingsModel && typeof settingsModel === "object") {
    registerSlot(settingsModel.favicon, "站点图标 (favicon)", "favicon", (localUrl) => {
      settingsModel.favicon = localUrl;
      settingsChanged = true;
    });

    if (settingsModel.layout && typeof settingsModel.layout === "object" && !Array.isArray(settingsModel.layout)) {
      Object.entries(settingsModel.layout).forEach(([groupName, opt]) => {
        if (opt && typeof opt === "object" && !Array.isArray(opt)) {
          registerSlot(opt.icon, `分组图标: ${groupName}`, buildNameHint(opt.icon, groupName), (localUrl) => {
            opt.icon = localUrl;
            settingsChanged = true;
          });
        }
      });
    }
  }

  const entries = Array.from(urlToSlots.entries());
  let downloadedCount = 0;
  let updatedRefs = 0;
  const failed = [];

  await runWithConcurrency(entries, concurrency, async ([remoteUrl, slots]) => {
    try {
      const hint = slots[0]?.nameHint || "icon";
      const saved = await downloadRemoteAsset(remoteUrl, "icons", hint);
      downloadedCount += 1;
      slots.forEach((slot) => {
        slot.apply(saved.url);
        updatedRefs += 1;
      });
    } catch (e) {
      slots.forEach((slot) => {
        failed.push({
          source: slot.source,
          icon: slot.icon,
          url: remoteUrl,
          reason: e.message || "下载失败",
        });
      });
    }
  });

  const changedFiles = [];
  if (bookmarksChanged) {
    await writeBookmarksModel(bookmarksModel);
    changedFiles.push("bookmarks.yaml");
  }
  if (servicesChanged) {
    await writeServicesModel(servicesModel);
    changedFiles.push("services.yaml");
  }
  if (settingsChanged) {
    await writeSettingsModel(settingsModel);
    changedFiles.push("settings.yaml");
  }

  return {
    totalIcons,
    alreadyLocal,
    uniqueRemote: entries.length,
    downloadedCount,
    updatedRefs,
    changedFiles,
    failed,
  };
}
