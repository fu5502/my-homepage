import { useCallback, useEffect, useState } from "react";
import { BiCloudDownload, BiLinkExternal, BiRefresh } from "react-icons/bi";

import { ADMIN_CLS, BentoCard, ConfirmButton, NoticeBanner } from "./ui";

function formatUpdateTime(value) {
  if (!value) return "未知";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

export default function UpdatePanel() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (isManual = false) => {
    if (isManual) setChecking(true);
    else setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/update", { cache: "no-store" });
      if (!res.ok) throw new Error("检查版本状态失败");
      setStatus(await res.json());
    } catch (e) {
      setError(e.message || "加载更新状态失败");
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const waitForRestart = async () => {
    setNotice("镜像拉取完成，容器正在重启，等待新版本恢复…");
    for (let i = 0; i < 45; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 2000));
      try {
        // eslint-disable-next-line no-await-in-loop
        const hc = await fetch("/api/healthcheck", { cache: "no-store" });
        if (hc.ok) {
          setNotice("新版本已就绪，正在刷新页面…");
          setTimeout(() => {
            window.location.reload();
          }, 800);
          return;
        }
      } catch (e) {
        // container restarting
      }
    }
    setUpdating(false);
    setNotice("");
    setError("等待容器恢复超时，请稍后手动刷新页面或在宿主机检查容器状态");
  };

  const triggerUpdate = async () => {
    setError("");
    setNotice("正在通知 Watchtower 拉取最新镜像，请勿关闭页面…");
    setUpdating(true);
    try {
      const res = await fetch("/api/admin/update", { method: "POST" });
      const contentType = res.headers.get("content-type") || "";
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setUpdating(false);
        setNotice(data.message || "Watchtower 检查完成，当前镜像已是最新");
        await load(true);
        return;
      }
      if (contentType.includes("application/json")) {
        const data = await res.json().catch(() => null);
        if (data?.error) {
          setUpdating(false);
          setNotice("");
          setError(data.error);
          return;
        }
      }
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        await waitForRestart();
        return;
      }
      setUpdating(false);
      setNotice("");
      setError(`触发更新失败（HTTP ${res.status}）`);
    } catch (e) {
      await waitForRestart();
    }
  };

  if (loading) {
    return <BentoCard className="p-8 text-center text-sm opacity-60">正在检查版本状态…</BentoCard>;
  }

  const current = status?.current || {};
  const latest = status?.latest || null;
  const hasUpdate = status?.hasUpdate;

  let badgeCls = "bg-stone-100 dark:bg-[#2E2A25] text-[#57534E] dark:text-[#D6D3D1]";
  let badgeText = "本地开发模式";
  if (hasUpdate === true) {
    badgeCls =
      "bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60";
    badgeText = "有新版本可用";
  } else if (hasUpdate === false) {
    badgeCls =
      "bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60";
    badgeText = "已是最新版本";
  }

  return (
    <div className="space-y-4">
      <NoticeBanner
        error={error}
        notice={notice}
        warning={status?.checkError ? `${status.checkError}（不影响下方拉取更新）` : ""}
      />

      <BentoCard className="overflow-hidden">
        <div
          className={`px-5 py-3.5 bg-[#FAF9F6] dark:bg-[#24211D] border-b ${ADMIN_CLS.divider} flex items-center justify-between gap-3 flex-wrap`}
        >
          <div className="flex items-center gap-2.5">
            <h2 className="text-[14px] font-semibold">版本状态</h2>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${badgeCls}`}>{badgeText}</span>
          </div>
          <button
            type="button"
            disabled={checking || updating}
            onClick={() => load(true)}
            className={ADMIN_CLS.btnSecondary}
          >
            <BiRefresh className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} />
            {checking ? "检查中…" : "重新检查"}
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className={`rounded-xl p-4 ${ADMIN_CLS.subSurface}`}>
            <div className={`text-[11.5px] mb-1 ${ADMIN_CLS.muted}`}>当前运行版本</div>
            <div className="font-mono text-[15px] font-semibold">
              {current.version || "dev"}（{current.shortRevision || "dev"}）
            </div>
            <div className={`text-[11.5px] mt-1.5 ${ADMIN_CLS.muted}`}>
              构建时间：{formatUpdateTime(current.buildTime)}
            </div>
          </div>

          <div className={`rounded-xl p-4 ${ADMIN_CLS.subSurface}`}>
            <div className={`text-[11.5px] mb-1 ${ADMIN_CLS.muted}`}>
              远端最新提交（{status?.repo || "fu5502/my-homepage"} / {status?.branch || "main"}）
            </div>
            {latest ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[15px] font-semibold">{latest.shortRevision}</span>
                  {latest.url && (
                    <a
                      href={latest.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11.5px] text-[#A85000] dark:text-amber-400 hover:underline inline-flex items-center gap-0.5"
                    >
                      查看提交 <BiLinkExternal />
                    </a>
                  )}
                </div>
                <div className="text-[12px] mt-1 truncate" title={latest.message}>
                  {latest.message || "无提交说明"}
                </div>
                <div className={`text-[11.5px] mt-1 ${ADMIN_CLS.muted}`}>提交时间：{formatUpdateTime(latest.date)}</div>
              </>
            ) : (
              <div className={`text-[12px] ${ADMIN_CLS.muted}`}>暂未获取到远端版本信息</div>
            )}
          </div>
        </div>
      </BentoCard>

      <BentoCard className="p-5 space-y-4">
        <div>
          <h2 className="text-[14px] font-semibold">一键拉取更新（Docker / Watchtower）</h2>
          <p className={`text-[12.5px] mt-1 ${ADMIN_CLS.muted}`}>
            通知同机 Watchtower 拉取最新镜像并按现有环境变量与挂载卷重建容器，整个过程约 10~30 秒。
          </p>
        </div>

        {!status?.enabled ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 px-3.5 py-2.5 text-[12px] leading-relaxed">
              尚未检测到 <code className="font-mono">WATCHTOWER_HTTP_API_TOKEN</code>。启用旁路 Watchtower 容器并配置
              Token 后即可在此一键更新。
            </div>
            <button type="button" disabled className={ADMIN_CLS.btnAccent}>
              <BiCloudDownload className="w-4 h-4" /> 立即拉取并更新
            </button>
          </div>
        ) : updating ? (
          <button type="button" disabled className={ADMIN_CLS.btnAccent}>
            <BiRefresh className="w-4 h-4 animate-spin" /> 正在拉取更新…
          </button>
        ) : (
          <ConfirmButton
            label={
              <span className="inline-flex items-center gap-1.5">
                <BiCloudDownload className="w-4 h-4" /> 立即拉取并更新
              </span>
            }
            hint="将拉取最新镜像并重启容器，确定？"
            confirmText="确认更新"
            className={ADMIN_CLS.btnAccent}
            onConfirm={triggerUpdate}
          />
        )}
      </BentoCard>

      <BentoCard className="p-4">
        <details>
          <summary className="text-[13px] font-medium cursor-pointer">手动兜底更新命令</summary>
          <pre className={`mt-3 p-3 rounded-xl font-mono text-[12px] overflow-x-auto ${ADMIN_CLS.subSurface}`}>
            {"docker compose pull\ndocker compose up -d"}
          </pre>
        </details>
      </BentoCard>
    </div>
  );
}
