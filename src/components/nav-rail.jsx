import classNames from "classnames";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BiCollapseVertical, BiExpandVertical } from "react-icons/bi";

export default function NavRail({ groups = [], disableCollapse = false, allCollapsed = false, onToggleCollapseAll }) {
  const [mounted, setMounted] = useState(false);
  const [activeId, setActiveId] = useState(groups[0]?.anchorId || "");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || groups.length < 2 || typeof IntersectionObserver === "undefined") return undefined;

    const elements = groups.map((g) => document.getElementById(g.anchorId)).filter(Boolean);
    if (elements.length === 0) return undefined;

    const scrollRoot = document.getElementById("inner_wrapper") || null;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        root: scrollRoot,
        rootMargin: "-15% 0px -65% 0px",
        threshold: [0, 0.25, 0.5],
      },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [mounted, groups]);

  if (!mounted || !groups || groups.length < 2 || typeof document === "undefined") return null;

  const scrollToGroup = (anchorId) => {
    setActiveId(anchorId);
    const target = document.getElementById(anchorId);
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const rail = (
    <nav
      aria-label="分组目录"
      className="group/rail hidden xl:flex fixed left-2 top-1/2 -translate-y-1/2 z-40 flex-col gap-1 p-1.5 rounded-2xl liquid-glass-pill dark:border-white/10 dark:bg-theme-900/55 dark:shadow-lg dark:shadow-black/30 max-h-[75vh] overflow-y-auto opacity-95 hover:opacity-100 transition-all"
    >
      {!disableCollapse && onToggleCollapseAll && (
        <button
          type="button"
          onClick={onToggleCollapseAll}
          title={allCollapsed ? "全部展开" : "全部折叠"}
          aria-label={allCollapsed ? "全部展开" : "全部折叠"}
          className="flex items-center gap-2 px-1.5 py-1.5 mb-1 rounded-xl text-xs text-theme-700 dark:text-theme-200 hover:bg-theme-300/30 dark:hover:bg-white/10 border-b border-theme-300/20 dark:border-white/10"
        >
          {allCollapsed ? (
            <BiExpandVertical className="w-4 h-4 shrink-0" />
          ) : (
            <BiCollapseVertical className="w-4 h-4 shrink-0" />
          )}
          <span className="hidden group-hover/rail:inline whitespace-nowrap pr-1">
            {allCollapsed ? "全部展开" : "全部折叠"}
          </span>
        </button>
      )}
      {groups.map((g) => {
        const isActive = activeId === g.anchorId;
        return (
          <button
            key={g.key}
            type="button"
            onClick={() => scrollToGroup(g.anchorId)}
            title={g.name}
            aria-label={g.name}
            className={classNames(
              "flex items-center gap-2 px-1.5 py-1.5 rounded-xl text-left text-xs transition-all",
              isActive
                ? "text-slate-900 dark:text-white bg-white/45 dark:bg-white/15 font-medium"
                : "text-theme-700 dark:text-theme-300 hover:bg-white/30 dark:hover:bg-white/10",
            )}
          >
            <span
              className={classNames(
                "w-2 h-2 rounded-full shrink-0 transition-transform",
                isActive
                  ? "bg-blue-600 dark:bg-theme-300 ring-2 ring-white/80 dark:ring-0 scale-110"
                  : "bg-theme-500/45 dark:bg-theme-500/70",
              )}
            />
            <span className="hidden group-hover/rail:inline max-w-[140px] truncate pr-1">{g.name}</span>
          </button>
        );
      })}
    </nav>
  );

  return createPortal(rail, document.body);
}
