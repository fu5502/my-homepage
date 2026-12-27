import IconPicker, { resolveIconPreviewSrc } from "components/admin/icon-picker";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useCallback, useEffect, useState } from "react";
import { BiCheckCircle, BiErrorCircle, BiImage, BiSearch } from "react-icons/bi";

export default function QuickAddPage() {
  const router = useRouter();
  const [target, setTarget] = useState("bookmark");
  const [groups, setGroups] = useState([]);
  const [form, setForm] = useState({
    group: "",
    name: "",
    href: "",
    abbr: "",
    icon: "",
    description: "",
  });
  const [candidateIcons, setCandidateIcons] = useState([]);
  const [duplicates, setDuplicates] = useState([]);
  const [fetching, setFetching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoClose, setAutoClose] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined" && window.opener) {
      setAutoClose(true);
    }
  }, []);

  const loadGroups = useCallback(async (kind) => {
    const endpoint = kind === "service" ? "/api/admin/services" : "/api/admin/bookmarks";
    try {
      const res = await fetch(endpoint);
      if (res.ok) {
        const list = await res.json();
        setGroups(list || []);
        setForm((prev) => ({
          ...prev,
          group: prev.group || (list?.[0]?.name ?? ""),
        }));
      }
    } catch (e) {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadGroups(target);
  }, [target, loadGroups]);

  const fetchMeta = useCallback(async (urlToFetch) => {
    const trimmed = String(urlToFetch || "").trim();
    if (!trimmed) return;
    setFetching(true);
    setError("");
    try {
      const res = await fetch("/api/admin/fetch-meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "抓取失败");
      setDuplicates(data.duplicates || []);
      setCandidateIcons(data.icons || []);
      setForm((prev) => ({
        ...prev,
        name: prev.name || data.title || "",
        description: prev.description || data.description || "",
        abbr: prev.abbr || data.abbr || "",
      }));
      if (data.fetchError) {
        setNotice(`查重已完成；网页信息抓取提示：${data.fetchError}`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    if (!router.isReady) return;
    const rawUrl = typeof router.query.url === "string" ? router.query.url : "";
    const rawTitle = typeof router.query.title === "string" ? router.query.title : "";
    if (!rawUrl && !rawTitle) return;
    setForm((prev) => ({
      ...prev,
      href: prev.href || rawUrl,
      name: prev.name || rawTitle,
    }));
    if (rawUrl) fetchMeta(rawUrl);
  }, [router.isReady, router.query.url, router.query.title, fetchMeta]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const endpoint = target === "service" ? "/api/admin/services" : "/api/admin/bookmarks";
      const payload =
        target === "service"
          ? {
              group: form.group,
              name: form.name,
              href: form.href,
              icon: form.icon,
              description: form.description,
            }
          : form;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "保存失败");
      setNotice(`已保存到「${form.group} / ${form.name}」`);
      if (autoClose && typeof window !== "undefined") {
        setTimeout(() => window.close(), 700);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const previewSrc = resolveIconPreviewSrc(form.icon);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 p-4">
      <Head>
        <title>快捷收藏 · 我的导航面板</title>
      </Head>

      <div className="max-w-lg mx-auto rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-lg p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-bold text-lg">快捷收藏到导航面板</h1>
          <Link href="/admin" className="text-xs text-theme-600 dark:text-theme-400 hover:underline">
            打开完整后台
          </Link>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTarget("bookmark")}
            className={`flex-1 py-1.5 rounded-lg text-sm font-medium ${
              target === "bookmark" ? "bg-theme-500 text-white" : "bg-gray-100 dark:bg-gray-700"
            }`}
          >
            书签链接
          </button>
          <button
            type="button"
            onClick={() => setTarget("service")}
            className={`flex-1 py-1.5 rounded-lg text-sm font-medium ${
              target === "service" ? "bg-theme-500 text-white" : "bg-gray-100 dark:bg-gray-700"
            }`}
          >
            服务分组
          </button>
        </div>

        {duplicates.length > 0 && (
          <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            检测到重复链接：
            {duplicates.map((d) => `${d.kind === "service" ? "服务" : "书签"}「${d.group} / ${d.name}」`).join("、")}
          </div>
        )}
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

        <form onSubmit={save} className="space-y-3">
          <div>
            <label className="block text-xs mb-1">网址 URL *</label>
            <div className="flex gap-2">
              <input
                className="flex-1 rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-sm"
                value={form.href}
                onChange={(e) => setForm({ ...form, href: e.target.value })}
                placeholder="https://example.com"
                required
              />
              <button
                type="button"
                disabled={fetching}
                onClick={() => fetchMeta(form.href)}
                className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs inline-flex items-center gap-1 shrink-0"
              >
                <BiSearch /> {fetching ? "抓取中…" : "抓取"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1">所属分组 *</label>
              <input
                list="qa-groups"
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-sm"
                value={form.group}
                onChange={(e) => setForm({ ...form, group: e.target.value })}
                placeholder="选择或新建分组"
                required
              />
              <datalist id="qa-groups">
                {groups.map((g) => (
                  <option key={g.name} value={g.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs mb-1">名称 *</label>
              <input
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-sm"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
          </div>

          {target === "bookmark" && (
            <div>
              <label className="block text-xs mb-1">缩写（2 字母）</label>
              <input
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-sm"
                value={form.abbr}
                onChange={(e) => setForm({ ...form, abbr: e.target.value })}
                placeholder="GH"
              />
            </div>
          )}

          <div>
            <label className="block text-xs mb-1">图标</label>
            <div className="flex items-center gap-2">
              {previewSrc && (
                <div className="w-9 h-9 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-100 dark:bg-slate-200/90 flex items-center justify-center shrink-0 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewSrc} alt="preview" className="w-6 h-6 object-contain" />
                </div>
              )}
              <input
                className="flex-1 rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-sm"
                value={form.icon}
                onChange={(e) => setForm({ ...form, icon: e.target.value })}
                placeholder="/api/assets/icons/... 或 github.png"
              />
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-xs inline-flex items-center gap-1 shrink-0"
              >
                <BiImage /> 选图标
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs mb-1">描述</label>
            <input
              className="w-full rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-700 text-sm"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <label className="flex items-center gap-2 text-xs opacity-80">
            <input type="checkbox" checked={autoClose} onChange={(e) => setAutoClose(e.target.checked)} />
            保存后自动关闭窗口
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-lg bg-theme-500 text-white font-medium hover:bg-theme-600 disabled:opacity-50"
          >
            {saving ? "保存中…" : "立即收藏"}
          </button>
        </form>
      </div>

      <IconPicker
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(val) => setForm((prev) => ({ ...prev, icon: val }))}
        candidateIcons={candidateIcons}
        initialQuery={form.name}
      />
    </div>
  );
}
