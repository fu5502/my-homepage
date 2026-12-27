import ResolvedIcon from "components/resolvedicon";
import { useRouter } from "next/router";
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BiChevronRight, BiCopy, BiFolderOpen, BiLinkExternal, BiPencil, BiTrash } from "react-icons/bi";
import { useSWRConfig } from "swr";
import { ContextMenuContext } from "utils/contexts/context-menu";

async function copyTextSafe(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

export default function CardContextMenu({ serviceGroups = [], bookmarkGroups = [] }) {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const { menu, closeMenu, toast, showToast } = useContext(ContextMenuContext);

  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState({ left: 0, top: 0 });
  const [moveOpen, setMoveOpen] = useState(false);
  const [flipSubmenu, setFlipSubmenu] = useState(false);
  const [armedDelete, setArmedDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMoveOpen(false);
    setArmedDelete(false);
    setBusy(false);
  }, [menu]);

  useLayoutEffect(() => {
    if (!menu || !mounted || typeof window === "undefined") return;
    const rect = menuRef.current?.getBoundingClientRect();
    const width = rect?.width || 228;
    const height = rect?.height || 260;
    const pad = 8;
    const left = Math.max(pad, Math.min(menu.x, window.innerWidth - width - pad));
    const top = Math.max(pad, Math.min(menu.y, window.innerHeight - height - pad));
    setCoords({ left, top });
    setFlipSubmenu(left + width + 188 > window.innerWidth - pad);
  }, [menu, mounted]);

  useEffect(() => {
    if (!menu) return undefined;

    const onKeyDown = (e) => {
      if (e.key === "Escape") closeMenu();
    };
    const onPointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        closeMenu();
      }
    };
    const onScrollOrResize = () => closeMenu();

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [menu, closeMenu]);

  if (!mounted || typeof document === "undefined") return null;

  const toastPortal = toast
    ? createPortal(
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-full border border-white/15 bg-slate-900/90 dark:bg-stone-100/95 text-white dark:text-stone-900 text-xs font-medium shadow-xl backdrop-blur-md pointer-events-none"
        >
          {toast}
        </div>,
        document.body,
      )
    : null;

  if (!menu) return toastPortal;

  const { kind, groupName, item } = menu;
  const isService = kind === "service";
  const endpoint = isService ? "/api/admin/services" : "/api/admin/bookmarks";
  const swrKey = isService ? "/api/services" : "/api/bookmarks";
  const groups = (isService ? serviceGroups : bookmarkGroups) || [];
  const hasHref = Boolean(item?.href && item.href !== "#");

  const handleOpen = () => {
    if (!hasHref) return;
    window.open(item.href, "_blank", "noopener,noreferrer");
    closeMenu();
  };

  const handleCopy = async () => {
    if (!hasHref) return;
    try {
      await copyTextSafe(item.href);
      showToast("已复制链接");
    } catch (e) {
      showToast("复制失败，请手动复制");
    }
    closeMenu();
  };

  const handleMove = async (targetGroup) => {
    if (!targetGroup || targetGroup === groupName || busy) return;
    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "move",
          oldGroup: groupName,
          name: item.name,
          targetGroup,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "移动失败");
      await mutate(swrKey);
      showToast(`已移动至「${targetGroup}」`);
      closeMenu();
    } catch (e) {
      showToast(e.message || "移动失败");
      setBusy(false);
    }
  };

  const handleEdit = () => {
    const tab = isService ? "services" : "bookmarks";
    closeMenu();
    router.push(
      `/admin?tab=${tab}&editGroup=${encodeURIComponent(groupName)}&editName=${encodeURIComponent(item.name)}`,
    );
  };

  const handleDelete = async () => {
    if (!armedDelete) {
      setArmedDelete(true);
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: groupName, name: item.name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "删除失败");
      await mutate(swrKey);
      showToast(`已删除「${item.name}」`);
      closeMenu();
    } catch (e) {
      showToast(e.message || "删除失败");
      setBusy(false);
    }
  };

  const rowCls =
    "w-full px-3 py-2 rounded-lg text-[12.5px] flex items-center gap-2.5 text-left text-slate-700 dark:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors disabled:opacity-40";

  const menuPortal = createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="卡片快捷菜单"
      style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-[110] w-[232px] rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/88 dark:bg-slate-900/88 backdrop-blur-xl shadow-2xl shadow-black/20 p-1.5 select-none"
    >
      {/* Header */}
      <div className="px-2.5 py-2 mb-1 flex items-center gap-2.5 border-b border-slate-200/70 dark:border-white/10">
        <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-200/90 flex items-center justify-center shrink-0 overflow-hidden">
          {item?.icon ? (
            <ResolvedIcon icon={item.icon} width={20} height={20} alt={item.name} />
          ) : (
            <span className="text-[10px] font-semibold text-slate-600">
              {String(item?.abbr || item?.name || "?")
                .slice(0, 2)
                .toUpperCase()}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate">{item?.name}</div>
          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
            {groupName}
            {item?.description ? ` · ${item.description}` : ""}
          </div>
        </div>
      </div>

      {/* Actions */}
      {hasHref && (
        <>
          <button type="button" role="menuitem" onClick={handleOpen} className={rowCls}>
            <BiLinkExternal className="w-4 h-4 shrink-0 opacity-75" />
            <span>新标签页打开</span>
          </button>
          <button type="button" role="menuitem" onClick={handleCopy} className={rowCls}>
            <BiCopy className="w-4 h-4 shrink-0 opacity-75" />
            <span>复制链接</span>
          </button>
        </>
      )}

      {/* Move Submenu */}
      <div className="relative" onMouseEnter={() => setMoveOpen(true)} onMouseLeave={() => setMoveOpen(false)}>
        <button
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={moveOpen}
          onClick={() => setMoveOpen((v) => !v)}
          className={`${rowCls} justify-between`}
        >
          <span className="inline-flex items-center gap-2.5">
            <BiFolderOpen className="w-4 h-4 shrink-0 opacity-75" />
            <span>移动到</span>
          </span>
          <BiChevronRight className="w-4 h-4 opacity-60" />
        </button>

        {moveOpen && groups.length > 0 && (
          <div
            role="menu"
            aria-label="选择目标分组"
            className={`absolute top-0 ${
              flipSubmenu ? "right-full mr-1" : "left-full ml-1"
            } w-[188px] max-h-64 overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/92 dark:bg-slate-900/92 backdrop-blur-xl shadow-2xl shadow-black/20 p-1.5`}
          >
            {groups.map((g) => {
              const isCurrent = g.name === groupName;
              return (
                <button
                  key={g.name}
                  type="button"
                  role="menuitem"
                  disabled={isCurrent || busy}
                  onClick={() => handleMove(g.name)}
                  className={`${rowCls} justify-between`}
                >
                  <span className="truncate">{g.name}</span>
                  {isCurrent && <span className="text-[10px] opacity-60 shrink-0">当前</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <button type="button" role="menuitem" onClick={handleEdit} className={rowCls}>
        <BiPencil className="w-4 h-4 shrink-0 opacity-75" />
        <span>快速编辑</span>
      </button>

      <div className="my-1 border-t border-slate-200/70 dark:border-white/10" />

      <button
        type="button"
        role="menuitem"
        disabled={busy}
        onClick={handleDelete}
        className={`w-full px-3 py-2 rounded-lg text-[12.5px] flex items-center gap-2.5 text-left transition-colors ${
          armedDelete
            ? "bg-rose-600 text-white hover:bg-rose-700 font-medium"
            : "text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
        }`}
      >
        <BiTrash className="w-4 h-4 shrink-0" />
        <span className="truncate">{armedDelete ? "再次点击确认删除" : "删除"}</span>
      </button>
    </div>,
    document.body,
  );

  return (
    <>
      {menuPortal}
      {toastPortal}
    </>
  );
}
