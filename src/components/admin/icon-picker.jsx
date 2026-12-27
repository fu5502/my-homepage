import { useCallback, useEffect, useState } from "react";
import { BiCheckCircle, BiErrorCircle, BiGlobe, BiImage, BiSearch, BiUpload, BiX } from "react-icons/bi";

export function resolveIconPreviewSrc(icon) {
  const val = String(icon || "").trim();
  if (!val) return "";
  if (val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/")) return val;
  if (val.startsWith("sh-")) {
    const clean = val.replace(/^sh-/, "").replace(/\.(svg|png|webp)$/i, "");
    const ext = val.endsWith(".svg") ? "svg" : val.endsWith(".webp") ? "webp" : "png";
    return `https://cdn.jsdelivr.net/gh/selfhst/icons@main/${ext}/${clean}.${ext}`;
  }
  if (val.startsWith("mdi-")) {
    const clean = val
      .replace(/^mdi-/, "")
      .replace(/\.svg$/i, "")
      .replace(/-[a-f0-9]{6}$/i, "");
    return `https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/${clean}.svg`;
  }
  if (val.startsWith("si-")) {
    const clean = val
      .replace(/^si-/, "")
      .replace(/\.svg$/i, "")
      .replace(/-[a-f0-9]{6}$/i, "");
    return `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${clean}.svg`;
  }
  if (val.endsWith(".svg")) {
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/${val.replace(/\.svg$/i, "")}.svg`;
  }
  if (val.endsWith(".webp")) {
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/webp/${val.replace(/\.webp$/i, "")}.webp`;
  }
  if (val.endsWith(".png")) {
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${val.replace(/\.png$/i, "")}.png`;
  }
  return "";
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
}

export default function IconPicker({ isOpen, onClose, onSelect, candidateIcons = [], initialQuery = "" }) {
  const [tab, setTab] = useState(candidateIcons.length > 0 ? "detected" : "search");
  const [query, setQuery] = useState(initialQuery);
  const [cacheLocally, setCacheLocally] = useState(true);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState([]);
  const [localAssets, setLocalAssets] = useState([]);
  const [loadingLocal, setLoadingLocal] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    setNotice("");
    setTab(candidateIcons.length > 0 ? "detected" : "search");
    if (initialQuery) setQuery(initialQuery);
  }, [isOpen, candidateIcons.length, initialQuery]);

  const loadLocalAssets = useCallback(async () => {
    setLoadingLocal(true);
    setError("");
    try {
      const res = await fetch("/api/admin/assets?category=icons");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "加载本地图标失败");
      setLocalAssets(data.items || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingLocal(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && tab === "local") {
      loadLocalAssets();
    }
  }, [isOpen, tab, loadLocalAssets]);

  if (!isOpen) return null;

  const doSearch = async (e) => {
    if (e) e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearching(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/icons?q=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "搜索失败");
      setResults(data.results || []);
    } catch (e2) {
      setError(e2.message);
    } finally {
      setSearching(false);
    }
  };

  const applyRemoteIcon = async (item) => {
    if (item.alreadyLocal || !cacheLocally) {
      onSelect(item.onlineValue || item.previewUrl);
      onClose();
      return;
    }

    setBusyId(item.id || item.previewUrl);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cache-url",
          category: "icons",
          url: item.previewUrl,
          nameHint: item.cacheHint || item.label || "icon",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "缓存图标到本地失败");
      setNotice(`已缓存到本地：${data.filename}`);
      onSelect(data.url);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId("");
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyId("upload");
    setError("");
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await fetch("/api/admin/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upload",
          category: "icons",
          filename: file.name,
          mimeType: file.type,
          dataBase64,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "上传失败");
      onSelect(data.url);
      onClose();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusyId("");
      e.target.value = "";
    }
  };

  const tabs = [
    { key: "detected", label: `站点探测 (${candidateIcons.length})`, icon: <BiGlobe /> },
    { key: "search", label: "在线搜索", icon: <BiSearch /> },
    { key: "local", label: "本地素材库", icon: <BiImage /> },
    { key: "upload", label: "本地上传", icon: <BiUpload /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="图标选择器"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 dark:border-gray-700">
          <h3 className="font-semibold text-base">可视化图标中心</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭图标选择器"
            className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <BiX className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-5 pt-3 flex-wrap">
          <div className="flex gap-1.5 flex-wrap">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 ${
                  tab === t.key
                    ? "bg-theme-500 text-white"
                    : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600"
                }`}
              >
                {t.icon} {t.label}
              </button>
            ))}
          </div>
          {(tab === "detected" || tab === "search") && (
            <label className="flex items-center gap-1.5 text-xs opacity-80 cursor-pointer">
              <input type="checkbox" checked={cacheLocally} onChange={(e) => setCacheLocally(e.target.checked)} />
              缓存到本地（推荐，防破图）
            </label>
          )}
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 px-3 py-2 text-xs">
              <BiErrorCircle className="shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 rounded-lg bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 px-3 py-2 text-xs">
              <BiCheckCircle className="shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {tab === "detected" && (
            <div>
              {candidateIcons.length === 0 ? (
                <p className="text-sm opacity-60 py-6 text-center">
                  暂无站点探测图标。请先在表单 URL 旁点击「智能抓取」，或切换到「在线搜索」。
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {candidateIcons.map((item) => (
                    <button
                      key={item.url}
                      type="button"
                      disabled={Boolean(busyId)}
                      onClick={() =>
                        applyRemoteIcon({
                          id: item.url,
                          label: item.label,
                          previewUrl: item.url,
                          onlineValue: item.url,
                          cacheHint: "favicon",
                        })
                      }
                      className="flex flex-col items-center gap-2 p-3 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-theme-500 hover:bg-theme-50/40 dark:hover:bg-white/5 transition"
                    >
                      <div className="w-10 h-10 flex items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-900/60 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt={item.label} className="w-8 h-8 object-contain" />
                      </div>
                      <span className="text-[11px] truncate max-w-full opacity-80">{item.label}</span>
                      {busyId === item.url && <span className="text-[10px] text-theme-500">缓存中…</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "search" && (
            <div className="space-y-4">
              <form onSubmit={doSearch} className="flex gap-2">
                <input
                  className="flex-1 rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-sm"
                  placeholder="输入英文关键词，如 docker、nas、github、home"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="px-4 py-2 rounded-lg bg-theme-500 text-white text-sm hover:bg-theme-600 disabled:opacity-50 shrink-0"
                >
                  {searching ? "搜索中…" : "搜索"}
                </button>
              </form>
              {results.length === 0 ? (
                <p className="text-xs opacity-60 text-center py-6">
                  输入关键词后检索本地缓存、selfh.st、dashboard-icons 与 Iconify 图标库。
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {results.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={Boolean(busyId)}
                      onClick={() => applyRemoteIcon(item)}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-theme-500 hover:bg-theme-50/40 dark:hover:bg-white/5 transition"
                      title={`${item.label} (${item.subtitle})`}
                    >
                      <div className="w-10 h-10 flex items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-900/60 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.previewUrl} alt={item.label} className="w-7 h-7 object-contain" loading="lazy" />
                      </div>
                      <span className="text-[11px] truncate max-w-full font-medium">{item.label}</span>
                      <span className="text-[10px] opacity-50 truncate max-w-full">
                        {busyId === item.id ? "缓存中…" : item.subtitle}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "local" && (
            <div>
              {loadingLocal ? (
                <p className="text-sm opacity-60 text-center py-6">加载中…</p>
              ) : localAssets.length === 0 ? (
                <p className="text-sm opacity-60 text-center py-6">
                  本地图标库暂无文件，可先在「上传」或「在线搜索」中添加。
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {localAssets.map((item) => (
                    <button
                      key={item.filename}
                      type="button"
                      onClick={() => {
                        onSelect(item.url);
                        onClose();
                      }}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-theme-500 hover:bg-theme-50/40 dark:hover:bg-white/5 transition"
                      title={item.filename}
                    >
                      <div className="w-10 h-10 flex items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-900/60 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt={item.filename} className="w-7 h-7 object-contain" />
                      </div>
                      <span className="text-[10px] truncate max-w-full opacity-80">{item.filename}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "upload" && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-gray-300 dark:border-gray-600 p-8 text-center">
              <BiUpload className="w-8 h-8 opacity-60" />
              <div className="text-sm font-medium">选择本地图片上传至图标库</div>
              <p className="text-xs opacity-60">
                支持 PNG / JPG / WEBP / GIF / SVG / ICO，上限 2MB（SVG 自动安全净化）
              </p>
              <label className="cursor-pointer px-4 py-2 rounded-lg bg-theme-500 text-white text-sm hover:bg-theme-600">
                {busyId === "upload" ? "上传中…" : "选择文件"}
                <input
                  type="file"
                  accept="image/*,.svg,.ico"
                  className="hidden"
                  disabled={busyId === "upload"}
                  onChange={handleUpload}
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
