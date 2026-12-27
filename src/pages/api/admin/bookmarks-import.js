import { importBookmarksBatch, readBookmarksModel } from "utils/config/admin";
import { annotateDuplicates, parseNetscapeBookmarksHtml } from "utils/config/bookmark-import";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "10mb",
    },
  },
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = req.body || {};
    const mode = body.mode || "preview";

    if (mode === "preview") {
      const html = String(body.html || "");
      if (!html.trim()) {
        return res.status(400).json({ error: "书签文件内容为空" });
      }
      const parsed = parseNetscapeBookmarksHtml(html);
      const existing = await readBookmarksModel();
      const items = annotateDuplicates(parsed.items, existing);
      const duplicateCount = items.filter((item) => item.duplicate).length;
      return res.status(200).json({
        folders: parsed.folders,
        items,
        total: items.length,
        duplicateCount,
      });
    }

    if (mode === "commit") {
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        return res.status(400).json({ error: "请至少选择一条要导入的书签" });
      }
      const safeItems = items.filter((item) => item && /^https?:\/\//i.test(String(item.href || "").trim()));
      const result = await importBookmarksBatch(safeItems);

      let revalidated = false;
      try {
        await res.revalidate("/");
        revalidated = true;
      } catch (e) {
        console.warn("bookmarks imported but revalidate failed: %s", e.message);
      }

      return res.status(200).json({
        added: result.added,
        revalidated,
        groups: result.model,
      });
    }

    return res.status(400).json({ error: `不支持的模式: ${mode}` });
  } catch (e) {
    return res.status(400).json({ error: e.message || "导入失败" });
  }
}
