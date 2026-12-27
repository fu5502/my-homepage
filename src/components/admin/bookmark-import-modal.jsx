import { useEffect, useMemo, useRef, useState } from "react";
import { BiBookmarkPlus, BiCopy, BiUpload, BiX } from "react-icons/bi";

import { ADMIN_CLS, NoticeBanner } from "./ui";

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
      setSelectedIds(new Set((data.items || []).filter((it) => !it.duplicate).map((it) => it.id)));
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="导入浏览器书签"
    >
      <div className={`w-full max-w-3xl overflow-hidden flex flex-col max-h-[88vh] shadow-2xl ${ADMIN_CLS.card}`}>
        <div
          className={`flex items-center justify-between px-5 py-3.5 bg-[#FAF9F6] dark:bg-[#24211D] border-b ${ADMIN_CLS.divider}`}
        >
          <h3 className="font-semibold text-[14.5px]">导入浏览器书签（HTML）</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭导入弹窗"
            className="p-1 rounded-lg text-[#78716C] hover:text-[#1C1917] dark:hover:text-[#F5F5F4] hover:bg-[#EFECE6] dark:hover:bg-[#2E2A25]"
          >
            <BiX className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-[#D6D3CB] dark:border-[#3D3832] p-4 ${ADMIN_CLS.subSurface}`}
          >
            <div className={`text-[12px] ${ADMIN_CLS.muted}`}>
              支持 Chrome / Edge / Firefox / Safari 导出的 Netscape 书签 HTML 文件（自动过滤非 http/https 链接）。
            </div>
            <label className={`${ADMIN_CLS.btnAccent} cursor-pointer shrink-0`}>
              <BiUpload className="w-3.5 h-3.5" /> {busy ? "处理中…" : "选择 HTML 文件"}
              <input
                type="file"
                accept=".html,.htm,text/html"
                className="hidden"
                disabled={busy}
                onChange={handleFilePick}
              />
            </label>
          </div>

          <NoticeBanner error={error} notice={notice} />

          {items.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
                <div className="flex items-center gap-2">
                  <span className={`shrink-0 ${ADMIN_CLS.muted}`}>目录筛选</span>
                  <select
                    className={`${ADMIN_CLS.input} h-8 text-[12px] flex-1`}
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
                  <span className={`shrink-0 ${ADMIN_CLS.muted}`}>分组策略</span>
                  <select
                    className={`${ADMIN_CLS.input} h-8 text-[12px] flex-1`}
                    value={groupMode}
                    onChange={(e) => setGroupMode(e.target.value)}
                  >
                    <option value="original">按原书签目录建组</option>
                    <option value="single">全部导入到指定分类</option>
                  </select>
                </div>

                {groupMode === "single" && (
                  <div className="sm:col-span-2 flex items-center gap-2">
                    <span className={`shrink-0 ${ADMIN_CLS.muted}`}>目标分类名</span>
                    <input
                      className={`${ADMIN_CLS.input} h-8 text-[12px] flex-1`}
                      value={targetGroup}
                      onChange={(e) => setTargetGroup(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="rounded text-[#A85000] focus:ring-[#A85000]"
                  />
                  自动隐藏并跳过已存在 / 重复链接
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={selectAllVisible}
                    className="text-[#A85000] dark:text-amber-400 hover:underline"
                  >
                    全选当前
                  </button>
                  <button
                    type="button"
                    onClick={invertVisible}
                    className="text-[#A85000] dark:text-amber-400 hover:underline"
                  >
                    反选当前
                  </button>
                </div>
              </div>

              <ul
                className={`${ADMIN_CLS.divideList} rounded-xl border border-[#E7E4DC] dark:border-[#2E2A25] max-h-72 overflow-y-auto`}
              >
                {visibleItems.map((it) => (
                  <li key={it.id} className="flex items-center gap-3 px-3.5 py-2.5 text-[12px]">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(it.id)}
                      onChange={() => toggleItem(it.id)}
                      className="rounded text-[#A85000] focus:ring-[#A85000]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{it.name}</div>
                      <div className={`font-mono text-[11px] truncate ${ADMIN_CLS.muted}`}>{it.href}</div>
                    </div>
                    <span className={ADMIN_CLS.pillCount}>{it.group}</span>
                    {it.duplicate && (
                      <span
                        className="shrink-0 rounded-full bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/60 px-2 py-0.5 text-[10.5px]"
                        title={`重复：${it.existingGroup}`}
                      >
                        重复
                      </span>
                    )}
                  </li>
                ))}
                {visibleItems.length === 0 && (
                  <li className={`p-5 text-center ${ADMIN_CLS.muted}`}>没有符合条件的条目</li>
                )}
              </ul>
            </>
          )}
        </div>

        <div
          className={`flex items-center justify-end gap-2.5 px-5 py-3 bg-[#FAF9F6] dark:bg-[#24211D] border-t ${ADMIN_CLS.divider}`}
        >
          <button type="button" onClick={onClose} className={ADMIN_CLS.btnSecondary}>
            取消
          </button>
          <button
            type="button"
            disabled={busy || items.length === 0}
            onClick={commitImport}
            className={ADMIN_CLS.btnPrimary}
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
    if (isOpen && linkRef.current && code) linkRef.current.setAttribute("href", code);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="书签栏快捷收藏工具"
    >
      <div className={`w-full max-w-lg overflow-hidden shadow-2xl ${ADMIN_CLS.card}`}>
        <div
          className={`flex items-center justify-between px-5 py-3.5 bg-[#FAF9F6] dark:bg-[#24211D] border-b ${ADMIN_CLS.divider}`}
        >
          <h3 className="font-semibold text-[14.5px]">零安装快捷收藏（Bookmarklet）</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="p-1 rounded-lg text-[#78716C] hover:text-[#1C1917] dark:hover:text-[#F5F5F4] hover:bg-[#EFECE6] dark:hover:bg-[#2E2A25]"
          >
            <BiX className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className={`text-[12.5px] leading-relaxed ${ADMIN_CLS.muted}`}>
            无需安装浏览器扩展，全浏览器通用：把下方按钮拖到浏览器书签栏，浏览任意网页时点一下即可弹出本面板的快捷收藏小窗，自动查重并抓取图标。
          </p>

          <div
            className={`flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#A85000]/45 bg-amber-50/40 dark:bg-amber-950/20 p-5`}
          >
            <a
              ref={linkRef}
              draggable
              onClick={(e) => e.preventDefault()}
              className={`${ADMIN_CLS.btnAccent} cursor-grab active:cursor-grabbing`}
            >
              <BiBookmarkPlus className="w-4 h-4" /> 收藏到我的导航
            </a>
            <span className={`text-[11px] ${ADMIN_CLS.muted}`}>请按住拖动到浏览器书签栏（不要直接点击）</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className={ADMIN_CLS.muted}>或手动复制书签 URL：</span>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1 text-[#A85000] dark:text-amber-400 hover:underline font-medium"
              >
                <BiCopy /> {copied ? "已复制" : "复制代码"}
              </button>
            </div>
            <textarea readOnly rows={3} value={code} className={`${ADMIN_CLS.textarea} font-mono text-[11px]`} />
          </div>
        </div>
      </div>
    </div>
  );
}
