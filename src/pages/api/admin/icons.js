import { listAssets } from "utils/config/assets";

const CURATED_SLUGS = [
  "adguard-home",
  "alist",
  "aria2",
  "audiobookshelf",
  "beszel",
  "bitwarden",
  "caddy",
  "cloudflare",
  "docker",
  "emby",
  "fnos",
  "gitea",
  "github",
  "gitlab",
  "grafana",
  "home-assistant",
  "homepage",
  "immich",
  "jellyfin",
  "komari",
  "kubernetes",
  "memos",
  "nas",
  "navidrome",
  "nextcloud",
  "nginx",
  "nginx-proxy-manager",
  "openlist",
  "openwrt",
  "pihole",
  "plex",
  "portainer",
  "prometheus",
  "proxmox",
  "qbittorrent",
  "radarr",
  "sonarr",
  "synology",
  "tailscale",
  "transmission",
  "truenas",
  "unraid",
  "uptime-kuma",
  "vaultwarden",
  "wireguard",
];

async function checkRemoteExists(url, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "HEAD", signal: controller.signal });
    return res.ok;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function searchIconify(query) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`https://api.iconify.design/search?query=${encodeURIComponent(query)}&limit=30`, {
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    const icons = Array.isArray(data?.icons) ? data.icons : [];
    return icons.map((fullName) => {
      const [prefix, ...rest] = String(fullName).split(":");
      const name = rest.join(":");
      return {
        id: `iconify:${fullName}`,
        label: name || fullName,
        subtitle: `Iconify · ${prefix}`,
        source: "iconify",
        previewUrl: `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`,
        onlineValue: `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`,
        cacheHint: `${prefix}-${name}.svg`,
      };
    });
  } catch (e) {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchCdnCatalogs(query) {
  const slug = String(query || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
  if (!slug) return [];

  const matched = CURATED_SLUGS.filter((item) => item.includes(slug) || slug.includes(item)).slice(0, 6);
  const candidates = Array.from(new Set([slug, ...matched])).slice(0, 6);

  const checks = [];
  candidates.forEach((name) => {
    const selfhstUrl = `https://cdn.jsdelivr.net/gh/selfhst/icons@main/png/${name}.png`;
    checks.push(
      checkRemoteExists(selfhstUrl).then((ok) =>
        ok
          ? {
              id: `selfhst:${name}`,
              label: name,
              subtitle: "selfh.st",
              source: "selfhst",
              previewUrl: selfhstUrl,
              onlineValue: `sh-${name}.png`,
              cacheHint: `${name}.png`,
            }
          : null,
      ),
    );

    const dashboardUrl = `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${name}.png`;
    checks.push(
      checkRemoteExists(dashboardUrl).then((ok) =>
        ok
          ? {
              id: `dashboard:${name}`,
              label: name,
              subtitle: "dashboard-icons",
              source: "dashboard",
              previewUrl: dashboardUrl,
              onlineValue: `${name}.png`,
              cacheHint: `${name}.png`,
            }
          : null,
      ),
    );
  });

  const resolved = await Promise.all(checks);
  return resolved.filter(Boolean);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const q = String(req.query.q || "").trim();
  if (!q) {
    return res.status(400).json({ error: "请输入搜索关键词" });
  }

  try {
    const lowerQ = q.toLowerCase();
    const [localAll, iconify, catalogs] = await Promise.all([
      listAssets("icons").catch(() => []),
      searchIconify(q),
      searchCdnCatalogs(q),
    ]);

    const local = localAll
      .filter((item) => item.filename.toLowerCase().includes(lowerQ))
      .map((item) => ({
        id: `local:${item.filename}`,
        label: item.filename,
        subtitle: "本地已缓存",
        source: "local",
        previewUrl: item.url,
        onlineValue: item.url,
        cacheHint: item.filename,
        alreadyLocal: true,
      }));

    return res.status(200).json({
      query: q,
      results: [...local, ...catalogs, ...iconify],
    });
  } catch (e) {
    return res.status(500).json({ error: e.message || "图标搜索失败" });
  }
}
