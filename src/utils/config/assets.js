import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";

import { readBookmarksModel, readServicesModel, readSettingsModel } from "utils/config/admin";
import { CONF_DIR } from "utils/config/config";

export const VALID_ASSET_CATEGORIES = new Set(["icons", "wallpapers"]);

export const ALLOWED_EXT_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const MIME_TO_EXT = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
  "image/x-icon": ".ico",
  "image/vnd.microsoft.icon": ".ico",
};

export const MAX_ASSET_BYTES = {
  icons: 2 * 1024 * 1024,
  wallpapers: 15 * 1024 * 1024,
};

const SAFE_FILENAME_RE = /^[a-z0-9._-]+$/i;
const ASSET_URL_RE = /\/api\/assets\/(icons|wallpapers)\/([a-z0-9._-]+)/gi;

export class AssetInUseError extends Error {
  constructor(filename, usedBy) {
    super(`素材「${filename}」正在使用中，无法删除`);
    this.name = "AssetInUseError";
    this.status = 409;
    this.usedBy = usedBy;
  }
}

export function validateCategory(category) {
  if (!VALID_ASSET_CATEGORIES.has(category)) {
    throw new Error(`Unsupported asset category: ${category}`);
  }
  return category;
}

export function validateAssetFilename(filename) {
  if (!filename || typeof filename !== "string") {
    throw new Error("Invalid asset filename");
  }
  if (filename.startsWith(".") || filename.includes("..") || /[\\/]/.test(filename)) {
    throw new Error("Invalid asset filename");
  }
  if (!SAFE_FILENAME_RE.test(filename)) {
    throw new Error("Asset filename contains unsupported characters");
  }
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXT_MIME[ext]) {
    throw new Error(`Unsupported asset extension: ${ext || "(none)"}`);
  }
  return filename;
}

export function getAssetsDir(category) {
  validateCategory(category);
  return path.join(CONF_DIR, "assets", category);
}

export function getAssetPublicUrl(category, filename) {
  validateCategory(category);
  validateAssetFilename(filename);
  return `/api/assets/${category}/${filename}`;
}

export function sanitizeSvg(svgContent) {
  let clean = String(svgContent || "");
  // Remove script and foreignObject elements (both paired and self-closing).
  clean = clean.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "");
  clean = clean.replace(/<script\b[^>]*\/\s*>/gi, "");
  clean = clean.replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject\s*>/gi, "");
  clean = clean.replace(/<foreignObject\b[^>]*\/\s*>/gi, "");
  // Remove inline event handler attributes (e.g. onload=..., onclick=...).
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  // Neutralize dangerous URI schemes inside href/xlink:href/src attributes.
  clean = clean.replace(
    /(\s(?:xlink:)?(?:href|src)\s*=\s*)(["'])\s*(?:javascript:|vbscript:|data\s*:\s*text\/html)[\s\S]*?\2/gi,
    "$1$2#$2",
  );
  clean = clean.replace(
    /(\s(?:xlink:)?(?:href|src)\s*=\s*)(?:javascript:|vbscript:|data\s*:\s*text\/html)[^\s>]+/gi,
    '$1"#"',
  );
  return clean;
}

function inferExtension(originalName, mimeType) {
  const fromName = originalName ? path.extname(String(originalName).split(/[?#]/)[0]).toLowerCase() : "";
  if (fromName && ALLOWED_EXT_MIME[fromName]) return fromName;
  const normalizedMime = String(mimeType || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (MIME_TO_EXT[normalizedMime]) return MIME_TO_EXT[normalizedMime];
  return "";
}

export function buildSafeAssetFilename(originalName, fallbackExt = ".png") {
  const rawBase = path.basename(String(originalName || "asset").split(/[?#]/)[0]);
  const rawExt = path.extname(rawBase).toLowerCase();
  const ext = ALLOWED_EXT_MIME[rawExt] ? rawExt : ALLOWED_EXT_MIME[fallbackExt] ? fallbackExt : ".png";
  const stemRaw = rawBase.slice(0, rawBase.length - (rawExt ? rawExt.length : 0));
  const stem =
    stemRaw
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^[-_.]+|[-_.]+$/g, "")
      .slice(0, 48) || "asset";
  const suffix = crypto.randomBytes(4).toString("hex");
  return `${stem}-${suffix}${ext}`;
}

function recordRef(refs, rawValue, label) {
  if (!rawValue || typeof rawValue !== "string") return;
  ASSET_URL_RE.lastIndex = 0;
  let match = ASSET_URL_RE.exec(rawValue);
  while (match !== null) {
    const key = `/api/assets/${match[1].toLowerCase()}/${match[2]}`;
    if (!refs.has(key)) refs.set(key, []);
    const list = refs.get(key);
    if (!list.includes(label)) list.push(label);
    match = ASSET_URL_RE.exec(rawValue);
  }
}

export async function collectAssetReferences() {
  const refs = new Map();

  let bookmarks = [];
  let services = [];
  let settings = {};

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
  try {
    settings = await readSettingsModel();
  } catch (e) {
    settings = {};
  }

  bookmarks.forEach((group) => {
    (group.bookmarks || []).forEach((bm) => {
      recordRef(refs, bm.icon, `书签: ${group.name} / ${bm.name}`);
    });
  });

  services.forEach((group) => {
    (group.services || []).forEach((svc) => {
      recordRef(refs, svc.icon, `服务: ${group.name} / ${svc.name}`);
    });
  });

  const bgImage = typeof settings.background === "string" ? settings.background : settings.background?.image;
  recordRef(refs, bgImage, "全局背景壁纸");
  recordRef(refs, settings.favicon, "站点图标 (favicon)");

  if (settings.layout && typeof settings.layout === "object" && !Array.isArray(settings.layout)) {
    Object.entries(settings.layout).forEach(([groupName, opt]) => {
      if (opt && typeof opt === "object") {
        recordRef(refs, opt.icon, `分组图标: ${groupName}`);
      }
    });
  }

  return refs;
}

export async function listAssets(category) {
  validateCategory(category);
  const dir = getAssetsDir(category);
  const refs = await collectAssetReferences();

  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }

  const items = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    try {
      validateAssetFilename(entry.name);
    } catch (e) {
      continue;
    }
    const filePath = path.join(dir, entry.name);
    const stat = await fs.stat(filePath);
    const url = `/api/assets/${category}/${entry.name}`;
    const usedBy = refs.get(url) || [];
    items.push({
      category,
      filename: entry.name,
      url,
      size: stat.size,
      updatedAt: stat.mtime.toISOString(),
      inUse: usedBy.length > 0,
      usedBy,
    });
  }

  items.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  return items;
}

export async function saveAsset(category, { filename, buffer, mimeType } = {}) {
  validateCategory(category);
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("文件内容为空");
  }

  const limit = MAX_ASSET_BYTES[category];
  if (buffer.length > limit) {
    const limitMb = Math.round(limit / (1024 * 1024));
    throw new Error(`文件过大，${category === "icons" ? "图标" : "壁纸"}上限为 ${limitMb}MB`);
  }

  const ext = inferExtension(filename, mimeType);
  if (!ext) {
    throw new Error("不支持的图片格式，仅支持 PNG/JPG/WEBP/GIF/SVG/ICO");
  }

  const safeName = buildSafeAssetFilename(filename || `asset${ext}`, ext);
  const dir = getAssetsDir(category);
  await fs.mkdir(dir, { recursive: true });

  let payload = buffer;
  if (ext === ".svg") {
    payload = Buffer.from(sanitizeSvg(buffer.toString("utf8")), "utf8");
  }

  const filePath = path.join(dir, safeName);
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tmpPath, payload);
  await fs.rename(tmpPath, filePath);

  return {
    category,
    filename: safeName,
    url: getAssetPublicUrl(category, safeName),
    size: payload.length,
  };
}

export async function deleteAsset(category, filename) {
  validateCategory(category);
  validateAssetFilename(filename);

  const refs = await collectAssetReferences();
  const url = getAssetPublicUrl(category, filename);
  const usedBy = refs.get(url) || [];
  if (usedBy.length > 0) {
    throw new AssetInUseError(filename, usedBy);
  }

  const dir = getAssetsDir(category);
  const target = path.resolve(dir, filename);
  if (!target.startsWith(path.resolve(dir) + path.sep)) {
    throw new Error("Invalid asset path");
  }
  await fs.unlink(target);
  return { deleted: filename };
}

export async function cleanupUnusedAssets(category) {
  validateCategory(category);
  const assets = await listAssets(category);
  const dir = getAssetsDir(category);
  const deleted = [];
  let skippedInUse = 0;

  for (const asset of assets) {
    if (asset.inUse) {
      skippedInUse += 1;
      continue;
    }
    const target = path.resolve(dir, asset.filename);
    if (!target.startsWith(path.resolve(dir) + path.sep)) continue;
    try {
      await fs.unlink(target);
      deleted.push(asset.filename);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  }

  return { deleted, skippedInUse };
}

export async function readAssetFile(category, filename) {
  validateCategory(category);
  validateAssetFilename(filename);

  const dir = path.resolve(getAssetsDir(category));
  const target = path.resolve(dir, filename);
  if (!target.startsWith(dir + path.sep)) {
    throw new Error("Invalid asset path");
  }

  const ext = path.extname(filename).toLowerCase();
  const mimeType = ALLOWED_EXT_MIME[ext];
  if (!mimeType) {
    throw new Error(`Unsupported asset extension: ${ext}`);
  }

  try {
    const buffer = await fs.readFile(target);
    return { buffer, mimeType, ext };
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}
