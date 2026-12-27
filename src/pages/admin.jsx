import AssetsPanel from "components/admin/assets-panel";
import BackupPanel from "components/admin/backup-panel";
import BookmarksPanel from "components/admin/bookmarks-panel";
import OverviewBar from "components/admin/overview-bar";
import ServicesPanel from "components/admin/services-panel";
import SettingsPanel from "components/admin/settings-panel";
import SitePanel from "components/admin/site-panel";
import { ADMIN_CLS, ConfirmButton } from "components/admin/ui";
import UpdatePanel from "components/admin/update-panel";
import { signOut } from "next-auth/react";
import dynamic from "next/dynamic";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useContext, useEffect, useState } from "react";
import { BiBook, BiHomeAlt, BiLogOut, BiMoon, BiSun } from "react-icons/bi";
import { ThemeContext } from "utils/contexts/theme";

const GITHUB_REPO_URL = "https://github.com/fu5502/my-homepage";
const Version = dynamic(() => import("components/version"), { ssr: false });

const NAV_TABS = [
  ["bookmarks", "书签链接"],
  ["services", "服务分组"],
  ["assets", "素材库"],
  ["site", "站点信息"],
  ["settings", "全局设置"],
  ["backup", "数据备份"],
  ["update", "系统更新"],
];

export default function Admin() {
  const router = useRouter();
  const { theme, setTheme } = useContext(ThemeContext);
  const [tab, setTab] = useState("bookmarks");
  const [initialEdit, setInitialEdit] = useState(null);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);

  const isDark = theme === "dark";
  const bumpStats = () => setStatsRefreshKey((k) => k + 1);

  useEffect(() => {
    if (!router.isReady) return;
    const qTab = typeof router.query.tab === "string" ? router.query.tab : "";
    const qGroup = typeof router.query.editGroup === "string" ? router.query.editGroup : "";
    const qName = typeof router.query.editName === "string" ? router.query.editName : "";
    if (qTab && NAV_TABS.some(([k]) => k === qTab)) {
      setTab(qTab);
    }
    if (qGroup && qName && (qTab === "bookmarks" || qTab === "services")) {
      setInitialEdit({ tab: qTab, group: qGroup, name: qName });
    }
  }, [router.isReady, router.query.tab, router.query.editGroup, router.query.editName]);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove("dark", "scheme-dark", "scheme-light");
    html.classList.toggle("dark", isDark);
    html.classList.add(isDark ? "scheme-dark" : "scheme-light");
  }, [isDark]);

  return (
    <div className={ADMIN_CLS.canvas}>
      <Head>
        <title>后台管理 · 我的导航面板</title>
        <meta name="description" content="管理书签、服务、素材库、站点信息与外观设置的私有仪表盘后台" />
      </Head>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-5 flex flex-col gap-4 min-h-screen">
        {/* Top Editorial Bento Navigation Bar */}
        <header
          className={`${ADMIN_CLS.card} px-4 sm:px-5 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3`}
        >
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#292524] dark:bg-[#F5F5F4] text-[#FAF9F6] dark:text-[#1C1917] flex items-center justify-center shrink-0">
                <BiBook className="w-4 h-4" />
              </div>
              <span className="text-[14.5px] font-semibold tracking-tight whitespace-nowrap">
                后台管理 · 我的导航面板
              </span>
            </div>

            <div className="flex xl:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTheme(isDark ? "light" : "dark")}
                title={isDark ? "切换为温暖浅色" : "切换为柔和暗色"}
                aria-label={isDark ? "切换为温暖浅色" : "切换为柔和暗色"}
                className={ADMIN_CLS.btnIcon}
              >
                {isDark ? <BiSun className="w-4 h-4" /> : <BiMoon className="w-4 h-4" />}
              </button>
              <Link href="/" className={`${ADMIN_CLS.btnSecondary} h-8 px-2.5 text-[12px]`}>
                <BiHomeAlt className="w-3.5 h-3.5" /> 首页
              </Link>
            </div>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto pb-0.5 xl:pb-0" aria-label="模块导航">
            {NAV_TABS.map(([key, label]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#292524] text-[#FAF9F6] dark:bg-[#F5F5F4] dark:text-[#1C1917]"
                      : "text-[#57534E] dark:text-[#A8A29E] hover:bg-[#F2EFE9] dark:hover:bg-[#24211D] hover:text-[#1C1917] dark:hover:text-[#F5F5F4]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="hidden xl:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              title={isDark ? "切换为温暖浅色" : "切换为柔和暗色"}
              aria-label={isDark ? "切换为温暖浅色" : "切换为柔和暗色"}
              className={ADMIN_CLS.btnIcon}
            >
              {isDark ? <BiSun className="w-4 h-4" /> : <BiMoon className="w-4 h-4" />}
            </button>
            <Link href="/" className={`${ADMIN_CLS.btnSecondary} h-8 px-3`}>
              <BiHomeAlt className="w-3.5 h-3.5 text-[#78716C]" />
              <span>返回首页</span>
            </Link>
            <ConfirmButton
              label={
                <span className="inline-flex items-center gap-1.5">
                  <BiLogOut className="w-3.5 h-3.5" /> 退出登录
                </span>
              }
              hint="确定退出？"
              confirmText="退出"
              onConfirm={() => signOut({ callbackUrl: "/auth/signin" })}
              className="h-8 px-3 rounded-lg text-[12.5px] font-medium text-[#78716C] dark:text-[#A8A29E] hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            />
          </div>
        </header>

        {/* Overview KPI Row */}
        <OverviewBar activeTab={tab} onSelectTab={setTab} refreshKey={statsRefreshKey} />

        {/* Main Workspace */}
        <main className="flex-1 min-w-0">
          {tab === "bookmarks" && (
            <BookmarksPanel
              onDataChanged={bumpStats}
              initialEdit={initialEdit?.tab === "bookmarks" ? initialEdit : null}
              onInitialEditConsumed={() => setInitialEdit(null)}
            />
          )}
          {tab === "services" && (
            <ServicesPanel
              onDataChanged={bumpStats}
              initialEdit={initialEdit?.tab === "services" ? initialEdit : null}
              onInitialEditConsumed={() => setInitialEdit(null)}
            />
          )}
          {tab === "assets" && <AssetsPanel onDataChanged={bumpStats} />}
          {tab === "site" && <SitePanel />}
          {tab === "settings" && <SettingsPanel onDataChanged={bumpStats} />}
          {tab === "backup" && <BackupPanel onDataChanged={bumpStats} />}
          {tab === "update" && <UpdatePanel />}
        </main>

        {/* Minimal Warm Bento Footer */}
        <footer
          id="admin-footer"
          className={`mt-auto pt-4 border-t ${ADMIN_CLS.divider} flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[12px] ${ADMIN_CLS.muted}`}
        >
          <span>后台管理 · 基于 gethomepage/homepage 二开</span>
          <div className="flex items-center gap-4">
            <div className="xl:hidden">
              <ConfirmButton
                label="退出登录"
                hint="确定？"
                confirmText="退出"
                onConfirm={() => signOut({ callbackUrl: "/auth/signin" })}
                className="hover:text-rose-700 dark:hover:text-rose-300"
              />
            </div>
            <Version />
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1C1917] dark:hover:text-[#F5F5F4] inline-flex items-center gap-1"
            >
              <span>GitHub</span>
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
