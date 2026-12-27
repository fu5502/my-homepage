import { fetchSiteMetadata } from "utils/config/fetch-meta";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const url = String(req.body?.url || "").trim();
  if (!url) {
    return res.status(400).json({ error: "缺少 url 参数" });
  }

  try {
    const result = await fetchSiteMetadata(url);
    return res.status(200).json(result);
  } catch (e) {
    return res.status(400).json({ error: e.message || "抓取失败" });
  }
}
