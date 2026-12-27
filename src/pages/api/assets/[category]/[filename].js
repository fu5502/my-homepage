import { readAssetFile } from "utils/config/assets";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const category = Array.isArray(req.query.category) ? req.query.category[0] : req.query.category;
  const filename = Array.isArray(req.query.filename) ? req.query.filename[0] : req.query.filename;

  try {
    const file = await readAssetFile(category, filename);
    if (!file) {
      return res.status(404).end("Not found");
    }

    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (file.ext === ".svg") {
      res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    }
    return res.status(200).send(file.buffer);
  } catch (e) {
    return res.status(400).json({ error: e.message || "Invalid asset request" });
  }
}
