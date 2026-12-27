import { useState } from "react";
import { BiDownload, BiUpload } from "react-icons/bi";

import { ADMIN_CLS, BentoCard, ConfirmButton, NoticeBanner } from "./ui";

export default function BackupPanel({ onDataChanged }) {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [includeAssets, setIncludeAssets] = useState(true);

  const exportBackup = async () => {
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/backup?includeAssets=${includeAssets ? "1" : "0"}`);
      if (!res.ok) throw new Error("导出失败");
      const text = await res.text();
      const bundle = JSON.parse(text);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const disp = res.headers.get("Content-Disposition") || "";
      const m = disp.match(/filename="?([^";]+)"?/);
      a.download = m ? m[1] : `my-homepage-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const fileCount = bundle.files ? Object.keys(bundle.files).length : 0;
      setNotice(`已生成备份（含 ${fileCount} 个文件），浏览器已开始下载`);
    } catch (e) {
      setError(e.message);
    }
  };

  const onPick = (e) => {
    const f = e.target.files && e.target.files[0];
    setRestoreFile(f || null);
    setError("");
    setNotice("");
  };

  const restore = async () => {
    if (!restoreFile) {
      setError("请先选择一个备份文件");
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const text = await restoreFile.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== "object" || !data.files || typeof data.files !== "object") {
        throw new Error("文件不是有效的备份（缺少 files 字段）");
      }
      const res = await fetch("/api/admin/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: data.files }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "还原失败");
      }
      const d = await res.json();
      setNotice(`已还原：${d.files.join("、")}${d.revalidated ? "，首页已刷新" : "（首页缓存未刷新，可手动刷新）"}`);
      setRestoreFile(null);
      const input = document.getElementById("restore-input");
      if (input) input.value = "";
      onDataChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <NoticeBanner error={error} notice={notice} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BentoCard className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <h2 className="text-[14px] font-semibold">导出完整备份</h2>
            <p className={`text-[12.5px] leading-relaxed ${ADMIN_CLS.muted}`}>
              将当前实例的全部配置文件打包为单个 JSON 文件，可用于迁移或灾难恢复。凭证与域名等环境变量不在备份范围内。
            </p>
            <label className="flex items-center gap-2 text-[12.5px] pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAssets}
                onChange={(e) => setIncludeAssets(e.target.checked)}
                className="rounded text-[#A85000] focus:ring-[#A85000]"
              />
              <span>
                包含本地素材库（<code className="font-mono text-[11px]">icons</code> 与{" "}
                <code className="font-mono text-[11px]">wallpapers</code>）
              </span>
            </label>
          </div>
          <div className={`pt-3 border-t ${ADMIN_CLS.divider}`}>
            <button type="button" onClick={exportBackup} className={ADMIN_CLS.btnAccent}>
              <BiDownload className="w-4 h-4" /> 导出备份文件
            </button>
          </div>
        </BentoCard>

        <BentoCard className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <h2 className="text-[14px] font-semibold">从备份文件还原</h2>
            <p className={`text-[12.5px] leading-relaxed ${ADMIN_CLS.muted}`}>
              选择之前导出的 JSON 快照覆盖当前配置；还原前会自动保留原有 <code>.bak</code> 文件，便于回退。
            </p>
            <div
              className={`rounded-xl p-3 border border-dashed border-[#D6D3CB] dark:border-[#3D3832] ${ADMIN_CLS.subSurface}`}
            >
              <input
                id="restore-input"
                type="file"
                accept=".json,application/json"
                onChange={onPick}
                className="text-[12px] w-full"
              />
              {restoreFile && (
                <p className={`text-[11px] mt-1.5 ${ADMIN_CLS.muted}`}>
                  已选择：{restoreFile.name}（{Math.max(1, Math.round(restoreFile.size / 1024))} KB）
                </p>
              )}
            </div>
          </div>
          <div className={`pt-3 border-t ${ADMIN_CLS.divider} flex items-center gap-2`}>
            <ConfirmButton
              label={
                <span className="inline-flex items-center gap-1.5">
                  <BiUpload className="w-4 h-4" /> {busy ? "还原中…" : "还原备份"}
                </span>
              }
              hint="将覆盖当前配置，确定？"
              confirmText="确定还原"
              className={ADMIN_CLS.btnPrimary}
              onConfirm={restore}
            />
          </div>
        </BentoCard>
      </div>
    </div>
  );
}
