export default async function handler(req, res) {
  const watchtowerUrl = (process.env.WATCHTOWER_HTTP_API_URL || "http://watchtower:8080").replace(/\/+$/, "");
  const token = (process.env.WATCHTOWER_HTTP_API_TOKEN || "").trim();
  const enabled = Boolean(token);
  const repo = process.env.HOMEPAGE_UPDATE_REPO || "fu5502/my-homepage";
  const branch = process.env.HOMEPAGE_UPDATE_BRANCH || "main";
  const version = process.env.NEXT_PUBLIC_VERSION || "dev";
  const revision = process.env.NEXT_PUBLIC_REVISION || "";
  const buildTime = process.env.NEXT_PUBLIC_BUILDTIME || "";

  if (req.method === "GET") {
    res.setHeader("Cache-Control", "no-store");

    const current = {
      version,
      revision,
      shortRevision: revision ? revision.slice(0, 7) : "",
      buildTime,
    };

    let latest = null;
    let hasUpdate = null;
    let checkError = null;

    try {
      const ghRes = await fetch(`https://api.github.com/repos/${repo}/commits/${branch}`, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "my-homepage-admin",
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!ghRes.ok) {
        checkError = `检查远端版本失败：GitHub API 返回 HTTP ${ghRes.status}`;
      } else {
        const data = await ghRes.json();
        const sha = typeof data?.sha === "string" ? data.sha : "";
        const rawMsg = typeof data?.commit?.message === "string" ? data.commit.message : "";
        const firstLine = rawMsg.split(/\r?\n/)[0] || "";

        if (sha) {
          latest = {
            revision: sha,
            shortRevision: sha.slice(0, 7),
            message: firstLine,
            date: data.commit?.committer?.date || data.commit?.author?.date || "",
            url: data.html_url || "",
          };

          if (/^[0-9a-f]{7,40}$/i.test(revision)) {
            const cur = revision.toLowerCase();
            const rem = sha.toLowerCase();
            hasUpdate = !rem.startsWith(cur) && !cur.startsWith(rem);
          }
        } else {
          checkError = "检查远端版本失败：未返回有效提交信息";
        }
      }
    } catch (e) {
      checkError = `检查远端版本失败：${e.message || "网络请求异常"}`;
    }

    return res.status(200).json({
      enabled,
      repo,
      branch,
      current,
      latest,
      hasUpdate,
      checkError,
    });
  }

  if (req.method === "POST") {
    if (!token) {
      return res.status(400).json({
        error: "未配置 WATCHTOWER_HTTP_API_TOKEN，请先在 docker-compose.yml 与 .env 中启用 Watchtower 更新服务",
      });
    }

    try {
      const wtRes = await fetch(`${watchtowerUrl}/v1/update`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(180000),
      });

      if (wtRes.status === 401 || wtRes.status === 403) {
        return res.status(502).json({
          error: "Watchtower Token 校验失败，请检查 homepage 与 watchtower 的 WATCHTOWER_HTTP_API_TOKEN 是否一致",
        });
      }

      if (!wtRes.ok) {
        return res.status(502).json({
          error: `Watchtower 返回异常状态（HTTP ${wtRes.status}）`,
        });
      }

      return res.status(200).json({
        triggered: true,
        restarted: false,
        message: "Watchtower 检查完成，当前镜像已是最新，无需重启",
      });
    } catch (e) {
      return res.status(502).json({
        error: `无法连接到 Watchtower（${watchtowerUrl}），请确认 watchtower 容器已启动且与 homepage 在同一网络中`,
      });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
