import { readBookmarksModel, readServicesModel } from "utils/config/admin";
import { MAX_ASSET_BYTES, saveAsset } from "utils/config/assets";

const BLOCKED_HOSTS = new Set(["0.0.0.0", "metadata.google.internal", "metadata.goog", "169.254.169.254"]);

export function validateFetchUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch (e) {
    throw new Error("请输入合法的 HTTP/HTTPS 链接");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("仅支持抓取 http:// 或 https:// 协议链接");
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    BLOCKED_HOSTS.has(host) ||
    host.startsWith("169.254.") ||
    host.startsWith("fe80:") ||
    host === "metadata.internal"
  ) {
    throw new Error("出于安全限制，不允许抓取云元数据或链路本地地址");
  }

  return parsed;
}

export function normalizeUrlForDedup(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || "").trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    const host = parsed.hostname.toLowerCase();
    const isDefaultPort =
      (parsed.protocol === "http:" && parsed.port === "80") || (parsed.protocol === "https:" && parsed.port === "443");
    const port = isDefaultPort || !parsed.port ? "" : `:${parsed.port}`;
    const pathname = parsed.pathname.replace(/\/+$/, "") || "";
    return `${parsed.protocol}//${host}${port}${pathname}${parsed.search}`;
  } catch (e) {
    return "";
  }
}

export function decodeHtmlEntities(input) {
  return String(input || "")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : _m;
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : _m;
    });
}

export function suggestAbbr(title, urlStr) {
  const cleanTitle = String(title || "").trim();
  const asciiWords = cleanTitle.match(/[a-zA-Z0-9]+/g);
  if (asciiWords && asciiWords.length >= 2) {
    return `${asciiWords[0][0]}${asciiWords[1][0]}`.toUpperCase();
  }
  if (asciiWords && asciiWords[0].length >= 2) {
    return asciiWords[0].slice(0, 2).toUpperCase();
  }
  if (cleanTitle.length >= 2 && !/^\s+$/.test(cleanTitle)) {
    return cleanTitle.replace(/\s+/g, "").slice(0, 2).toUpperCase();
  }
  try {
    const host = new URL(urlStr).hostname.replace(/^www\./i, "");
    return host.slice(0, 2).toUpperCase();
  } catch (e) {
    return "LK";
  }
}

function getAttr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const match = tag.match(re);
  if (!match) return "";
  return decodeHtmlEntities(match[1] ?? match[2] ?? match[3] ?? "").trim();
}

export function extractHtmlMeta(html, finalUrl) {
  const source = String(html || "");
  let title = "";
  let description = "";

  const ogTitleMatches = source.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of ogTitleMatches) {
    const prop = getAttr(tag, "property").toLowerCase();
    const name = getAttr(tag, "name").toLowerCase();
    const content = getAttr(tag, "content");
    if (!content) continue;
    if (!title && (prop === "og:title" || name === "twitter:title")) title = content;
    if (!description && (name === "description" || prop === "og:description" || name === "twitter:description")) {
      description = content;
    }
  }

  const titleMatch = source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch && titleMatch[1]) {
    const htmlTitle = decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim();
    if (htmlTitle) title = htmlTitle;
  }

  const iconCandidates = [];
  const seen = new Set();
  const pushIcon = (rawHref, sourceLabel, priority) => {
    if (!rawHref || rawHref.startsWith("data:")) return;
    try {
      const resolved = new URL(rawHref, finalUrl);
      if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return;
      const href = resolved.toString();
      if (seen.has(href)) return;
      seen.add(href);
      iconCandidates.push({ url: href, label: sourceLabel, priority });
    } catch (e) {
      // ignore malformed icon href
    }
  };

  const linkTags = source.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const rel = getAttr(tag, "rel").toLowerCase();
    const href = getAttr(tag, "href");
    if (!href) continue;
    if (rel.includes("apple-touch-icon")) {
      pushIcon(href, "Apple Touch Icon", 1);
    } else if (rel.includes("icon")) {
      pushIcon(href, rel.includes("shortcut") ? "Shortcut Icon" : "Site Icon", 2);
    }
  }

  try {
    const origin = new URL(finalUrl).origin;
    pushIcon(`${origin}/favicon.ico`, "Favicon", 3);
  } catch (e) {
    // ignore
  }

  iconCandidates.sort((a, b) => a.priority - b.priority);

  return {
    title: title.slice(0, 120),
    description: description.slice(0, 240),
    abbr: suggestAbbr(title, finalUrl),
    icons: iconCandidates.slice(0, 8).map(({ url, label }) => ({ url, label })),
  };
}

export async function findDuplicateUrls(rawUrl) {
  const target = normalizeUrlForDedup(rawUrl);
  if (!target) return [];

  const duplicates = [];
  let bookmarks = [];
  let services = [];

  try {
    bookmarks = await readBookmarksModel();
  } catch (e) {
    bookmarks = [];
  }
  try {
    services = await readServicesModel();
  } catch (e) {
    services = [];
  }

  bookmarks.forEach((group) => {
    (group.bookmarks || []).forEach((bm) => {
      if (normalizeUrlForDedup(bm.href) === target) {
        duplicates.push({ kind: "bookmark", group: group.name, name: bm.name, href: bm.href });
      }
    });
  });

  services.forEach((group) => {
    (group.services || []).forEach((svc) => {
      if (normalizeUrlForDedup(svc.href) === target) {
        duplicates.push({ kind: "service", group: group.name, name: svc.name, href: svc.href });
      }
    });
  });

  return duplicates;
}

async function readBodyWithLimit(response, maxBytes) {
  if (!response.body || typeof response.body.getReader !== "function") {
    const buf = Buffer.from(await response.arrayBuffer());
    return buf.length > maxBytes ? buf.subarray(0, maxBytes) : buf;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = Buffer.from(value);
    total += chunk.length;
    if (total > maxBytes) {
      const keep = maxBytes - (total - chunk.length);
      if (keep > 0) chunks.push(chunk.subarray(0, keep));
      try {
        await reader.cancel();
      } catch (e) {
        // ignore cancel error
      }
      break;
    }
    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

export async function fetchWithSafeRedirects(rawUrl, { timeoutMs = 6000, maxRedirects = 5, accept = "*/*" } = {}) {
  let currentUrl = validateFetchUrl(rawUrl).toString();

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; MyHomepageBot/1.0)",
          Accept: accept,
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          throw new Error(`重定向响应缺少 Location（HTTP ${response.status}）`);
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = validateFetchUrl(nextUrl).toString();
        continue;
      }

      return { response, finalUrl: currentUrl };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error("重定向次数过多");
}

export async function fetchSiteMetadata(rawUrl) {
  const parsed = validateFetchUrl(rawUrl);
  const duplicates = await findDuplicateUrls(parsed.toString());

  let fallbackIcons = [];
  try {
    fallbackIcons = [{ url: `${parsed.origin}/favicon.ico`, label: "Favicon" }];
  } catch (e) {
    fallbackIcons = [];
  }

  try {
    const { response, finalUrl } = await fetchWithSafeRedirects(parsed.toString(), {
      timeoutMs: 6000,
      maxRedirects: 5,
      accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
    });

    if (!response.ok) {
      return {
        title: parsed.hostname.replace(/^www\./i, ""),
        description: "",
        abbr: suggestAbbr("", parsed.toString()),
        icons: fallbackIcons,
        duplicates,
        fetchError: `目标站点返回 HTTP ${response.status}`,
      };
    }

    const buf = await readBodyWithLimit(response, 512 * 1024);
    const meta = extractHtmlMeta(buf.toString("utf8"), finalUrl);
    return {
      ...meta,
      title: meta.title || parsed.hostname.replace(/^www\./i, ""),
      duplicates,
      fetchError: "",
    };
  } catch (e) {
    return {
      title: parsed.hostname.replace(/^www\./i, ""),
      description: "",
      abbr: suggestAbbr("", parsed.toString()),
      icons: fallbackIcons,
      duplicates,
      fetchError: e.name === "AbortError" ? "抓取超时（6秒）" : e.message || "无法连接目标站点",
    };
  }
}

export async function downloadRemoteAsset(rawUrl, category = "icons", nameHint = "") {
  const parsed = validateFetchUrl(rawUrl);
  const maxBytes = MAX_ASSET_BYTES[category] || MAX_ASSET_BYTES.icons;
  const { response, finalUrl } = await fetchWithSafeRedirects(parsed.toString(), {
    timeoutMs: 8000,
    maxRedirects: 5,
    accept: "image/*,*/*;q=0.8",
  });

  if (!response.ok) {
    throw new Error(`下载图标失败（HTTP ${response.status}）`);
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType && !/^image\//i.test(contentType) && !/octet-stream/i.test(contentType)) {
    throw new Error(`目标返回的不是图片类型（${contentType.split(";")[0]}）`);
  }

  const buffer = await readBodyWithLimit(response, maxBytes + 1);
  if (buffer.length > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`远程图片超过大小上限（${limitMb}MB）`);
  }

  const urlPath = new URL(finalUrl).pathname;
  const fallbackName = nameHint || urlPath.split("/").pop() || "icon.png";
  const extFromUrl = urlPath.match(/\.(png|jpe?g|webp|gif|svg|ico)$/i)?.[0] || "";
  const filename =
    extFromUrl && !fallbackName.toLowerCase().endsWith(extFromUrl.toLowerCase())
      ? `${fallbackName}${extFromUrl}`
      : fallbackName;

  return saveAsset(category, {
    filename,
    buffer,
    mimeType: contentType,
  });
}
