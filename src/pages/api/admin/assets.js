import {
  AssetInUseError,
  cleanupUnusedAssets,
  deleteAsset,
  listAssets,
  saveAsset,
  validateCategory,
} from "utils/config/assets";
import { downloadRemoteAsset } from "utils/config/fetch-meta";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "25mb",
    },
  },
};

function decodeBase64Payload(raw) {
  const str = String(raw || "").trim();
  const match = str.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (match) {
    return {
      mimeType: match[1].trim(),
      buffer: Buffer.from(match[2], "base64"),
    };
  }
  return {
    mimeType: "",
    buffer: Buffer.from(str, "base64"),
  };
}

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const category = req.query.category;
      if (category) {
        validateCategory(category);
        const items = await listAssets(category);
        return res.status(200).json({ category, items });
      }
      const [icons, wallpapers] = await Promise.all([listAssets("icons"), listAssets("wallpapers")]);
      return res.status(200).json({ icons, wallpapers });
    }

    if (req.method === "POST") {
      const body = req.body || {};
      const action = body.action || "upload";
      const category = validateCategory(body.category || "icons");

      if (action === "cache-url") {
        const url = String(body.url || "").trim();
        if (!url) return res.status(400).json({ error: "缺少 url 参数" });
        const saved = await downloadRemoteAsset(url, category, String(body.nameHint || "").trim());
        return res.status(201).json(saved);
      }

      if (action === "upload") {
        const filename = String(body.filename || "").trim();
        if (!body.dataBase64) return res.status(400).json({ error: "缺少文件内容" });
        const decoded = decodeBase64Payload(body.dataBase64);
        const saved = await saveAsset(category, {
          filename,
          buffer: decoded.buffer,
          mimeType: body.mimeType || decoded.mimeType,
        });
        return res.status(201).json(saved);
      }

      return res.status(400).json({ error: `不支持的操作类型: ${action}` });
    }

    if (req.method === "DELETE") {
      const body = req.body || {};
      const category = validateCategory(body.category || req.query.category || "icons");

      if (body.unusedOnly === true) {
        const result = await cleanupUnusedAssets(category);
        return res.status(200).json(result);
      }

      const filename = String(body.filename || req.query.filename || "").trim();
      if (!filename) return res.status(400).json({ error: "缺少 filename 参数" });
      const result = await deleteAsset(category, filename);
      return res.status(200).json(result);
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (e) {
    if (e instanceof AssetInUseError || e.status === 409) {
      return res.status(409).json({ error: e.message, usedBy: e.usedBy || [] });
    }
    return res.status(400).json({ error: e.message || "请求失败" });
  }
}
