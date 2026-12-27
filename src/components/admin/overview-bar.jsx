import { useEffect, useState } from "react";
import { BiBookmark, BiCheck, BiImages, BiRefresh, BiServer } from "react-icons/bi";

import { ADMIN_CLS } from "./ui";

export default function OverviewBar({ activeTab, onSelectTab, refreshKey = 0 }) {
  const [stats, setStats] = useState({
    bookmarks: "—",
    services: "—",
    assets: "—",
    versionLabel: "检查中",
    versionTag: "",
    hasUpdate: null,
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [bmRes, svcRes, assetRes, updRes] = await Promise.all([
          fetch("/api/admin/bookmarks").catch(() => null),
          fetch("/api/admin/services").catch(() => null),
          fetch("/api/admin/assets").catch(() => null),
          fetch("/api/admin/update").catch(() => null),
        ]);

        const next = {
          bookmarks: "—",
          services: "—",
          assets: "—",
          versionLabel: "本地开发",
          versionTag: "",
          hasUpdate: null,
        };

        if (bmRes?.ok) {
          const data = await bmRes.json();
          next.bookmarks = Array.isArray(data) ? data.reduce((sum, g) => sum + (g.bookmarks?.length || 0), 0) : 0;
        }
        if (svcRes?.ok) {
          const data = await svcRes.json();
          next.services = Array.isArray(data) ? data.reduce((sum, g) => sum + (g.services?.length || 0), 0) : 0;
        }
        if (assetRes?.ok) {
          const data = await assetRes.json();
          next.assets = (data.icons?.length || 0) + (data.wallpapers?.length || 0);
        }
        if (updRes?.ok) {
          const data = await updRes.json();
          const rev = data.current?.version || data.current?.shortRevision || "";
          next.versionTag = rev && rev !== "dev" ? rev : "";
          next.hasUpdate = data.hasUpdate;
          if (data.hasUpdate === true) next.versionLabel = "有更新";
          else if (data.hasUpdate === false) next.versionLabel = "最新";
          else next.versionLabel = "本地开发";
        }

        if (alive) setStats(next);
      } catch (e) {
        // keep fallback display
      }
    })();

    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const cards = [
    {
      key: "bookmarks",
      label: "书签总数",
      value: stats.bookmarks,
      icon: <BiBookmark className="w-4 h-4" />,
      badgeCls:
        "bg-amber-50 dark:bg-amber-950/45 border border-amber-200/70 dark:border-amber-800/60 text-amber-700 dark:text-amber-300",
    },
    {
      key: "services",
      label: "服务数量",
      value: stats.services,
      icon: <BiServer className="w-4 h-4" />,
      badgeCls:
        "bg-stone-100 dark:bg-[#24211D] border border-stone-200/80 dark:border-[#35302A] text-[#44403C] dark:text-[#D6D3D1]",
    },
    {
      key: "assets",
      label: "本地素材",
      value: stats.assets,
      icon: <BiImages className="w-4 h-4" />,
      badgeCls:
        "bg-orange-50 dark:bg-orange-950/45 border border-orange-200/70 dark:border-orange-800/60 text-orange-700 dark:text-orange-300",
    },
    {
      key: "update",
      label: "系统版本",
      value: stats.versionLabel,
      tag: stats.versionTag,
      icon: stats.hasUpdate === true ? <BiRefresh className="w-4 h-4" /> : <BiCheck className="w-4 h-4" />,
      badgeCls:
        stats.hasUpdate === true
          ? "bg-amber-50 dark:bg-amber-950/45 border border-amber-200/70 dark:border-amber-800/60 text-amber-700 dark:text-amber-300"
          : "bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200/70 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300",
    },
  ];

  return (
    <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      {cards.map((c) => {
        const isActive = activeTab === c.key;
        return (
          <button
            key={c.key}
            type="button"
            onClick={() => onSelectTab?.(c.key)}
            className={`${ADMIN_CLS.card} px-4 py-3 flex items-center justify-between text-left ${
              isActive
                ? "ring-1 ring-[#A85000]/40 dark:ring-amber-500/40 border-[#A85000]/40 dark:border-amber-500/40"
                : "hover:border-[#D6D3CB] dark:hover:border-[#44403C]"
            }`}
          >
            <div className="min-w-0">
              <div className={`text-[12px] ${ADMIN_CLS.muted}`}>{c.label}</div>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <span className="text-[20px] sm:text-[22px] font-semibold tabular-nums leading-tight">{c.value}</span>
                {c.tag && (
                  <span
                    className={`font-mono text-[10.5px] px-1.5 py-0.5 rounded border ${
                      c.hasUpdate === true
                        ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60"
                        : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/60"
                    }`}
                  >
                    {c.tag}
                  </span>
                )}
              </div>
            </div>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${c.badgeCls}`}>{c.icon}</div>
          </button>
        );
      })}
    </section>
  );
}
