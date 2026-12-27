import { useCallback, useEffect, useMemo, useState } from "react";
import { BiCloudDownload, BiImage, BiLock, BiTrash, BiUpload } from "react-icons/bi";

import { ADMIN_CLS, BentoCard, ConfirmButton, NoticeBanner } from "./ui";

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`读取文件失败：${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function AssetsPanel({ onDataChanged }) {
  const [category, setCategory] = useState("icons");
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [localizing, setLocalizing] = useState(false);
  const [localizeFailed, setLocalizeFailed] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (cat) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/assets?category=${encodeURIComponent(cat)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "加载素材库失败");
      setItems(data.items || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(category);
  }, [category, load]);

  const handleUploadFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    setError("");
    setNotice("");
    let successCount = 0;
    const errors = [];

    for (const file of files) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const dataBase64 = await readFileAsBase64(file);
        // eslint-disable-next-line no-await-in-loop
        const res = await fetch("/api/admin/assets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "upload",
            category,
            filename: file.name,
            mimeType: file.type,
            dataBase64,
          }),
        });
        // eslint-disable-next-line no-await-in-loop
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "上传失败");
        successCount += 1;
      } catch (err) {
        errors.push(`${file.name}: ${err.message}`);
      }
    }

    e.target.value = "";
    setUploading(false);
    if (successCount > 0) {
      setNotice(`已上传 ${successCount} 个文件`);
      onDataChanged?.();
    }
    if (errors.length > 0) setError(errors.join("；"));
    await load(category);
  };

  const deleteSingle = async (filename) => {
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/assets", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, filename }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "删除失败");
      setNotice(`已删除 ${filename}`);
      onDataChanged?.();
      await load(category);
    } catch (e) {
      setError(e.message);
    }
  };

  const cleanupUnused = async () => {
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/assets", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, unusedOnly: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "清理失败");
      setNotice(`已清理 ${data.deleted?.length || 0} 个未使用素材（保留 ${data.skippedInUse || 0} 个使用中素材）`);
      onDataChanged?.();
      await load(category);
    } catch (e) {
      setError(e.message);
    }
  };

  const setAsWallpaper = async (url, filename) => {
    setError("");
    setNotice("");
    try {
      const getRes = await fetch("/api/admin/settings");
      if (!getRes.ok) throw new Error("读取全局设置失败");
      const current = await getRes.json();
      const prevBg =
        typeof current.background === "string"
          ? { image: current.background }
          : current.background && typeof current.background === "object"
            ? { ...current.background }
            : {};
      const nextPayload = {
        ...current,
        background: {
          ...prevBg,
          image: url,
        },
      };
      delete nextPayload.background.disabled;
      const saveRes = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextPayload),
      });
      const saveData = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) throw new Error(saveData.error || "应用壁纸失败");
      setNotice(`已将「${filename}」设为当前背景壁纸${saveData.revalidated ? "，首页已刷新" : ""}`);
      await load(category);
    } catch (e) {
      setError(e.message);
    }
  };

  const localizeIcons = async () => {
    setLocalizing(true);
    setError("");
    setNotice("");
    setLocalizeFailed([]);
    try {
      const res = await fetch("/api/admin/localize-icons", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "图标本地化失败");
      setNotice(
        `已完成本地化：更新 ${data.updatedRefs || 0} 处引用，新增 ${data.downloadedCount || 0} 个本地图标，跳过 ${data.alreadyLocal || 0} 个已本地图标${
          data.failed?.length ? `（${data.failed.length} 处失败，已保留原链接）` : ""
        }`,
      );
      if (Array.isArray(data.failed) && data.failed.length > 0) {
        setLocalizeFailed(data.failed);
      }
      onDataChanged?.();
      await load("icons");
    } catch (e) {
      setError(e.message);
    } finally {
      setLocalizing(false);
    }
  };

  const unusedCount = useMemo(() => items.filter((item) => !item.inUse).length, [items]);
  const usedCount = items.length - unusedCount;

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "used" && !item.inUse) return false;
      if (filter === "unused" && item.inUse) return false;
      if (!q) return true;
      return (
        item.filename.toLowerCase().includes(q) || (item.usedBy || []).some((label) => label.toLowerCase().includes(q))
      );
    });
  }, [items, filter, keyword]);

  return (
    <div className="space-y-4">
      <NoticeBanner
        error={error}
        notice={notice}
        warning={localizeFailed.length > 0 ? `有 ${localizeFailed.length} 处外链图标下载失败，已保留原始地址` : ""}
      />

      {localizeFailed.length > 0 && (
        <BentoCard className="p-4">
          <details>
            <summary className="text-[12.5px] font-medium text-amber-800 dark:text-amber-300 cursor-pointer">
              查看下载失败的图标明细（{localizeFailed.length}）
            </summary>
            <ul className={`mt-2.5 text-[11.5px] space-y-1 max-h-48 overflow-y-auto ${ADMIN_CLS.muted}`}>
              {localizeFailed.map((f, idx) => (
                // eslint-disable-next-line react/no-array-index-key
                <li key={`${f.source}-${idx}`} className="truncate" title={f.url}>
                  <span className="font-medium text-[#1C1917] dark:text-[#F5F5F4]">{f.source}</span>：{f.reason}
                </li>
              ))}
            </ul>
          </details>
        </BentoCard>
      )}

      <BentoCard className="p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className={`inline-flex rounded-xl p-1 gap-1 ${ADMIN_CLS.subSurface}`}>
            <button
              type="button"
              onClick={() => setCategory("icons")}
              className={`px-3.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
                category === "icons"
                  ? "bg-[#292524] text-[#FAF9F6] dark:bg-[#F5F5F4] dark:text-[#1C1917]"
                  : "text-[#57534E] dark:text-[#A8A29E]"
              }`}
            >
              图标素材
            </button>
            <button
              type="button"
              onClick={() => setCategory("wallpapers")}
              className={`px-3.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
                category === "wallpapers"
                  ? "bg-[#292524] text-[#FAF9F6] dark:bg-[#F5F5F4] dark:text-[#1C1917]"
                  : "text-[#57534E] dark:text-[#A8A29E]"
              }`}
            >
              背景壁纸
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {category === "icons" &&
              (localizing ? (
                <button type="button" disabled className={ADMIN_CLS.btnSecondary}>
                  <BiCloudDownload className="w-3.5 h-3.5 animate-pulse" /> 本地化中…
                </button>
              ) : (
                <ConfirmButton
                  label={
                    <span className="inline-flex items-center gap-1">
                      <BiCloudDownload className="w-3.5 h-3.5" /> 一键本地化现有图标
                    </span>
                  }
                  hint="下载所有外链图标并写回 YAML？"
                  confirmText="开始本地化"
                  className={ADMIN_CLS.btnSecondary}
                  onConfirm={localizeIcons}
                />
              ))}
            <label className={`${ADMIN_CLS.btnAccent} cursor-pointer`}>
              <BiUpload className="w-3.5 h-3.5" />{" "}
              {uploading ? "上传中…" : category === "icons" ? "上传图标" : "上传壁纸"}
              <input
                type="file"
                accept="image/*,.svg,.ico"
                multiple
                className="hidden"
                disabled={uploading}
                onChange={handleUploadFiles}
              />
            </label>
            {unusedCount > 0 && (
              <ConfirmButton
                label={
                  <span className="inline-flex items-center gap-1">
                    <BiTrash className="w-3.5 h-3.5" /> 清理未使用 ({unusedCount})
                  </span>
                }
                hint="删除全部未使用素材？"
                confirmText="确认清理"
                className="h-9 px-3 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-[12px] font-medium hover:bg-rose-100 dark:hover:bg-rose-950/50"
                onConfirm={cleanupUnused}
              />
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            ["all", `全部 (${items.length})`],
            ["used", `使用中 (${usedCount})`],
            ["unused", `未使用 (${unusedCount})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors ${
                filter === key
                  ? "bg-[#292524] text-[#FAF9F6] dark:bg-[#F5F5F4] dark:text-[#1C1917]"
                  : "bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E4E0D8] dark:border-[#35302A] text-[#57534E] dark:text-[#A8A29E]"
              }`}
            >
              {label}
            </button>
          ))}
          <input
            className={`${ADMIN_CLS.input} h-8 flex-1 min-w-[200px] text-[12px]`}
            placeholder="按文件名或关联条目搜索…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
      </BentoCard>

      {loading ? (
        <BentoCard className="p-8 text-center text-sm opacity-60">加载素材库中…</BentoCard>
      ) : filteredItems.length === 0 ? (
        <BentoCard className={`p-10 text-center text-[13px] ${ADMIN_CLS.muted}`}>
          <BiImage className="w-8 h-8 mx-auto mb-2 opacity-50" />
          暂无符合条件的{category === "icons" ? "图标" : "壁纸"}素材
        </BentoCard>
      ) : (
        <div
          className={
            category === "wallpapers"
              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5"
          }
        >
          {filteredItems.map((item) => (
            <BentoCard key={item.filename} className="p-3 flex flex-col gap-2.5">
              <div
                className={`relative rounded-xl overflow-hidden flex items-center justify-center border border-[#ECE9E1] dark:border-[#2A2622] ${
                  category === "wallpapers"
                    ? "h-36 bg-[#F2EFE9] dark:bg-[#141210]"
                    : "h-24 bg-[#FAF9F6] dark:bg-slate-200/90"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.url}
                  alt={item.filename}
                  className={
                    category === "wallpapers" ? "w-full h-full object-cover" : "max-h-14 max-w-14 object-contain"
                  }
                  loading="lazy"
                />
                {item.inUse && (
                  <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10px] font-medium text-white">
                    <BiLock className="w-3 h-3" /> 使用中
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <div className="text-[12px] font-medium truncate" title={item.filename}>
                  {item.filename}
                </div>
                <div className={`font-mono text-[10.5px] ${ADMIN_CLS.muted}`}>{formatBytes(item.size)}</div>
                {item.usedBy?.length > 0 && (
                  <div
                    className="text-[10.5px] text-emerald-700 dark:text-emerald-300 mt-1 line-clamp-2"
                    title={item.usedBy.join("\n")}
                  >
                    {item.usedBy.join("、")}
                  </div>
                )}
              </div>

              <div className={`mt-auto flex items-center justify-between gap-2 pt-2 border-t ${ADMIN_CLS.divider}`}>
                {category === "wallpapers" ? (
                  <button
                    type="button"
                    onClick={() => setAsWallpaper(item.url, item.filename)}
                    className="text-[11.5px] font-medium text-[#A85000] dark:text-amber-400 hover:underline"
                  >
                    设为当前壁纸
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      navigator.clipboard?.writeText(item.url).then(() => setNotice(`已复制路径：${item.url}`))
                    }
                    className="text-[11.5px] font-medium text-[#A85000] dark:text-amber-400 hover:underline"
                  >
                    复制路径
                  </button>
                )}

                {item.inUse ? (
                  <span className={`text-[11px] inline-flex items-center gap-0.5 opacity-60 ${ADMIN_CLS.muted}`}>
                    <BiLock /> 已锁定
                  </span>
                ) : (
                  <ConfirmButton
                    label="删除"
                    confirmText="删除"
                    className={ADMIN_CLS.btnRowDanger}
                    onConfirm={() => deleteSingle(item.filename)}
                  />
                )}
              </div>
            </BentoCard>
          ))}
        </div>
      )}
    </div>
  );
}
