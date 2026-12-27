import { useCallback, useEffect, useMemo, useState } from "react";
import { BiCheckCircle, BiErrorCircle, BiImage, BiLock, BiTrash, BiUpload } from "react-icons/bi";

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

function InlineConfirm({ label, hint, confirmText = "确认", onConfirm, className }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  if (!armed) {
    return (
      <button type="button" className={className} onClick={() => setArmed(true)}>
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      {hint && <span className="opacity-70">{hint}</span>}
      <button
        type="button"
        className="px-2 py-0.5 rounded bg-red-500 text-white hover:bg-red-600"
        onClick={() => {
          setArmed(false);
          onConfirm();
        }}
      >
        {confirmText}
      </button>
      <button type="button" className="opacity-60 hover:opacity-100" onClick={() => setArmed(false)}>
        取消
      </button>
    </span>
  );
}

export default function AssetsPanel() {
  const [category, setCategory] = useState("icons");
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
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
    if (successCount > 0) setNotice(`已上传 ${successCount} 个文件`);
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
          disabled: false,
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

  const card = "p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow";

  return (
    <div className="space-y-6">
      <p className="text-sm opacity-60">
        集中管理保存在 <code>config/assets/</code>{" "}
        下的本地图标与壁纸。使用中的素材自动锁定防误删，可随时一键清理未使用文件。
      </p>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 px-3 py-2 text-sm">
          <BiErrorCircle className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-lg bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 px-3 py-2 text-sm">
          <BiCheckCircle className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCategory("icons")}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                category === "icons"
                  ? "bg-theme-500 text-white"
                  : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200"
              }`}
            >
              图标素材
            </button>
            <button
              type="button"
              onClick={() => setCategory("wallpapers")}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                category === "wallpapers"
                  ? "bg-theme-500 text-white"
                  : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200"
              }`}
            >
              背景壁纸
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-theme-500 text-white text-sm hover:bg-theme-600 inline-flex items-center gap-1">
              <BiUpload /> {uploading ? "上传中…" : category === "icons" ? "上传图标" : "上传壁纸"}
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
              <InlineConfirm
                label={
                  <span className="inline-flex items-center gap-1">
                    <BiTrash /> 清理未使用 ({unusedCount})
                  </span>
                }
                hint="删除全部未使用素材？"
                confirmText="确认清理"
                className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-700 text-red-600 dark:text-red-300 text-sm hover:bg-red-50 dark:hover:bg-red-900/20"
                onConfirm={cleanupUnused}
              />
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-4">
          {[
            ["all", `全部 (${items.length})`],
            ["used", `使用中 (${usedCount})`],
            ["unused", `未使用 (${unusedCount})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1 rounded text-xs ${
                filter === key
                  ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                  : "bg-gray-100 dark:bg-gray-700 opacity-80"
              }`}
            >
              {label}
            </button>
          ))}
          <input
            className="flex-1 min-w-[180px] rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-xs py-1.5"
            placeholder="按文件名或关联条目搜索…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <p className="text-sm opacity-60">加载中…</p>
      ) : filteredItems.length === 0 ? (
        <div className={`${card} text-center py-10 opacity-60 text-sm`}>
          <BiImage className="w-8 h-8 mx-auto mb-2 opacity-50" />
          暂无符合条件的{category === "icons" ? "图标" : "壁纸"}素材
        </div>
      ) : (
        <div
          className={
            category === "wallpapers"
              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3"
          }
        >
          {filteredItems.map((item) => (
            <div key={item.filename} className={`${card} flex flex-col gap-2.5`}>
              <div
                className={`relative rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-900/70 flex items-center justify-center ${
                  category === "wallpapers" ? "h-36" : "h-24"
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
                <div className="text-xs font-medium truncate" title={item.filename}>
                  {item.filename}
                </div>
                <div className="text-[11px] opacity-55">{formatBytes(item.size)}</div>
                {item.usedBy?.length > 0 && (
                  <div
                    className="text-[10px] text-emerald-700 dark:text-emerald-300 mt-1 line-clamp-2"
                    title={item.usedBy.join("\n")}
                  >
                    {item.usedBy.join("、")}
                  </div>
                )}
              </div>

              <div className="mt-auto flex items-center justify-between gap-2 pt-1 border-t border-gray-100 dark:border-gray-700">
                {category === "wallpapers" ? (
                  <button
                    type="button"
                    onClick={() => setAsWallpaper(item.url, item.filename)}
                    className="text-xs text-theme-600 dark:text-theme-400 hover:underline"
                  >
                    设为当前壁纸
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      navigator.clipboard?.writeText(item.url).then(() => setNotice(`已复制路径：${item.url}`))
                    }
                    className="text-xs text-theme-600 dark:text-theme-400 hover:underline"
                  >
                    复制路径
                  </button>
                )}

                {item.inUse ? (
                  <span className="text-[11px] opacity-40 inline-flex items-center gap-0.5" title="使用中不可删除">
                    <BiLock /> 已锁定
                  </span>
                ) : (
                  <InlineConfirm
                    label={
                      <span className="inline-flex items-center gap-0.5">
                        <BiTrash /> 删除
                      </span>
                    }
                    confirmText="删除"
                    className="text-xs text-red-500 hover:underline"
                    onConfirm={() => deleteSingle(item.filename)}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
