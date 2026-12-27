import { useEffect, useMemo, useRef, useState } from "react";
import { BiBookmarkPlus, BiCheckCircle, BiCopy, BiErrorCircle, BiUpload, BiX } from "react-icons/bi";

export function BookmarkImportModal({ isOpen, onClose, onImported }) {
  const [folders, setFolders] = useState([]);
  const [items, setItems] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [folderFilter, setFolderFilter] = useState("ALL");
  const [groupMode, setGroupMode] = useState("original");
  const [targetGroup, setTargetGroup] = useState("导入的书签");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    setNotice("");
  }, [isOpen]);

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (folderFilter !== "ALL" && item.group !== folderFilter) return false;
      if (skipDuplicates && item.duplicate) return false;
      return true;
    });
  }, [items, folderFilter, skipDuplicates]);

  if (!isOpen) return null;

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const html = await file.text();
      const res = await fetch("/api/admin/bookmarks-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "preview", html }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "解析失败");
      setFolders(data.folders || []);
      setItems(data.items || []);
      setFolderFilter("ALL");
      const defaults = new Set((data.items || []).filter((it) => !it.duplicate).map((it) => it.id));
      setSelectedIds(defaults);
      setNotice(`已解析 ${data.total} 条链接，其中检测到 ${data.duplicateCount} 条重复项`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  const toggleItem = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      visibleItems.forEach((it) => next.add(it.id));
      return next;
    });
  };

  const invertVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      visibleItems.forEach((it) => {
        if (next.has(it.id)) next.delete(it.id);
        else next.add(it.id);
      });
      return next;
    });
  };

  const commitImport = async () => {
    const chosen = items.filter((it) => selectedIds.has(it.id) && (!skipDuplicates || !it.duplicate));
    if (chosen.length === 0) {
      setError("请至少勾选一条要导入的书签");
      return;
    }

    const payload = chosen.map((it) => ({
      group: groupMode === "single" ? targetGroup.trim() || "导入的书签" : it.group,
      name: it.name,
      href: it.href,
      abbr: it.abbr,
    }));

    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/bookmarks-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "commit", items: payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "导入失败");
      onImported(data.groups, `已成功导入 ${data.added} 条书签`);
      setFolders([]);
      setItems([]);
      setSelectedIds(new Set());
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="导入浏览器书签"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 dark:border-gray-700">
          <h3 className="font-semibold text-base">导入浏览器书签（HTML）</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭导入弹窗"
            className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <BiX className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-gray-300 dark:border-gray-600 p-4">
            <div className="text-xs opacity-75">
              支持 Chrome / Edge / Firefox / Safari 导出的 Netscape 书签 HTML 文件（自动过滤非 http/https 链接）。
            </div>
            <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-theme-500 text-white text-xs hover:bg-theme-600 inline-flex items-center gap-1 shrink-0">
              <BiUpload /> {busy ? "处理中…" : "选择 HTML 文件"}
              <input
                type="file"
                accept=".html,.htm,text/html"
                className="hidden"
                disabled={busy}
                onChange={handleFilePick}
              />
            </label>
          </div>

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

          {items.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="opacity-70 shrink-0">目录筛选</span>
                  <select
                    className="flex-1 rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-xs py-1.5"
                    value={folderFilter}
                    onChange={(e) => setFolderFilter(e.target.value)}
                  >
                    <option value="ALL">全部目录（{items.length}）</option>
                    {folders.map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.name}（{f.count}）
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="opacity-70 shrink-0">分组策略</span>
                  <select
                    className="flex-1 rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-xs py-1.5"
                    value={groupMode}
                    onChange={(e) => setGroupMode(e.target.value)}
                  >
                    <option value="original">按原书签目录建组</option>
                    <option value="single">全部导入到指定分类</option>
                  </select>
                </div>

                {groupMode === "single" && (
                  <div className="sm:col-span-2 flex items-center gap-2">
                    <span className="opacity-70 shrink-0">目标分类名</span>
                    <input
                      className="flex-1 rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-xs py-1.5"
                      value={targetGroup}
                      onChange={(e) => setTargetGroup(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                  />
                  自动隐藏并跳过已存在 / 重复链接
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllVisible}
                    className="text-theme-600 dark:text-theme-400 hover:underline"
                  >
                    全选当前
                  </button>
                  <button
                    type="button"
                    onClick={invertVisible}
                    className="text-theme-600 dark:text-theme-400 hover:underline"
                  >
                    反选当前
                  </button>
                </div>
              </div>

              <ul className="divide-y divide-gray-100 dark:divide-gray-700 rounded-xl border border-gray-200 dark:border-gray-700 max-h-72 overflow-y-auto">
                {visibleItems.map((it) => (
                  <li key={it.id} className="flex items-center gap-3 px-3 py-2 text-xs">
                    <input type="checkbox" checked={selectedIds.has(it.id)} onChange={() => toggleItem(it.id)} />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{it.name}</div>
                      <div className="opacity-55 truncate">{it.href}</div>
                    </div>
                    <span className="shrink-0 rounded bg-gray-100 dark:bg-gray-700 px-2 py-0.5 text-[10px]">
                      {it.group}
                    </span>
                    {it.duplicate && (
                      <span
                        className="shrink-0 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 px-1.5 py-0.5 text-[10px]"
                        title={`重复：${it.existingGroup}`}
                      >
                        重复
                      </span>
                    )}
                  </li>
                ))}
                {visibleItems.length === 0 && <li className="p-4 text-center opacity-60">没有符合条件的条目</li>}
              </ul>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-200 dark:border-gray-700">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-sm"
          >
            取消
          </button>
          <button
            type="button"
            disabled={busy || items.length === 0}
            onClick={commitImport}
            className="px-4 py-1.5 rounded-lg bg-theme-500 text-white text-sm hover:bg-theme-600 disabled:opacity-50"
          >
            {busy ? "导入中…" : "确认导入"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function BookmarkletModal({ isOpen, onClose }) {
  const linkRef = useRef(null);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") setOrigin(window.location.origin);
  }, [isOpen]);

  const code = origin
    ? `javascript:(function(){var u=encodeURIComponent(location.href),t=encodeURIComponent(document.title);window.open('${origin}/admin/quick-add?url='+u+'&title='+t,'my_homepage_quick_add','width=540,height=700,resizable=yes,scrollbars=yes');})();`
    : "";

  useEffect(() => {
    if (isOpen && linkRef.current && code) {
      linkRef.current.setAttribute("href", code);
    }
  }, [isOpen, code]);

  if (!isOpen) return null;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="书签栏快捷收藏工具"
    >
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 dark:border-gray-700">
          <h3 className="font-semibold text-base">零安装快捷收藏（Bookmarklet）</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <BiX className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          <p className="opacity-75 text-xs leading-relaxed">
            无需安装浏览器扩展，全浏览器通用：把下方按钮拖到浏览器书签栏，浏览任意网页时点一下即可弹出本面板的快捷收藏小窗，自动查重并抓取图标。
          </p>

          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-theme-400/60 bg-theme-50/40 dark:bg-white/5 p-5">
            <a
              ref={linkRef}
              draggable
              onClick={(e) => e.preventDefault()}
              className="px-4 py-2 rounded-lg bg-theme-500 text-white font-medium inline-flex items-center gap-1.5 shadow cursor-grab active:cursor-grabbing"
            >
              <BiBookmarkPlus /> 收藏到我的导航
            </a>
            <span className="text-[11px] opacity-60">请按住拖动到浏览器书签栏（不要直接点击）</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="opacity-70">或手动复制书签 URL：</span>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1 text-theme-600 dark:text-theme-400 hover:underline"
              >
                <BiCopy /> {copied ? "已复制" : "复制代码"}
              </button>
            </div>
            <textarea
              readOnly
              rows={3}
              value={code}
              className="w-full rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-900 font-mono text-[11px]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
