import { useCallback, useEffect, useState } from "react";
import { BiGlobe, BiImage, BiSearch, BiUpload, BiX } from "react-icons/bi";

import { ADMIN_CLS, NoticeBanner, resolveIconPreviewSrc } from "./ui";

export { resolveIconPreviewSrc };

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
    if (isOpen && tab === "local") loadLocalAssets();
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="图标选择器"
    >
      <div className={`w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh] shadow-2xl ${ADMIN_CLS.card}`}>
        <div
          className={`flex items-center justify-between px-5 py-3.5 bg-[#FAF9F6] dark:bg-[#24211D] border-b ${ADMIN_CLS.divider}`}
        >
          <h3 className="font-semibold text-[14.5px]">可视化图标中心</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭图标选择器"
            className="p-1 rounded-lg text-[#78716C] hover:text-[#1C1917] dark:hover:text-[#F5F5F4] hover:bg-[#EFECE6] dark:hover:bg-[#2E2A25]"
          >
            <BiX className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-5 pt-3.5 flex-wrap">
          <div className={`inline-flex rounded-xl p-1 gap-1 flex-wrap ${ADMIN_CLS.subSurface}`}>
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium flex items-center gap-1 transition-colors ${
                  tab === t.key
                    ? "bg-[#292524] text-[#FAF9F6] dark:bg-[#F5F5F4] dark:text-[#1C1917]"
                    : "text-[#57534E] dark:text-[#A8A29E]"
                }`}
              >
                {t.icon} {t.label}
              </button>
            ))}
          </div>
          {(tab === "detected" || tab === "search") && (
            <label className="flex items-center gap-1.5 text-[11.5px] cursor-pointer">
              <input
                type="checkbox"
                checked={cacheLocally}
                onChange={(e) => setCacheLocally(e.target.checked)}
                className="rounded text-[#A85000] focus:ring-[#A85000]"
              />
              缓存到本地（推荐，防破图）
            </label>
          )}
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          <NoticeBanner error={error} notice={notice} />

          {tab === "detected" && (
            <div>
              {candidateIcons.length === 0 ? (
                <p className={`text-[13px] py-8 text-center ${ADMIN_CLS.muted}`}>
                  暂无站点探测图标。请先在 URL 旁点击「智能抓取」，或切换到「在线搜索」。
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
                      className={`flex flex-col items-center gap-2 p-3 rounded-xl ${ADMIN_CLS.subSurface} hover:border-[#A85000] transition`}
                    >
                      <div className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#FAF9F6] dark:bg-slate-200/90 border border-[#E7E4DC] dark:border-[#35302A] overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt={item.label} className="w-8 h-8 object-contain" />
                      </div>
                      <span className="text-[11px] truncate max-w-full">{item.label}</span>
                      {busyId === item.url && <span className="text-[10px] text-[#A85000]">缓存中…</span>}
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
                  className={`${ADMIN_CLS.input} flex-1`}
                  placeholder="输入英文关键词，如 docker、nas、github、home"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button type="submit" disabled={searching} className={`${ADMIN_CLS.btnPrimary} shrink-0`}>
                  {searching ? "搜索中…" : "搜索"}
                </button>
              </form>
              {results.length === 0 ? (
                <p className={`text-[12px] text-center py-8 ${ADMIN_CLS.muted}`}>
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
                      className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl ${ADMIN_CLS.subSurface} hover:border-[#A85000] transition`}
                      title={`${item.label} (${item.subtitle})`}
                    >
                      <div className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#FAF9F6] dark:bg-slate-200/90 border border-[#E7E4DC] dark:border-[#35302A] overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.previewUrl} alt={item.label} className="w-7 h-7 object-contain" loading="lazy" />
                      </div>
                      <span className="text-[11px] truncate max-w-full font-medium">{item.label}</span>
                      <span className={`text-[10px] truncate max-w-full ${ADMIN_CLS.muted}`}>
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
                <p className={`text-[13px] text-center py-8 ${ADMIN_CLS.muted}`}>加载中…</p>
              ) : localAssets.length === 0 ? (
                <p className={`text-[13px] text-center py-8 ${ADMIN_CLS.muted}`}>
                  本地图标库暂无文件，可先在「本地上传」或「在线搜索」中添加。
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
                      className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl ${ADMIN_CLS.subSurface} hover:border-[#A85000] transition`}
                      title={item.filename}
                    >
                      <div className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#FAF9F6] dark:bg-slate-200/90 border border-[#E7E4DC] dark:border-[#35302A] overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt={item.filename} className="w-7 h-7 object-contain" />
                      </div>
                      <span className="text-[10.5px] truncate max-w-full">{item.filename}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "upload" && (
            <div
              className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#D6D3CB] dark:border-[#3D3832] p-8 text-center ${ADMIN_CLS.subSurface}`}
            >
              <BiUpload className={`w-8 h-8 opacity-60 ${ADMIN_CLS.muted}`} />
              <div className="text-[13.5px] font-medium">选择本地图片上传至图标库</div>
              <p className={`text-[11.5px] ${ADMIN_CLS.muted}`}>
                支持 PNG / JPG / WEBP / GIF / SVG / ICO，上限 2MB（SVG 自动安全净化）
              </p>
              <label className={`${ADMIN_CLS.btnAccent} cursor-pointer`}>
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
