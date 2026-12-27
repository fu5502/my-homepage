import { localizeAllIcons } from "utils/config/localize-icons";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const report = await localizeAllIcons();
    let revalidated = false;
    if (report.changedFiles.length > 0) {
      try {
        await res.revalidate("/");
        revalidated = true;
      } catch (e) {
        console.warn("icons localized but revalidate failed: %s", e.message);
      }
    }
    return res.status(200).json({ ...report, revalidated });
  } catch (e) {
    return res.status(500).json({ error: e.message || "图标本地化失败" });
  }
}
