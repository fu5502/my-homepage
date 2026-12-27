import { decodeHtmlEntities, normalizeUrlForDedup, suggestAbbr } from "utils/config/fetch-meta";

const IGNORED_ROOT_FOLDERS = new Set([
  "bookmarks bar",
  "bookmarks toolbar",
  "bookmarks menu",
  "other bookmarks",
  "mobile bookmarks",
  "bookmarks",
  "favorites",
  "favorites bar",
  "书签栏",
  "收藏夹栏",
  "其他书签",
  "其他收藏夹",
  "移动设备书签",
  "收藏夹",
]);

function getAttr(attrs, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = String(attrs || "").match(re);
  if (!m) return "";
  return decodeHtmlEntities(m[1] ?? m[2] ?? m[3] ?? "").trim();
}

export function parseNetscapeBookmarksHtml(html) {
  const source = String(html || "");
  const tokenRe = /<(\/?)(dl|h3|a)\b([^>]*)>/gi;

  const folderStack = [];
  let pendingFolder = null;
  let insideAnchor = null;
  let anchorTextStart = -1;
  let insideH3 = null;
  let h3TextStart = -1;

  const rawItems = [];
  const seenUrls = new Set();

  let match = tokenRe.exec(source);
  while (match !== null) {
    const isClosing = match[1] === "/";
    const tag = match[2].toLowerCase();
    const attrs = match[3] || "";

    if (tag === "h3" && !isClosing) {
      insideH3 = true;
      h3TextStart = tokenRe.lastIndex;
    } else if (tag === "h3" && isClosing && insideH3) {
      const text = decodeHtmlEntities(source.slice(h3TextStart, match.index).replace(/<[^>]+>/g, ""))
        .replace(/\s+/g, " ")
        .trim();
      pendingFolder = text;
      insideH3 = false;
    } else if (tag === "dl" && !isClosing) {
      if (pendingFolder !== null) {
        folderStack.push(pendingFolder);
        pendingFolder = null;
      } else {
        folderStack.push("");
      }
    } else if (tag === "dl" && isClosing) {
      if (folderStack.length > 0) folderStack.pop();
      pendingFolder = null;
    } else if (tag === "a" && !isClosing) {
      const href = getAttr(attrs, "href");
      insideAnchor = { href };
      anchorTextStart = tokenRe.lastIndex;
    } else if (tag === "a" && isClosing && insideAnchor) {
      const rawTitle = source.slice(anchorTextStart, match.index).replace(/<[^>]+>/g, "");
      const title = decodeHtmlEntities(rawTitle).replace(/\s+/g, " ").trim();
      const href = String(insideAnchor.href || "").trim();
      insideAnchor = null;

      if (/^https?:\/\//i.test(href)) {
        const meaningfulFolders = folderStack
          .map((name) => name.trim())
          .filter((name) => name && !IGNORED_ROOT_FOLDERS.has(name.toLowerCase()));
        const group = meaningfulFolders.length > 0 ? meaningfulFolders.join(" / ") : "导入的书签";
        const name = title || href;
        const normalized = normalizeUrlForDedup(href);
        const duplicateInFile = normalized ? seenUrls.has(normalized) : false;
        if (normalized) seenUrls.add(normalized);

        rawItems.push({
          id: `bm-${rawItems.length + 1}`,
          group,
          name: name.slice(0, 120),
          href,
          abbr: suggestAbbr(name, href),
          duplicateInFile,
        });
      }
    }

    match = tokenRe.exec(source);
  }

  const folderCounts = new Map();
  rawItems.forEach((item) => {
    folderCounts.set(item.group, (folderCounts.get(item.group) || 0) + 1);
  });

  const folders = Array.from(folderCounts.entries()).map(([name, count]) => ({ name, count }));
  return { folders, items: rawItems };
}

export function annotateDuplicates(items, existingModel) {
  const existingMap = new Map();
  (existingModel || []).forEach((group) => {
    (group.bookmarks || []).forEach((bm) => {
      const key = normalizeUrlForDedup(bm.href);
      if (key && !existingMap.has(key)) {
        existingMap.set(key, { group: group.name, name: bm.name });
      }
    });
  });

  return items.map((item) => {
    const key = normalizeUrlForDedup(item.href);
    const hit = key ? existingMap.get(key) : null;
    if (hit) {
      return {
        ...item,
        duplicate: true,
        existingGroup: hit.group,
        existingName: hit.name,
      };
    }
    return {
      ...item,
      duplicate: Boolean(item.duplicateInFile),
      existingGroup: item.duplicateInFile ? "导入文件内重复" : "",
      existingName: "",
    };
  });
}
