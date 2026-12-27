import { readAssetFile } from "utils/config/assets";
import { getSettings } from "utils/config/config";

const LOCAL_WALLPAPER_PATTERN = /^\/api\/assets\/wallpapers\/([a-z0-9._-]+)$/i;

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const settings = getSettings();
    const bg = settings?.background;
    if (!bg || (typeof bg === "object" && bg.disabled === true)) {
      return res.status(404).end("Not found");
    }

    const image = typeof bg === "string" ? bg : bg.image;
    if (!image || typeof image !== "string") {
      return res.status(404).end("Not found");
    }

    const match = image.match(LOCAL_WALLPAPER_PATTERN);
    if (!match) {
      return res.status(404).end("Not found");
    }

    const file = await readAssetFile("wallpapers", match[1]);
    if (!file) {
      return res.status(404).end("Not found");
    }

    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (file.ext === ".svg") {
      res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    }
    return res.status(200).send(file.buffer);
  } catch (e) {
    return res.status(404).end("Not found");
  }
}
