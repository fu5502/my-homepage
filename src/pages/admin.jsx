import AssetsPanel from "components/admin/assets-panel";
import { BookmarkImportModal, BookmarkletModal } from "components/admin/bookmark-import-modal";
import IconPicker, { resolveIconPreviewSrc } from "components/admin/icon-picker";
import StepperSlider from "components/admin/stepper-slider";
import yaml from "js-yaml";
import { signOut } from "next-auth/react";
import dynamic from "next/dynamic";
import Head from "next/head";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  BiArchive,
  BiArrowBack,
  BiBook,
  BiBookmarkPlus,
  BiCheckCircle,
  BiChevronDown,
  BiChevronRight,
  BiCloudDownload,
  BiCog,
  BiDownload,
  BiErrorCircle,
  BiGlobe,
  BiImage,
  BiImages,
  BiLinkExternal,
  BiLogOut,
  BiMoon,
  BiMoveVertical,
  BiPencil,
  BiPlus,
  BiRefresh,
  BiSearch,
  BiServer,
  BiSlider,
  BiSun,
  BiTrash,
  BiUpload,
} from "react-icons/bi";
import { getAppearanceProps, resolveBackgroundState } from "utils/styles/appearance";

// 仓库地址固定显示在页脚（首页 + 后台），与首页保持一致
const GITHUB_REPO_URL = "https://github.com/fu5502/my-homepage";
const Version = dynamic(() => import("components/version"), { ssr: false });

// --------------------- 通用小组件 ---------------------

// 友好的内联二次确认：先显示「删除」，点击后就地变成「确认 / 取消」，不再弹原生对话框
function ConfirmButton({ label, hint = "确定要删除吗？", confirmText = "确认", onConfirm, className }) {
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
    <span className="flex items-center gap-2 text-sm">
      <span className="opacity-70">{hint}</span>
      <button
        type="button"
        className="px-2 py-1 rounded bg-red-500 text-white hover:bg-red-600"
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

// 分组输入：既能从已有分组里选，也能直接输入新分组名（后端会自动创建该分组）
function GroupInput({ listId, value, groups, onChange, placeholder }) {
  return (
    <>
      <input
        list={listId}
        className="w-full rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        required
      />
      <datalist id={listId}>
        {groups.map((g) => (
          <option key={g.name} value={g.name} />
        ))}
      </datalist>
    </>
  );
}

// ----------------------------- 书签 标签 -----------------------------

const LINK_FIELDS = [
  { key: "name", label: "名称", required: true, placeholder: "GitHub" },
  {
    key: "href",
    label: "链接 URL",
    required: true,
    placeholder: "https://github.com",
  },
  { key: "abbr", label: "缩写 (2字母)", placeholder: "GH" },
  { key: "icon", label: "图标文件名", placeholder: "github.png" },
  { key: "description", label: "描述", placeholder: "代码托管平台" },
];

function BookmarksPanel() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [expanded, setExpanded] = useState(() => new Set());
  const toggleGroup = (name) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  // 拖放排序状态：dragGroup 记录正在拖动的分类，dragIndex 记录源索引
  const [dragGroup, setDragGroup] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);

  const onDragStart = (e, groupName, index) => {
    setDragGroup(groupName);
    setDragIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };
  const onDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };
  const onDrop = (e, groupName, dropIndex) => {
    e.preventDefault();
    const from = Number(e.dataTransfer.getData("text/plain"));
    if (dragGroup !== groupName || Number.isNaN(from) || from === dropIndex) {
      setDragGroup(null);
      setDragIndex(null);
      return;
    }
    reorderWithin(groupName, from, dropIndex);
    setDragGroup(null);
    setDragIndex(null);
  };

  const reorderWithin = (groupName, from, to) => {
    const group = groups.find((g) => g.name === groupName);
    if (!group) return;
    const arr = [...group.bookmarks];
    const [moved] = arr.splice(from, 1);
    arr.splice(to, 0, moved);
    setGroups((prev) => prev.map((g) => (g.name === groupName ? { ...g, bookmarks: arr } : g)));
    saveBookmarkOrder(
      groupName,
      arr.map((b) => b.name),
    );
  };

  const saveBookmarkOrder = async (groupName, order) => {
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/bookmarks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: groupName, order }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "排序保存失败");
      }
      setGroups(await res.json());
      setNotice(`已保存「${groupName}」的链接顺序`);
    } catch (e) {
      setError(e.message);
      load();
    }
  };

  const [form, setForm] = useState({
    group: "",
    name: "",
    href: "",
    abbr: "",
    icon: "",
    description: "",
  });
  const [editing, setEditing] = useState(null);
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [duplicates, setDuplicates] = useState([]);
  const [candidateIcons, setCandidateIcons] = useState([]);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [bookmarkletOpen, setBookmarkletOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/bookmarks");
      if (!res.ok) throw new Error("加载失败");
      setGroups(await res.json());
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setForm({
      group: "",
      name: "",
      href: "",
      abbr: "",
      icon: "",
      description: "",
    });
    setEditing(null);
    setDuplicates([]);
    setCandidateIcons([]);
  };

  const fetchMeta = async () => {
    const trimmed = String(form.href || "").trim();
    if (!trimmed) {
      setError("请先输入链接 URL");
      return;
    }
    setFetchingMeta(true);
    setError("");
    setNotice("");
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
        setNotice(`已完成重复检测；抓取提示：${data.fetchError}`);
      } else {
        setNotice(`已抓取网站信息，发现 ${data.icons?.length || 0} 个候选图标（可在「选择图标」中查看）`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setFetchingMeta(false);
    }
  };

  const submitLink = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const body = { ...form };
    try {
      const res = editing
        ? await fetch("/api/admin/bookmarks", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...body,
              oldGroup: editing.group,
              oldName: editing.name,
            }),
          })
        : await fetch("/api/admin/bookmarks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "保存失败");
      }
      const label = editing ? `已更新链接「${editing.name}」` : `已添加链接「${form.name}」`;
      setGroups(await res.json());
      setNotice(label);
      resetForm();
    } catch (e) {
      setError(e.message);
    }
  };

  const deleteLink = async (group, name) => {
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/bookmarks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group, name }),
      });
      if (!res.ok) throw new Error("删除失败");
      setGroups(await res.json());
      setNotice(`已删除链接「${name}」`);
    } catch (e) {
      setError(e.message);
    }
  };

  const editLink = (group, bm) => {
    setEditing({ group, name: bm.name });
    setForm({
      group,
      name: bm.name,
      href: bm.href || "",
      abbr: bm.abbr || "",
      icon: bm.icon || "",
      description: bm.description || "",
    });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteGroupFn = async (name) => {
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/groups", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error("删除分类失败");
      setGroups(await res.json());
      setNotice(`已删除分类「${name}」`);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm opacity-60">
          管理首页的快捷链接，按分类分组。点击分类标题展开 /
          收起；展开后拖动链接左侧手柄即可调整顺序，下方可新增或编辑链接。
        </p>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-700 inline-flex items-center gap-1"
          >
            <BiUpload /> 导入浏览器书签
          </button>
          <button
            type="button"
            onClick={() => setBookmarkletOpen(true)}
            className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-700 inline-flex items-center gap-1"
          >
            <BiBookmarkPlus /> 书签栏快捷收藏
          </button>
        </div>
      </div>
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
      {duplicates.length > 0 && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          重复链接提醒：
          {duplicates.map((d) => `${d.kind === "service" ? "服务" : "书签"}「${d.group} / ${d.name}」`).join("、")}
        </div>
      )}
      <div className="p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow">
        <h2 className="font-semibold mb-3">
          {editing ? `编辑链接：${editing.group} / ${editing.name}` : "添加站点链接"}
        </h2>
        <form onSubmit={submitLink} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs mb-1">
              分类<span className="text-[11px] opacity-50"> -【直接输入新分类名即可自动创建】</span>
            </label>
            <GroupInput
              listId="bm-groups"
              value={form.group}
              groups={groups}
              onChange={(v) => setForm({ ...form, group: v })}
              placeholder="选择或输入新分类，如 开发工具"
            />
          </div>
          {LINK_FIELDS.map((f) => {
            if (f.key === "href") {
              return (
                <div key={f.key}>
                  <label className="block text-xs mb-1">
                    {f.label}
                    {f.required && <span className="text-red-500">*</span>}
                  </label>
                  <div className="flex gap-2">
                    <input
                      className="flex-1 min-w-0 rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700"
                      value={form[f.key]}
                      placeholder={f.placeholder}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      required
                    />
                    <button
                      type="button"
                      disabled={fetchingMeta}
                      onClick={fetchMeta}
                      className="px-3 py-1.5 rounded border border-gray-300 dark:border-gray-600 text-xs hover:bg-gray-50 dark:hover:bg-gray-700 inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                      title="抓取标题、描述、缩写与候选图标，并检查重复链接"
                    >
                      <BiSearch /> {fetchingMeta ? "抓取中…" : "智能抓取"}
                    </button>
                  </div>
                </div>
              );
            }
            if (f.key === "icon") {
              const previewSrc = resolveIconPreviewSrc(form.icon);
              return (
                <div key={f.key}>
                  <label className="block text-xs mb-1">{f.label}</label>
                  <div className="flex items-center gap-2">
                    {previewSrc && (
                      <div className="w-9 h-9 rounded border border-gray-200 dark:border-gray-600 bg-gray-100 dark:bg-gray-900 flex items-center justify-center shrink-0 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previewSrc} alt="preview" className="w-6 h-6 object-contain" />
                      </div>
                    )}
                    <input
                      className="flex-1 min-w-0 rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700"
                      value={form[f.key]}
                      placeholder="/api/assets/icons/... 或 github.png"
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setIconPickerOpen(true)}
                      className="px-3 py-2 rounded border border-gray-300 dark:border-gray-600 text-xs hover:bg-gray-50 dark:hover:bg-gray-700 inline-flex items-center gap-1 shrink-0"
                    >
                      <BiImage /> 选择图标
                    </button>
                  </div>
                </div>
              );
            }
            return (
              <div key={f.key}>
                <label className="block text-xs mb-1">
                  {f.label}
                  {f.required && <span className="text-red-500">*</span>}
                </label>
                <input
                  className="w-full rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700"
                  value={form[f.key]}
                  placeholder={f.placeholder}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  required={f.key === "name"}
                />
              </div>
            );
          })}
          <div className="sm:col-span-2 flex gap-2">
            <button type="submit" className="px-4 py-2 rounded bg-theme-500 text-white hover:bg-theme-600">
              {editing ? "保存修改" : "添加链接"}
            </button>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 rounded border border-gray-300 dark:border-gray-600"
              >
                取消
              </button>
            )}
          </div>
        </form>
      </div>

      <p className="text-xs opacity-50">提示：在上方「分类」里直接输入一个不存在的名称，就会自动新建该分类。</p>

      {loading ? (
        <p className="text-sm opacity-60">加载中…</p>
      ) : (
        <div className="space-y-4">
          {groups.length === 0 && <p className="text-sm opacity-60">还没有任何分类，先在上方添加一个分类吧。</p>}
          {groups.map((g) => {
            const open = expanded.has(g.name);
            return (
              <div
                key={g.name}
                className="p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow"
              >
                <div className="flex items-center justify-between mb-2">
                  <button
                    type="button"
                    onClick={() => toggleGroup(g.name)}
                    className="flex items-center gap-1 font-semibold hover:text-theme-600 dark:hover:text-theme-400"
                    title={open ? "收起" : "展开"}
                  >
                    {open ? <BiChevronDown /> : <BiChevronRight />}
                    <span>{g.name}</span>
                    <span className="text-xs opacity-50 font-normal">({g.bookmarks.length})</span>
                  </button>
                  <ConfirmButton
                    label={
                      <>
                        <BiTrash /> 删除分类
                      </>
                    }
                    hint="删除该分类及全部链接？"
                    className="text-red-500 hover:underline text-sm flex items-center gap-1"
                    onConfirm={() => deleteGroupFn(g.name)}
                  />
                </div>
                {open && (
                  <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                    {g.bookmarks.map((bm, i) => (
                      <li
                        key={bm.name}
                        draggable
                        onDragStart={(e) => onDragStart(e, g.name, i)}
                        onDragOver={onDragOver}
                        onDrop={(e) => onDrop(e, g.name, i)}
                        className={`py-2 flex items-center justify-between gap-2 ${
                          dragGroup === g.name && dragIndex === i ? "opacity-40" : ""
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <BiMoveVertical
                            className="text-gray-400 dark:text-gray-500 cursor-grab active:cursor-grabbing shrink-0"
                            title="拖动调整顺序"
                          />
                          <div className="min-w-0">
                            <div className="font-medium truncate">{bm.name}</div>
                            <div className="text-xs opacity-60 truncate">{bm.href}</div>
                          </div>
                        </div>
                        <div className="flex gap-3 shrink-0 items-center">
                          <button
                            onClick={() => editLink(g.name, bm)}
                            className="text-theme-600 dark:text-theme-400 hover:underline text-sm flex items-center gap-1"
                          >
                            <BiPencil /> 编辑
                          </button>
                          <ConfirmButton
                            label={
                              <>
                                <BiTrash /> 删除
                              </>
                            }
                            hint="删除该链接？"
                            className="text-red-500 hover:underline text-sm flex items-center gap-1"
                            onConfirm={() => deleteLink(g.name, bm.name)}
                          />
                        </div>
                      </li>
                    ))}
                    {g.bookmarks.length === 0 && <li className="py-2 text-xs opacity-60">（空分类）</li>}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-2 text-xs opacity-50 flex items-center gap-1">
        <BiPlus /> 改动会实时写回 config/bookmarks.yaml，返回首页即可看到更新。
      </p>

      <IconPicker
        isOpen={iconPickerOpen}
        onClose={() => setIconPickerOpen(false)}
        onSelect={(val) => setForm((prev) => ({ ...prev, icon: val }))}
        candidateIcons={candidateIcons}
        initialQuery={form.name}
      />
      <BookmarkImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(nextGroups, msg) => {
          setGroups(nextGroups);
          setNotice(msg);
        }}
      />
      <BookmarkletModal isOpen={bookmarkletOpen} onClose={() => setBookmarkletOpen(false)} />
    </div>
  );
}

// ----------------------------- 服务 标签 -----------------------------

const SERVICE_FIELDS = [
  { key: "name", label: "服务名称", required: true, placeholder: "Synology" },
  {
    key: "href",
    label: "跳转 URL",
    required: true,
    placeholder: "https://nas.example.com:5001/",
  },
  { key: "icon", label: "图标 URL", placeholder: "https://.../icon.png" },
  { key: "description", label: "描述", placeholder: "群晖外网访问" },
  { key: "server", label: "Docker 主机", placeholder: "my-docker（可空）" },
  { key: "container", label: "容器名", placeholder: "portainer（可空）" },
  {
    key: "ping",
    label: "健康检查地址/IP",
    placeholder: "http://192.168.1.100:5000（可空）",
  },
];

function ServicesPanel() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [expanded, setExpanded] = useState(() => new Set());
  const toggleGroup = (name) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  // 拖放排序状态：dragGroup 记录正在拖动的分组，dragIndex 记录源索引
  const [dragGroup, setDragGroup] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);

  const onDragStart = (e, groupName, index) => {
    setDragGroup(groupName);
    setDragIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };
  const onDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };
  const onDrop = (e, groupName, dropIndex) => {
    e.preventDefault();
    const from = Number(e.dataTransfer.getData("text/plain"));
    if (dragGroup !== groupName || Number.isNaN(from) || from === dropIndex) {
      setDragGroup(null);
      setDragIndex(null);
      return;
    }
    reorderWithin(groupName, from, dropIndex);
    setDragGroup(null);
    setDragIndex(null);
  };

  const reorderWithin = (groupName, from, to) => {
    const group = groups.find((g) => g.name === groupName);
    if (!group) return;
    const arr = [...group.services];
    const [moved] = arr.splice(from, 1);
    arr.splice(to, 0, moved);
    setGroups((prev) => prev.map((g) => (g.name === groupName ? { ...g, services: arr } : g)));
    saveServiceOrder(
      groupName,
      arr.map((s) => s.name),
    );
  };

  const saveServiceOrder = async (groupName, order) => {
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/services", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: groupName, order }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "排序保存失败");
      }
      setGroups(await res.json());
      setNotice(`已保存「${groupName}」的服务顺序`);
    } catch (e) {
      setError(e.message);
      load();
    }
  };

  const [form, setForm] = useState(emptyServiceForm());
  const [editing, setEditing] = useState(null);
  const [widgetText, setWidgetText] = useState("");
  const [optionsText, setOptionsText] = useState("");
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [duplicates, setDuplicates] = useState([]);
  const [candidateIcons, setCandidateIcons] = useState([]);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  function emptyServiceForm() {
    return {
      group: "",
      name: "",
      href: "",
      icon: "",
      description: "",
      server: "",
      container: "",
      ping: "",
      showStats: false,
    };
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/services");
      if (!res.ok) throw new Error("加载失败");
      setGroups(await res.json());
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setForm(emptyServiceForm());
    setEditing(null);
    setWidgetText("");
    setOptionsText("");
    setDuplicates([]);
    setCandidateIcons([]);
  };

  const fetchMeta = async () => {
    const trimmed = String(form.href || "").trim();
    if (!trimmed) {
      setError("请先输入跳转 URL");
      return;
    }
    setFetchingMeta(true);
    setError("");
    setNotice("");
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
      }));
      if (data.fetchError) {
        setNotice(`已完成重复检测；抓取提示：${data.fetchError}`);
      } else {
        setNotice(`已抓取网站信息，发现 ${data.icons?.length || 0} 个候选图标（可在「选择图标」中查看）`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setFetchingMeta(false);
    }
  };

  const parseYamlBlock = (text, label) => {
    if (!text || !text.trim()) return undefined;
    try {
      return yaml.load(text);
    } catch (e) {
      throw new Error(`${label} 不是合法 YAML：${e.message}`);
    }
  };

  const submitService = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const widget = parseYamlBlock(widgetText, "widget");
      const options = parseYamlBlock(optionsText, "options");
      const payload = {
        ...form,
        showStats: form.showStats === true || form.showStats === "true",
        widget,
        options,
      };
      const res = editing
        ? await fetch("/api/admin/services", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...payload,
              oldGroup: editing.group,
              oldName: editing.name,
            }),
          })
        : await fetch("/api/admin/services", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "保存失败");
      }
      const label = editing ? `已更新服务「${editing.name}」` : `已添加服务「${form.name}」`;
      setGroups(await res.json());
      setNotice(label);
      resetForm();
    } catch (e) {
      setError(e.message);
    }
  };

  const deleteService = async (group, name) => {
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/services", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group, name }),
      });
      if (!res.ok) throw new Error("删除失败");
      setGroups(await res.json());
      setNotice(`已删除服务「${name}」`);
    } catch (e) {
      setError(e.message);
    }
  };

  const editService = (group, svc) => {
    setEditing({ group, name: svc.name });
    setForm({
      group,
      name: svc.name,
      href: svc.href || "",
      icon: svc.icon || "",
      description: svc.description || "",
      server: svc.server || "",
      container: svc.container || "",
      ping: svc.ping || "",
      showStats: Boolean(svc.showStats),
    });
    // 把对象/数组转回 YAML 文本，方便在文本框里编辑
    setWidgetText(
      svc.widget && typeof svc.widget === "object" && Object.keys(svc.widget).length
        ? yaml.dump(svc.widget, { lineWidth: -1 })
        : "",
    );
    setOptionsText(
      svc.options && Array.isArray(svc.options) && svc.options.length ? yaml.dump(svc.options, { lineWidth: -1 }) : "",
    );
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteGroupFn = async (name) => {
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/service-groups", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error("删除分组失败");
      setGroups(await res.json());
      setNotice(`已删除分组「${name}」`);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <p className="text-sm opacity-60">
        管理首页的服务卡片与监控组件，按分组归类。点击分组标题展开 /
        收起；展开后拖动服务左侧手柄即可调整顺序，改动即时保存。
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
      {duplicates.length > 0 && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          重复链接提醒：
          {duplicates.map((d) => `${d.kind === "service" ? "服务" : "书签"}「${d.group} / ${d.name}」`).join("、")}
        </div>
      )}
      <div className="p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow">
        <h2 className="font-semibold mb-3">{editing ? `编辑服务：${editing.group} / ${editing.name}` : "添加服务"}</h2>
        <form onSubmit={submitService} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs mb-1">
              分组<span className="text-[11px] opacity-50"> -【直接输入新分组名即可自动创建】</span>
            </label>
            <GroupInput
              listId="svc-groups"
              value={form.group}
              groups={groups}
              onChange={(v) => setForm({ ...form, group: v })}
              placeholder="选择或输入新分组，如 服务器监控"
            />
          </div>
          {SERVICE_FIELDS.map((f) => {
            if (f.key === "href") {
              return (
                <div key={f.key}>
                  <label className="block text-xs mb-1">
                    {f.label}
                    {f.required && <span className="text-red-500">*</span>}
                  </label>
                  <div className="flex gap-2">
                    <input
                      className="flex-1 min-w-0 rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700"
                      value={form[f.key]}
                      placeholder={f.placeholder}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      required
                    />
                    <button
                      type="button"
                      disabled={fetchingMeta}
                      onClick={fetchMeta}
                      className="px-3 py-1.5 rounded border border-gray-300 dark:border-gray-600 text-xs hover:bg-gray-50 dark:hover:bg-gray-700 inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                      title="抓取标题、描述与候选图标，并检查重复链接"
                    >
                      <BiSearch /> {fetchingMeta ? "抓取中…" : "智能抓取"}
                    </button>
                  </div>
                </div>
              );
            }
            if (f.key === "icon") {
              const previewSrc = resolveIconPreviewSrc(form.icon);
              return (
                <div key={f.key}>
                  <label className="block text-xs mb-1">{f.label}</label>
                  <div className="flex items-center gap-2">
                    {previewSrc && (
                      <div className="w-9 h-9 rounded border border-gray-200 dark:border-gray-600 bg-gray-100 dark:bg-gray-900 flex items-center justify-center shrink-0 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previewSrc} alt="preview" className="w-6 h-6 object-contain" />
                      </div>
                    )}
                    <input
                      className="flex-1 min-w-0 rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700"
                      value={form[f.key]}
                      placeholder="/api/assets/icons/... 或 docker.png"
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setIconPickerOpen(true)}
                      className="px-3 py-2 rounded border border-gray-300 dark:border-gray-600 text-xs hover:bg-gray-50 dark:hover:bg-gray-700 inline-flex items-center gap-1 shrink-0"
                    >
                      <BiImage /> 选择图标
                    </button>
                  </div>
                </div>
              );
            }
            return (
              <div key={f.key}>
                <label className="block text-xs mb-1">
                  {f.label}
                  {f.required && <span className="text-red-500">*</span>}
                </label>
                <input
                  className="w-full rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700"
                  value={form[f.key]}
                  placeholder={f.placeholder}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  required={f.key === "name"}
                />
              </div>
            );
          })}
          <label className="flex items-center gap-2 col-span-1 sm:col-span-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(form.showStats)}
              onChange={(e) => setForm({ ...form, showStats: e.target.checked })}
            />
            展开组件统计 (showStats)
          </label>

          <div className="sm:col-span-2">
            <label className="block text-xs mb-1">
              widget（监控组件，原始 YAML；留空表示无。第一行通常是 <code>type: xxx</code>）
            </label>
            <textarea
              className="w-full rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700 font-mono text-xs"
              rows={6}
              value={widgetText}
              placeholder={
                "type: qbittorrent\nurl: http://192.168.1.100:8080\nusername: your-username\npassword: your-password"
              }
              onChange={(e) => setWidgetText(e.target.value)}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs mb-1">
              options（列表，原始 YAML；留空表示无。如 openwrt：每行 <code>- 项目</code>）
            </label>
            <textarea
              className="w-full rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700 font-mono text-xs"
              rows={3}
              value={optionsText}
              placeholder={"- cpu\n- memory\n- temperature"}
              onChange={(e) => setOptionsText(e.target.value)}
            />
          </div>

          <div className="sm:col-span-2 flex gap-2">
            <button type="submit" className="px-4 py-2 rounded bg-theme-500 text-white hover:bg-theme-600">
              {editing ? "保存修改" : "添加服务"}
            </button>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 rounded border border-gray-300 dark:border-gray-600"
              >
                取消
              </button>
            )}
          </div>
        </form>
      </div>

      <p className="text-xs opacity-50">提示：在上方「分组」里直接输入一个不存在的名称，就会自动新建该分组。</p>

      {loading ? (
        <p className="text-sm opacity-60">加载中…</p>
      ) : (
        <div className="space-y-4">
          {groups.length === 0 && <p className="text-sm opacity-60">还没有任何分组，先在上方添加一个分组吧。</p>}
          {groups.map((g) => {
            const open = expanded.has(g.name);
            return (
              <div
                key={g.name}
                className="p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow"
              >
                <div className="flex items-center justify-between mb-2">
                  <button
                    type="button"
                    onClick={() => toggleGroup(g.name)}
                    className="flex items-center gap-1 font-semibold hover:text-theme-600 dark:hover:text-theme-400"
                    title={open ? "收起" : "展开"}
                  >
                    {open ? <BiChevronDown /> : <BiChevronRight />}
                    <span>{g.name}</span>
                    <span className="text-xs opacity-50 font-normal">({g.services.length})</span>
                  </button>
                  <ConfirmButton
                    label={
                      <>
                        <BiTrash /> 删除分组
                      </>
                    }
                    hint="删除该分组及全部服务？"
                    className="text-red-500 hover:underline text-sm flex items-center gap-1"
                    onConfirm={() => deleteGroupFn(g.name)}
                  />
                </div>
                {open && (
                  <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                    {g.services.map((svc, i) => (
                      <li
                        key={svc.name}
                        draggable
                        onDragStart={(e) => onDragStart(e, g.name, i)}
                        onDragOver={onDragOver}
                        onDrop={(e) => onDrop(e, g.name, i)}
                        className={`py-2 flex items-center justify-between gap-2 ${
                          dragGroup === g.name && dragIndex === i ? "opacity-40" : ""
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <BiMoveVertical
                            className="text-gray-400 dark:text-gray-500 cursor-grab active:cursor-grabbing shrink-0"
                            title="拖动调整顺序"
                          />
                          <div className="min-w-0">
                            <div className="font-medium truncate">{svc.name}</div>
                            <div className="text-xs opacity-60 truncate">{svc.href}</div>
                            {svc.widget?.type && (
                              <div className="text-[10px] opacity-50 truncate">widget: {svc.widget.type}</div>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-3 shrink-0 items-center">
                          <button
                            onClick={() => editService(g.name, svc)}
                            className="text-theme-600 dark:text-theme-400 hover:underline text-sm flex items-center gap-1"
                          >
                            <BiPencil /> 编辑
                          </button>
                          <ConfirmButton
                            label={
                              <>
                                <BiTrash /> 删除
                              </>
                            }
                            hint="删除该服务？"
                            className="text-red-500 hover:underline text-sm flex items-center gap-1"
                            onConfirm={() => deleteService(g.name, svc.name)}
                          />
                        </div>
                      </li>
                    ))}
                    {g.services.length === 0 && <li className="py-2 text-xs opacity-60">（空分组）</li>}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-2 text-xs opacity-50 flex items-center gap-1">
        <BiPlus /> 改动会实时写回 config/services.yaml，返回首页即可看到更新。
      </p>

      <IconPicker
        isOpen={iconPickerOpen}
        onClose={() => setIconPickerOpen(false)}
        onSelect={(val) => setForm((prev) => ({ ...prev, icon: val }))}
        candidateIcons={candidateIcons}
        initialQuery={form.name}
      />
    </div>
  );
}

// ----------------------------- 站点信息 标签 -----------------------------

function SitePanel() {
  const [copyright, setCopyright] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/admin/site");
        if (!res.ok) throw new Error("加载失败");
        const data = await res.json();
        setCopyright(data.copyright || "");
        setError("");
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/admin/site", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ copyright }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "保存失败");
      }
      await res.json();
      setSavedAt(new Date().toLocaleString());
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm opacity-60">加载中…</p>;

  return (
    <div className="space-y-6">
      <p className="text-sm opacity-60">
        这段信息会显示在首页页脚，目前只开放「版权信息」一项（GitHub 仓库地址固定展示，不可修改）。
      </p>
      <div className="p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow">
        <h2 className="font-semibold mb-3">站点信息（页脚展示）</h2>
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="block text-xs mb-1">
              版权信息<span className="text-[11px] opacity-50"> -【支持纯文本，会显示在首页页脚左侧】</span>
            </label>
            <textarea
              className="w-full rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700"
              rows={3}
              value={copyright}
              placeholder="© 2026 Your Name. 保留所有权利。"
              onChange={(e) => setCopyright(e.target.value)}
            />
          </div>
          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 px-3 py-2 text-sm">
              <BiErrorCircle className="shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded bg-theme-500 text-white hover:bg-theme-600 disabled:opacity-50"
            >
              {saving ? "保存中…" : "保存"}
            </button>
            {savedAt && <span className="text-xs opacity-60">已于 {savedAt} 保存</span>}
          </div>
        </form>
      </div>
      <p className="mt-2 text-xs opacity-50 flex items-center gap-1">
        <BiPlus /> 改动会写回 config/site.yaml，返回首页即可在页脚看到更新。
      </p>
    </div>
  );
}

// ----------------------------- 全局设置 标签 -----------------------------

const THEME_COLORS = [
  "slate",
  "gray",
  "zinc",
  "neutral",
  "stone",
  "red",
  "orange",
  "amber",
  "yellow",
  "lime",
  "green",
  "emerald",
  "teal",
  "cyan",
  "sky",
  "blue",
  "indigo",
  "violet",
  "purple",
  "fuchsia",
  "pink",
  "rose",
  "white",
];

const LANGUAGES = [
  ["zh-Hans", "简体中文"],
  ["zh-Hant", "繁體中文"],
  ["en", "English"],
  ["ja", "日本語"],
  ["ko", "한국어"],
  ["de", "Deutsch"],
  ["fr", "Français"],
  ["es", "Español"],
  ["ru", "Русский"],
];

const BLUR_LEVELS = ["none", "xs", "sm", "md", "lg", "xl", "2xl", "3xl"];

const SETTING_TEXTS = [
  {
    key: "title",
    label: "站点标题",
    placeholder: "我的导航页",
    hint: "浏览器标签页 + 页面顶部标题",
  },
  {
    key: "favicon",
    label: "Favicon 图标 URL",
    placeholder: "https://example.com/favicon.png",
  },
  {
    key: "base",
    label: "Base URL（反代到子路径时才填）",
    placeholder: "留空即可",
  },
];

const SETTING_SELECTS = [
  {
    key: "language",
    label: "界面语言",
    empty: "默认（English）",
    options: LANGUAGES,
  },
  {
    key: "theme",
    label: "明暗主题",
    empty: "允许用户自行切换",
    options: [
      ["light", "浅色"],
      ["dark", "深色"],
    ],
  },
  {
    key: "color",
    label: "主题配色",
    empty: "允许用户自行切换",
    options: THEME_COLORS.map((c) => [c, c]),
  },
  {
    key: "headerStyle",
    label: "页眉样式",
    empty: "默认",
    options: [
      ["underlined", "underlined 下划线"],
      ["boxed", "boxed 盒子"],
      ["clean", "clean 简洁（隐藏搜索栏）"],
      ["boxedWidgets", "boxedWidgets 组件盒子"],
    ],
  },
  {
    key: "target",
    label: "链接打开方式",
    empty: "默认（新标签页）",
    options: [
      ["_blank", "新标签页"],
      ["_self", "当前标签页"],
      ["_top", "顶层窗口"],
    ],
  },
  {
    key: "iconStyle",
    label: "图标样式",
    empty: "默认",
    options: [["theme", "theme 主题着色"]],
  },
  {
    key: "statusStyle",
    label: "状态指示样式",
    empty: "默认",
    options: [
      ["dot", "dot 圆点"],
      ["basic", "basic 文字"],
    ],
  },
  {
    key: "cardBlur",
    label: "卡片毛玻璃",
    empty: "不启用",
    options: BLUR_LEVELS.map((b) => [b, b]),
  },
];

const SETTING_BOOLS = [
  { key: "hideVersion", label: "隐藏页脚版本号" },
  { key: "disableUpdateCheck", label: "关闭更新检查" },
  { key: "disableCollapse", label: "禁用分组折叠" },
  { key: "fiveColumns", label: "允许五列布局" },
  { key: "fullWidth", label: "全宽显示" },
  { key: "useEqualHeights", label: "卡片等高" },
  { key: "hideErrors", label: "隐藏组件错误提示" },
  { key: "showStats", label: "默认展开组件统计" },
];

const SETTING_NUMBERS = [
  {
    key: "maxGroupColumns",
    label: "分组最大列数",
    min: 1,
    max: 10,
    hint: "需 > 6 且在超宽屏下才生效",
  },
];

const BG_NUMBERS = [
  {
    key: "brightness",
    label: "亮度 brightness",
    min: 0,
    max: 200,
    fallback: 100,
    hint: "100 = 原始亮度，越小越暗",
  },
  {
    key: "opacity",
    label: "不透明度 opacity",
    min: 0,
    max: 100,
    fallback: 100,
    hint: "0 = 完全透明",
  },
  {
    key: "saturate",
    label: "饱和度 saturate",
    min: 0,
    max: 200,
    fallback: 100,
    hint: "0 = 完全黑白",
  },
  {
    key: "contrast",
    label: "对比度 contrast",
    min: 0,
    max: 200,
    fallback: 100,
    hint: "调低（70-80）更柔和",
  },
  {
    key: "grayscale",
    label: "灰度 grayscale",
    min: 0,
    max: 100,
    fallback: 0,
    hint: "100 = 完全黑白",
  },
  {
    key: "hueRotate",
    label: "色相旋转 hueRotate",
    min: 0,
    max: 360,
    fallback: 0,
    hint: "单位：度",
  },
];

const LAYOUT_KNOWN_KEYS = ["icon", "style", "columns", "header", "iconsOnly", "initiallyCollapsed"];

const MANAGED_SETTING_KEYS = new Set([
  ...SETTING_TEXTS.map((f) => f.key),
  ...SETTING_SELECTS.map((f) => f.key),
  ...SETTING_BOOLS.map((f) => f.key),
  ...SETTING_NUMBERS.map((f) => f.key),
  "cardRadius",
  "cardOpacity",
  "showNavRail",
  "background",
  "layout",
  "providers",
]);

const inputCls = "w-full rounded border-gray-300 dark:border-gray-600 dark:bg-gray-700";

function SettingsPanel() {
  const [subTab, setSubTab] = useState("visual");
  const [previewTheme, setPreviewTheme] = useState("dark");
  const [fields, setFields] = useState({});
  const [showNavRail, setShowNavRail] = useState(true);
  const [cardRadius, setCardRadius] = useState("");
  const [cardOpacity, setCardOpacity] = useState("");
  const [bg, setBg] = useState({
    image: "",
    blur: "",
    disabled: false,
    lightOpacity: "",
    darkOpacity: "",
  });
  const [bgExtra, setBgExtra] = useState({});
  const [layoutRows, setLayoutRows] = useState([]);
  const [dragRowIdx, setDragRowIdx] = useState(null);
  const [wallpapers, setWallpapers] = useState([]);
  const [showWpDrawer, setShowWpDrawer] = useState(false);
  const [uploadingWp, setUploadingWp] = useState(false);
  const [iconPickerTarget, setIconPickerTarget] = useState(null);
  const [providersText, setProvidersText] = useState("");
  const [advancedText, setAdvancedText] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadWallpapers = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/assets?category=wallpapers");
      if (res.ok) {
        const data = await res.json();
        setWallpapers(data.items || []);
      }
    } catch (e) {
      // ignore
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings");
      if (!res.ok) throw new Error("加载失败");
      const data = await res.json();

      const nextFields = {};
      [...SETTING_TEXTS, ...SETTING_SELECTS].forEach((f) => {
        nextFields[f.key] = data[f.key] ?? "";
      });
      SETTING_BOOLS.forEach((f) => {
        nextFields[f.key] = Boolean(data[f.key]);
      });
      SETTING_NUMBERS.forEach((f) => {
        nextFields[f.key] = data[f.key] ?? "";
      });
      setFields(nextFields);
      setShowNavRail(data.showNavRail !== false);
      setCardRadius(data.cardRadius ?? "");
      setCardOpacity(data.cardOpacity ?? "");

      // background 也允许写成一个纯字符串（老写法），统一成对象处理
      const bgSrc = typeof data.background === "string" ? { image: data.background } : data.background || {};
      const nextBg = {
        image: bgSrc.image ?? "",
        blur: bgSrc.blur ?? "",
        disabled: Boolean(bgSrc.disabled),
        lightOpacity: bgSrc.lightOpacity ?? "",
        darkOpacity: bgSrc.darkOpacity ?? "",
      };
      BG_NUMBERS.forEach((f) => {
        nextBg[f.key] = bgSrc[f.key] ?? "";
      });
      setBg(nextBg);
      const knownBg = new Set([
        "image",
        "blur",
        "disabled",
        "lightOpacity",
        "darkOpacity",
        ...BG_NUMBERS.map((f) => f.key),
      ]);
      setBgExtra(Object.fromEntries(Object.entries(bgSrc).filter(([k]) => !knownBg.has(k))));

      const layout = data.layout && typeof data.layout === "object" && !Array.isArray(data.layout) ? data.layout : {};
      setLayoutRows(
        Object.entries(layout).map(([name, opt]) => {
          const o = opt && typeof opt === "object" && !Array.isArray(opt) ? opt : {};
          return {
            name,
            icon: o.icon ?? "",
            style: o.style ?? "",
            columns: o.columns ?? "",
            header: o.header === undefined ? "" : String(Boolean(o.header)),
            iconsOnly: Boolean(o.iconsOnly),
            initiallyCollapsed: Boolean(o.initiallyCollapsed),
            extra: Object.fromEntries(Object.entries(o).filter(([k]) => !LAYOUT_KNOWN_KEYS.includes(k))),
          };
        }),
      );

      setProvidersText(
        data.providers && typeof data.providers === "object" ? yaml.dump(data.providers, { lineWidth: -1 }) : "",
      );

      const rest = Object.fromEntries(Object.entries(data).filter(([k]) => !MANAGED_SETTING_KEYS.has(k)));
      setAdvancedText(Object.keys(rest).length ? yaml.dump(rest, { lineWidth: -1 }) : "");

      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (key, value) => setFields((prev) => ({ ...prev, [key]: value }));
  const setBgField = (key, value) => setBg((prev) => ({ ...prev, [key]: value }));

  const previewBgState = resolveBackgroundState(
    {
      background: {
        ...bg,
        disabled: Boolean(bg.disabled),
      },
    },
    previewTheme,
  );
  const previewAppearance = getAppearanceProps({ cardRadius, cardOpacity });

  const updateRow = (idx, patch) =>
    setLayoutRows((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));

  const moveRow = (idx, delta) =>
    setLayoutRows((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });

  const handleUploadWallpaper = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingWp(true);
    setError("");
    try {
      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("读取壁纸文件失败"));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/admin/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upload",
          category: "wallpapers",
          filename: file.name,
          mimeType: file.type,
          dataBase64,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "上传壁纸失败");
      setBgField("image", data.url);
      setBgField("disabled", false);
      setNotice(`壁纸已上传并填入：${data.filename}（点击保存设置后生效）`);
      await loadWallpapers();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingWp(false);
      e.target.value = "";
    }
  };

  const buildPayload = () => {
    const advanced = advancedText.trim() ? yaml.load(advancedText) : {};
    if (advanced && (typeof advanced !== "object" || Array.isArray(advanced))) {
      throw new Error("「其他高级设置」必须是 key: value 形式的 YAML");
    }
    const payload = { ...(advanced || {}) };

    [...SETTING_TEXTS, ...SETTING_SELECTS].forEach((f) => {
      const v = String(fields[f.key] ?? "").trim();
      if (v) payload[f.key] = v;
      else delete payload[f.key];
    });
    SETTING_BOOLS.forEach((f) => {
      if (fields[f.key]) payload[f.key] = true;
      else delete payload[f.key];
    });
    SETTING_NUMBERS.forEach((f) => {
      const v = String(fields[f.key] ?? "").trim();
      if (v === "") {
        delete payload[f.key];
        return;
      }
      const n = Number(v);
      if (Number.isNaN(n)) throw new Error(`${f.label} 必须是数字`);
      payload[f.key] = n;
    });

    if (showNavRail === false) payload.showNavRail = false;
    else delete payload.showNavRail;

    if (String(cardRadius ?? "").trim() !== "") {
      const r = Number(cardRadius);
      if (Number.isNaN(r)) throw new Error("卡片圆角必须是数字");
      payload.cardRadius = r;
    } else {
      delete payload.cardRadius;
    }

    if (String(cardOpacity ?? "").trim() !== "") {
      const o = Number(cardOpacity);
      if (Number.isNaN(o)) throw new Error("卡片背景透明度必须是数字");
      payload.cardOpacity = o;
    } else {
      delete payload.cardOpacity;
    }

    const background = { ...bgExtra };
    if (String(bg.image ?? "").trim()) background.image = String(bg.image).trim();
    if (String(bg.blur ?? "").trim()) background.blur = String(bg.blur).trim();
    if (bg.disabled) background.disabled = true;
    ["lightOpacity", "darkOpacity"].forEach((key) => {
      const v = String(bg[key] ?? "").trim();
      if (v === "") return;
      const n = Number(v);
      if (Number.isNaN(n)) throw new Error(`背景「${key}」必须是数字`);
      background[key] = n;
    });
    BG_NUMBERS.forEach((f) => {
      const v = String(bg[f.key] ?? "").trim();
      if (v === "") return;
      const n = Number(v);
      if (Number.isNaN(n)) throw new Error(`背景「${f.label}」必须是数字`);
      background[f.key] = n;
    });
    if (Object.keys(background).length) payload.background = background;
    else delete payload.background;

    const layout = {};
    layoutRows.forEach((row) => {
      const name = String(row.name ?? "").trim();
      if (!name) return;
      const o = { ...row.extra };
      if (String(row.icon ?? "").trim()) o.icon = String(row.icon).trim();
      if (row.style) o.style = row.style;
      const cols = String(row.columns ?? "").trim();
      if (cols !== "") {
        const n = Number(cols);
        if (Number.isNaN(n)) throw new Error(`分组「${name}」的列数必须是数字`);
        o.columns = n;
      }
      if (row.header === "true") o.header = true;
      if (row.header === "false") o.header = false;
      if (row.iconsOnly) o.iconsOnly = true;
      if (row.initiallyCollapsed) o.initiallyCollapsed = true;
      layout[name] = o;
    });
    if (Object.keys(layout).length) payload.layout = layout;
    else delete payload.layout;

    if (providersText.trim()) {
      const p = yaml.load(providersText);
      if (!p || typeof p !== "object" || Array.isArray(p)) {
        throw new Error("「服务商 API Key」必须是 key: value 形式的 YAML");
      }
      payload.providers = p;
    } else {
      delete payload.providers;
    }

    return payload;
  };

  const save = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const payload = buildPayload();
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "保存失败");
      }
      const data = await res.json();
      setNotice(
        data.revalidated
          ? `已于 ${new Date().toLocaleString()} 保存，首页已刷新`
          : `已于 ${new Date().toLocaleString()} 保存（首页缓存未自动刷新，可手动刷新页面）`,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm opacity-60">加载中…</p>;

  const card = "p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow";
  const visualSelectKeys = new Set(["theme", "color", "headerStyle", "cardBlur"]);
  const basicSelectKeys = new Set(["language", "target", "iconStyle", "statusStyle"]);
  const layoutBoolKeys = new Set(["disableCollapse", "fiveColumns", "fullWidth", "useEqualHeights"]);
  const basicBoolKeys = new Set(["hideVersion", "disableUpdateCheck", "hideErrors", "showStats"]);

  const previewOverlayColor = previewTheme === "light" ? "248,250,252" : "17,24,39";
  const sampleCardStyle = {
    borderRadius: previewAppearance.style["--card-radius"] || "8px",
    backgroundColor:
      previewAppearance.style["--card-bg-opacity"] !== undefined
        ? `rgba(${previewTheme === "light" ? "255,255,255" : "15,23,42"}, ${Number(cardOpacity) / 100})`
        : previewTheme === "light"
          ? "rgba(255,255,255,0.45)"
          : "rgba(255,255,255,0.08)",
  };

  const renderSelectField = (f) => {
    const current = fields[f.key] ?? "";
    const known = f.options.some(([v]) => v === current);
    return (
      <div key={f.key}>
        <label className="block text-xs mb-1">{f.label}</label>
        <select className={inputCls} value={current} onChange={(e) => setField(f.key, e.target.value)}>
          <option value="">{f.empty}</option>
          {current !== "" && !known && <option value={current}>{current}（当前值）</option>}
          {f.options.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
    );
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-gray-200/70 dark:bg-gray-800 p-1 gap-1">
          {[
            ["visual", "视觉与背景"],
            ["layout", "布局与分组"],
            ["basic", "基础与高级"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                subTab === key ? "bg-white dark:bg-gray-700 shadow text-theme-600 dark:text-theme-300" : "opacity-75"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs opacity-55">保存后写回 config/settings.yaml（原 YAML 注释会丢失）</span>
      </div>

      {subTab === "visual" && (
        <div className="space-y-6">
          <div className={card}>
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <h2 className="font-semibold">壁纸与实时预览</h2>
              <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-600 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewTheme("light")}
                  className={`px-2.5 py-1 inline-flex items-center gap-1 ${
                    previewTheme === "light" ? "bg-theme-500 text-white" : "opacity-70"
                  }`}
                >
                  <BiSun /> 浅色预览
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTheme("dark")}
                  className={`px-2.5 py-1 inline-flex items-center gap-1 ${
                    previewTheme === "dark" ? "bg-theme-500 text-white" : "opacity-70"
                  }`}
                >
                  <BiMoon /> 深色预览
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <div
                className={`relative h-48 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 ${
                  previewTheme === "light" ? "bg-slate-100" : "bg-gray-900"
                }`}
              >
                {previewBgState.backgroundImage ? (
                  <div
                    className="absolute inset-0 bg-cover bg-center"
                    style={{ backgroundImage: `url('${previewBgState.backgroundImage}')` }}
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-xs opacity-55">
                    {bg.disabled ? "已启用纯净画布模式（壁纸暂时隐藏）" : "未设置背景图片，显示纯色画布"}
                  </div>
                )}
                {previewBgState.backgroundImage && (
                  <>
                    <div
                      className="absolute inset-0"
                      style={{ background: `rgba(${previewOverlayColor},${previewBgState.opacity})` }}
                    />
                    <div
                      className="absolute inset-0"
                      style={{
                        backdropFilter: previewBgState.backdropFilter,
                        WebkitBackdropFilter: previewBgState.backdropFilter,
                      }}
                    />
                  </>
                )}
                <div className="relative z-10 h-full flex flex-col justify-between p-4">
                  <div className="flex justify-center my-auto">
                    <div
                      style={sampleCardStyle}
                      className={`px-5 py-3 shadow-md backdrop-blur-sm border border-white/25 ${
                        previewTheme === "light" ? "text-gray-900" : "text-white"
                      }`}
                    >
                      <div className="text-sm font-semibold">示例服务卡片</div>
                      <div className="text-[11px] opacity-75">圆角与卡片透明度实时生效</div>
                    </div>
                  </div>
                  <span className="self-start px-2 py-0.5 rounded bg-black/45 text-[11px] text-white">
                    实时预览 · {previewTheme === "light" ? "浅色" : "深色"}遮罩{" "}
                    {Math.round((1 - previewBgState.opacity) * 100)}%
                  </span>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(bg.disabled)}
                  onChange={(e) => setBgField("disabled", e.target.checked)}
                />
                纯净画布模式（暂时关闭壁纸展示，但保留下方壁纸地址）
              </label>

              <div>
                <label className="block text-xs mb-1">
                  背景图片地址
                  <span className="text-[11px] opacity-50"> -【支持 /api/assets/wallpapers/... 或网络 URL】</span>
                </label>
                <div className="flex flex-wrap sm:flex-nowrap gap-2">
                  <input
                    className={`${inputCls} flex-1 min-w-[200px]`}
                    value={bg.image ?? ""}
                    placeholder="/api/assets/wallpapers/... 或 https://example.com/bg.jpg"
                    onChange={(e) => setBgField("image", e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showWpDrawer;
                      setShowWpDrawer(next);
                      if (next) loadWallpapers();
                    }}
                    className="px-3 py-1.5 rounded border border-gray-300 dark:border-gray-600 text-xs inline-flex items-center gap-1 shrink-0"
                  >
                    <BiImages /> 素材库选壁纸
                  </button>
                  <label className="cursor-pointer px-3 py-1.5 rounded bg-theme-500 text-white text-xs hover:bg-theme-600 inline-flex items-center gap-1 shrink-0">
                    <BiUpload /> {uploadingWp ? "上传中…" : "上传壁纸"}
                    <input
                      type="file"
                      accept="image/*,.svg"
                      className="hidden"
                      disabled={uploadingWp}
                      onChange={handleUploadWallpaper}
                    />
                  </label>
                </div>
              </div>

              {showWpDrawer && (
                <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 bg-gray-50 dark:bg-gray-900/40">
                  {wallpapers.length === 0 ? (
                    <p className="text-xs opacity-60">壁纸素材库暂无图片，请点击右侧「上传壁纸」。</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {wallpapers.map((wp) => (
                        <button
                          key={wp.filename}
                          type="button"
                          onClick={() => {
                            setBgField("image", wp.url);
                            setBgField("disabled", false);
                            setShowWpDrawer(false);
                          }}
                          className={`relative h-20 rounded-lg overflow-hidden border-2 transition ${
                            bg.image === wp.url ? "border-theme-500" : "border-transparent hover:border-theme-400/60"
                          }`}
                          title={wp.filename}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={wp.url} alt={wp.filename} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                <StepperSlider
                  label="浅色模式壁纸可见度 lightOpacity"
                  hint="留空则回退至通用 opacity；100% = 纯壁纸无遮罩"
                  min={0}
                  max={100}
                  unit="%"
                  value={bg.lightOpacity}
                  fallback={bg.opacity === "" || bg.opacity === undefined ? 100 : Number(bg.opacity)}
                  onChange={(v) => setBgField("lightOpacity", v)}
                  onClear={() => setBgField("lightOpacity", "")}
                />
                <StepperSlider
                  label="深色模式壁纸可见度 darkOpacity"
                  hint="留空则回退至通用 opacity；建议 30–60%"
                  min={0}
                  max={100}
                  unit="%"
                  value={bg.darkOpacity}
                  fallback={bg.opacity === "" || bg.opacity === undefined ? 100 : Number(bg.opacity)}
                  onChange={(v) => setBgField("darkOpacity", v)}
                  onClear={() => setBgField("darkOpacity", "")}
                />
                <StepperSlider
                  label="模糊程度 blur"
                  hint="0 = 不模糊"
                  min={0}
                  max={64}
                  unit="px"
                  value={bg.blur}
                  fallback={0}
                  onChange={(v) => setBgField("blur", v)}
                  onClear={() => setBgField("blur", "")}
                />
                {BG_NUMBERS.map((f) => (
                  <StepperSlider
                    key={f.key}
                    label={f.label}
                    hint={f.hint}
                    min={f.min}
                    max={f.max}
                    unit={f.key === "hueRotate" ? "°" : "%"}
                    value={bg[f.key] ?? ""}
                    fallback={f.fallback}
                    onChange={(v) => setBgField(f.key, v)}
                    onClear={() => setBgField(f.key, "")}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className={card}>
            <h2 className="font-semibold mb-3">主题与卡片质感</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {SETTING_SELECTS.filter((f) => visualSelectKeys.has(f.key)).map(renderSelectField)}
            </div>
            <div className="space-y-3 pt-3 border-t border-gray-100 dark:border-gray-700">
              <StepperSlider
                label="全局卡片圆角 cardRadius"
                hint="作用于首页服务卡片、书签卡片与登录卡片（留空保持默认）"
                min={0}
                max={24}
                unit="px"
                value={cardRadius}
                fallback={8}
                onChange={setCardRadius}
                onClear={() => setCardRadius("")}
              />
              <StepperSlider
                label="全局卡片背景不透明度 cardOpacity"
                hint="0% 完全透明，100% 实色（留空保持默认）"
                min={0}
                max={100}
                unit="%"
                value={cardOpacity}
                fallback={20}
                onChange={setCardOpacity}
                onClear={() => setCardOpacity("")}
              />
            </div>
          </div>
        </div>
      )}

      {subTab === "layout" && (
        <div className="space-y-6">
          <div className={card}>
            <h2 className="font-semibold mb-3">版面与交互开关</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {SETTING_NUMBERS.map((f) => (
                <div key={f.key}>
                  <label className="block text-xs mb-1">
                    {f.label}
                    {f.hint && <span className="text-[11px] opacity-50"> -【{f.hint}】</span>}
                  </label>
                  <input
                    type="number"
                    min={f.min}
                    max={f.max}
                    className={inputCls}
                    value={fields[f.key] ?? ""}
                    placeholder="未设置"
                    onChange={(e) => setField(f.key, e.target.value)}
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={showNavRail} onChange={(e) => setShowNavRail(e.target.checked)} />
                宽屏显示左侧分组目录轨（showNavRail）
              </label>
              {SETTING_BOOLS.filter((f) => layoutBoolKeys.has(f.key)).map((f) => (
                <label key={f.key} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(fields[f.key])}
                    onChange={(e) => setField(f.key, e.target.checked)}
                  />
                  {f.label}
                </label>
              ))}
            </div>
          </div>

          <div className={card}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold">分组布局 layout（支持拖拽排序）</h2>
              <button
                type="button"
                className="text-sm text-theme-600 dark:text-theme-400 hover:underline flex items-center gap-1"
                onClick={() =>
                  setLayoutRows((prev) => [
                    ...prev,
                    {
                      name: "",
                      icon: "",
                      style: "",
                      columns: "",
                      header: "",
                      iconsOnly: false,
                      initiallyCollapsed: false,
                      extra: {},
                    },
                  ])
                }
              >
                <BiPlus /> 添加分组
              </button>
            </div>
            <p className="text-[11px] opacity-50 mb-3">
              分组名需与「书签链接」「服务分组」中的名称一致；拖动左侧手柄即可调整首页分组顺序。
            </p>
            <div className="space-y-3">
              {layoutRows.length === 0 && <p className="text-sm opacity-60">还没有配置任何分组布局。</p>}
              {layoutRows.map((row, idx) => (
                // 分组可以重名/为空，用下标作为 key 是这里唯一稳定的选择
                // eslint-disable-next-line react/no-array-index-key
                <div
                  key={idx}
                  draggable
                  onDragStart={(e) => {
                    setDragRowIdx(idx);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(idx));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = Number(e.dataTransfer.getData("text/plain"));
                    if (!Number.isNaN(from) && from !== idx) {
                      setLayoutRows((prev) => {
                        const next = [...prev];
                        const [moved] = next.splice(from, 1);
                        next.splice(idx, 0, moved);
                        return next;
                      });
                    }
                    setDragRowIdx(null);
                  }}
                  className={`p-3 rounded border border-gray-200 dark:border-gray-700 ${
                    dragRowIdx === idx ? "opacity-50" : ""
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs mb-1">分组名称</label>
                      <input
                        className={inputCls}
                        value={row.name}
                        placeholder="服务器监控"
                        onChange={(e) => updateRow(idx, { name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1">图标 URL / 名称</label>
                      <div className="flex gap-1.5">
                        <input
                          className={`${inputCls} flex-1 min-w-0`}
                          value={row.icon}
                          placeholder="/api/assets/icons/... 或 docker.png"
                          onChange={(e) => updateRow(idx, { icon: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => setIconPickerTarget({ type: "layout", idx, query: row.name })}
                          className="px-2.5 rounded border border-gray-300 dark:border-gray-600 text-xs hover:bg-gray-50 dark:hover:bg-gray-700 shrink-0"
                          title="选择分组图标"
                        >
                          <BiImage />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs mb-1">排列方式 style</label>
                      <select
                        className={inputCls}
                        value={row.style}
                        onChange={(e) => updateRow(idx, { style: e.target.value })}
                      >
                        <option value="">默认</option>
                        <option value="row">row 横排</option>
                        <option value="column">column 竖排</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs mb-1">列数 columns（style 为 row 时生效）</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        className={inputCls}
                        value={row.columns}
                        placeholder="未设置"
                        onChange={(e) => updateRow(idx, { columns: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1">分组标题 header</label>
                      <select
                        className={inputCls}
                        value={row.header}
                        onChange={(e) => updateRow(idx, { header: e.target.value })}
                      >
                        <option value="">默认（显示）</option>
                        <option value="true">显示</option>
                        <option value="false">隐藏</option>
                      </select>
                    </div>
                    <div className="flex items-end gap-4 text-sm">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={row.iconsOnly}
                          onChange={(e) => updateRow(idx, { iconsOnly: e.target.checked })}
                        />
                        仅图标
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={row.initiallyCollapsed}
                          onChange={(e) => updateRow(idx, { initiallyCollapsed: e.target.checked })}
                        />
                        默认折叠
                      </label>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 mt-2 text-sm">
                    <span className="inline-flex items-center gap-1 opacity-60 cursor-grab active:cursor-grabbing text-xs">
                      <BiMoveVertical /> 拖拽排序
                    </span>
                    <button
                      type="button"
                      className="opacity-60 hover:opacity-100 text-xs"
                      onClick={() => moveRow(idx, -1)}
                    >
                      ↑ 上移
                    </button>
                    <button
                      type="button"
                      className="opacity-60 hover:opacity-100 text-xs"
                      onClick={() => moveRow(idx, 1)}
                    >
                      ↓ 下移
                    </button>
                    <button
                      type="button"
                      className="text-red-500 hover:underline flex items-center gap-1 ml-auto text-xs"
                      onClick={() => setLayoutRows((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <BiTrash /> 移除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === "basic" && (
        <div className="space-y-6">
          <div className={card}>
            <h2 className="font-semibold mb-3">基础配置</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SETTING_TEXTS.map((f) => {
                if (f.key === "favicon") {
                  const previewSrc = resolveIconPreviewSrc(fields.favicon);
                  return (
                    <div key={f.key}>
                      <label className="block text-xs mb-1">{f.label}</label>
                      <div className="flex items-center gap-2">
                        {previewSrc && (
                          <div className="w-9 h-9 rounded border border-gray-200 dark:border-gray-600 bg-gray-100 dark:bg-gray-900 flex items-center justify-center shrink-0 overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={previewSrc} alt="favicon" className="w-6 h-6 object-contain" />
                          </div>
                        )}
                        <input
                          className={`${inputCls} flex-1 min-w-0`}
                          value={fields[f.key] ?? ""}
                          placeholder={f.placeholder}
                          onChange={(e) => setField(f.key, e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => setIconPickerTarget({ type: "favicon", query: "home" })}
                          className="px-3 py-2 rounded border border-gray-300 dark:border-gray-600 text-xs shrink-0 inline-flex items-center gap-1"
                        >
                          <BiImage /> 选图标
                        </button>
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={f.key}>
                    <label className="block text-xs mb-1">
                      {f.label}
                      {f.hint && <span className="text-[11px] opacity-50"> -【{f.hint}】</span>}
                    </label>
                    <input
                      className={inputCls}
                      value={fields[f.key] ?? ""}
                      placeholder={f.placeholder}
                      onChange={(e) => setField(f.key, e.target.value)}
                    />
                  </div>
                );
              })}
              {SETTING_SELECTS.filter((f) => basicSelectKeys.has(f.key)).map(renderSelectField)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4">
              {SETTING_BOOLS.filter((f) => basicBoolKeys.has(f.key)).map((f) => (
                <label key={f.key} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(fields[f.key])}
                    onChange={(e) => setField(f.key, e.target.checked)}
                  />
                  {f.label}
                </label>
              ))}
            </div>
          </div>

          <div className={card}>
            <h2 className="font-semibold mb-3">服务商 API Key（providers）</h2>
            <textarea
              className={`${inputCls} font-mono text-xs`}
              rows={4}
              value={providersText}
              placeholder={"openweathermap: your-api-key\nweatherapi: your-api-key"}
              onChange={(e) => setProvidersText(e.target.value)}
            />
            <p className="text-[11px] opacity-50 mt-1">原始 YAML。这些密钥只在服务端使用，不会下发到首页。</p>
          </div>

          <details className={card}>
            <summary className="font-semibold cursor-pointer">其他高级设置（原始 YAML）</summary>
            <textarea
              className={`${inputCls} font-mono text-xs mt-3`}
              rows={8}
              value={advancedText}
              placeholder={"quicklaunch:\n  searchDescriptions: true\n  hideInternetSearch: true"}
              onChange={(e) => setAdvancedText(e.target.value)}
            />
            <p className="text-[11px] opacity-50 mt-1">
              上面表单没有覆盖到的 settings.yaml 字段都会出现在这里，保存时原样写回，不会丢失。
            </p>
          </details>
        </div>
      )}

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

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded bg-theme-500 text-white hover:bg-theme-600 disabled:opacity-50"
        >
          {saving ? "保存中…" : "保存设置"}
        </button>
        <button type="button" onClick={load} className="px-4 py-2 rounded border border-gray-300 dark:border-gray-600">
          放弃修改并重新加载
        </button>
      </div>

      <IconPicker
        isOpen={Boolean(iconPickerTarget)}
        onClose={() => setIconPickerTarget(null)}
        initialQuery={iconPickerTarget?.query || ""}
        onSelect={(val) => {
          if (iconPickerTarget?.type === "favicon") {
            setField("favicon", val);
          } else if (iconPickerTarget?.type === "layout") {
            updateRow(iconPickerTarget.idx, { icon: val });
          }
        }}
      />
    </form>
  );
}

// ----------------------------- 数据备份 / 还原 标签 -----------------------------

function BackupPanel() {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [includeAssets, setIncludeAssets] = useState(true);

  const card = "p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow";

  const exportBackup = async () => {
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/backup?includeAssets=${includeAssets ? "1" : "0"}`);
      if (!res.ok) throw new Error("导出失败");
      const text = await res.text();
      const bundle = JSON.parse(text);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      // 优先用服务端建议的文件名，否则退回到本地时间戳命名
      const disp = res.headers.get("Content-Disposition") || "";
      const m = disp.match(/filename="?([^";]+)"?/);
      a.download = m ? m[1] : `my-homepage-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const fileCount = bundle.files ? Object.keys(bundle.files).length : 0;
      setNotice(`已生成备份（含 ${fileCount} 个配置文件），浏览器开始下载`);
    } catch (e) {
      setError(e.message);
    }
  };

  const onPick = (e) => {
    const f = e.target.files && e.target.files[0];
    setRestoreFile(f || null);
    setError("");
    setNotice("");
  };

  const restore = async () => {
    if (!restoreFile) {
      setError("请先选择一个备份文件");
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const text = await restoreFile.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== "object" || !data.files || typeof data.files !== "object") {
        throw new Error("文件不是有效的备份（缺少 files 字段）");
      }
      const res = await fetch("/api/admin/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: data.files }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "还原失败");
      }
      const d = await res.json();
      const msg = `已还原：${d.files.join("、")}${d.revalidated ? "，首页已刷新" : "（首页缓存未刷新，可手动刷新）"}`;
      setNotice(msg);
      setRestoreFile(null);
      const input = document.getElementById("restore-input");
      if (input) input.value = "";
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <p className="text-sm opacity-60">
        将当前实例的<b>全部内容配置</b>
        打包导出，可一键整体还原到另一台机器。自动包含配置目录下的
        <b>所有配置文件</b>（书签、服务、站点、设置、组件 widgets、自定义样式等），本地背景图等二进制也以 base64
        内嵌。凭证与域名等环境配置<b>不在</b>备份范围内，请各自在目标机上维护。
      </p>
      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 px-3 py-2 text-sm">
          <BiErrorCircle className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className={card}>
        <h2 className="font-semibold mb-3">导出备份</h2>
        <p className="text-sm opacity-60 mb-3">把当前所有配置打包成一个 .json 文件下载到本地，便于迁移或灾难恢复。</p>
        <label className="flex items-center gap-2 text-sm mb-3">
          <input type="checkbox" checked={includeAssets} onChange={(e) => setIncludeAssets(e.target.checked)} />
          包含本地素材库（<code>config/assets/icons</code> 与 <code>wallpapers</code>）
        </label>
        <button
          type="button"
          onClick={exportBackup}
          className="px-4 py-2 rounded bg-theme-500 text-white hover:bg-theme-600 flex items-center gap-2"
        >
          <BiDownload /> 导出备份文件
        </button>
      </div>

      <div className={card}>
        <h2 className="font-semibold mb-3">从备份还原</h2>
        <p className="text-sm opacity-60 mb-3">
          选择一个之前导出的备份文件，整体覆盖当前配置。
          <b>还原前会自动为现有文件保留 .bak 备份</b>，可随时手动回退。
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <input id="restore-input" type="file" accept=".json,application/json" onChange={onPick} className="text-sm" />
          <ConfirmButton
            label={
              <span className="flex items-center gap-1">
                <BiUpload /> 还原
              </span>
            }
            hint="将覆盖当前配置，确定？"
            confirmText="确定还原"
            className="px-4 py-2 rounded bg-amber-500 text-white hover:bg-amber-600 flex items-center gap-1"
            onConfirm={restore}
          />
        </div>
        {restoreFile && (
          <p className="text-xs opacity-60 mt-2">
            已选择：{restoreFile.name}（{Math.max(1, Math.round(restoreFile.size / 1024))} KB）
          </p>
        )}
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 px-3 py-2 text-sm">
          <BiCheckCircle className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <p className="text-xs opacity-50">
        备份为纯 JSON 文本（本地背景图等二进制以 base64
        内嵌）；还原只覆盖备份中存在的配置文件，不会删除其它文件。登录密码与访问域名等环境配置请在目标机上单独设置。
      </p>
    </div>
  );
}

// ----------------------------- 系统更新 标签 -----------------------------

function formatUpdateTime(value) {
  if (!value) return "未知";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

function UpdatePanel() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (isManual = false) => {
    if (isManual) setChecking(true);
    else setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/update", { cache: "no-store" });
      if (!res.ok) throw new Error("检查版本状态失败");
      const data = await res.json();
      setStatus(data);
    } catch (e) {
      setError(e.message || "加载更新状态失败");
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const waitForRestart = async () => {
    setNotice("镜像拉取完成，容器正在重启，等待新版本恢复…");
    for (let i = 0; i < 45; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 2000));
      try {
        // eslint-disable-next-line no-await-in-loop
        const hc = await fetch("/api/healthcheck", { cache: "no-store" });
        if (hc.ok) {
          setNotice("新版本已就绪，正在刷新页面…");
          setTimeout(() => {
            window.location.reload();
          }, 800);
          return;
        }
      } catch (e) {
        // 容器重启期间健康检查暂时不可达属于正常现象
      }
    }
    setUpdating(false);
    setNotice("");
    setError("等待容器恢复超时，请稍后手动刷新页面或在宿主机上检查容器状态");
  };

  const triggerUpdate = async () => {
    setError("");
    setNotice("正在通知 Watchtower 拉取最新镜像，请勿关闭页面…");
    setUpdating(true);
    try {
      const res = await fetch("/api/admin/update", { method: "POST" });
      const contentType = res.headers.get("content-type") || "";
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setUpdating(false);
        setNotice(data.message || "Watchtower 检查完成，当前镜像已是最新，无需重启");
        await load(true);
        return;
      }

      if (contentType.includes("application/json")) {
        const data = await res.json().catch(() => null);
        if (data && data.error) {
          setUpdating(false);
          setNotice("");
          setError(data.error);
          return;
        }
      }

      if (res.status === 502 || res.status === 503 || res.status === 504) {
        await waitForRestart();
        return;
      }

      setUpdating(false);
      setNotice("");
      setError(`触发更新失败（HTTP ${res.status}）`);
    } catch (e) {
      await waitForRestart();
    }
  };

  if (loading) return <p className="text-sm opacity-60">加载中…</p>;

  const card = "p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow";
  const current = status?.current || {};
  const latest = status?.latest || null;
  const hasUpdate = status?.hasUpdate;

  let statusBadge = {
    text: "本地开发模式",
    cls: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300",
  };
  if (hasUpdate === true) {
    statusBadge = {
      text: "有新版本可用",
      cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    };
  } else if (hasUpdate === false) {
    statusBadge = {
      text: "已是最新版本",
      cls: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
    };
  }

  return (
    <div className="space-y-6">
      <p className="text-sm opacity-60">
        检查 GitHub 仓库最新提交，并通过同机 Watchtower HTTP API 手动拉取最新镜像并无缝重建容器（默认关闭定时轮询）。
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
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">版本状态</h2>
            <span className={`px-2 py-0.5 rounded text-xs font-medium ${statusBadge.cls}`}>{statusBadge.text}</span>
          </div>
          <button
            type="button"
            disabled={checking || updating}
            onClick={() => load(true)}
            className="px-3 py-1.5 rounded border border-gray-300 dark:border-gray-600 text-sm hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 flex items-center gap-1"
          >
            <BiRefresh className={checking ? "animate-spin" : ""} /> {checking ? "检查中…" : "重新检查"}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="p-3 rounded border border-gray-200 dark:border-gray-700">
            <div className="text-xs opacity-60 mb-1">当前运行版本</div>
            <div className="font-mono font-semibold">
              {current.version || "dev"}（{current.shortRevision || "dev"}）
            </div>
            <div className="text-xs opacity-60 mt-1">构建时间：{formatUpdateTime(current.buildTime)}</div>
          </div>

          <div className="p-3 rounded border border-gray-200 dark:border-gray-700">
            <div className="text-xs opacity-60 mb-1">
              远端最新提交（{status?.repo || "fu5502/my-homepage"} / {status?.branch || "main"}）
            </div>
            {latest ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold">{latest.shortRevision}</span>
                  {latest.url && (
                    <a
                      href={latest.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-theme-600 dark:text-theme-400 hover:underline flex items-center gap-0.5"
                    >
                      查看提交 <BiLinkExternal />
                    </a>
                  )}
                </div>
                <div className="text-xs mt-1 truncate" title={latest.message}>
                  {latest.message || "无提交说明"}
                </div>
                <div className="text-xs opacity-60 mt-1">提交时间：{formatUpdateTime(latest.date)}</div>
              </>
            ) : (
              <div className="text-xs opacity-60">暂未获取到远端版本信息</div>
            )}
          </div>
        </div>

        {status?.checkError && (
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-3">{status.checkError}（不影响下方拉取更新）</p>
        )}
      </div>

      <div className={card}>
        <h2 className="font-semibold mb-2">一键拉取更新（Docker）</h2>
        <p className="text-sm opacity-60 mb-4">
          点击后将通知同机 Watchtower 拉取最新镜像并按现有环境变量与挂载卷重建容器，整个过程约需 10~30 秒。
        </p>

        {!status?.enabled ? (
          <div className="space-y-3">
            <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 px-3 py-2 text-sm">
              尚未检测到 <code>WATCHTOWER_HTTP_API_TOKEN</code>。请先按仓库最新 <code>docker-compose.yml</code> 与{" "}
              <code>.env.example</code> 启用 <code>watchtower</code> 服务并配置 Token，在宿主机执行一次{" "}
              <code>docker compose up -d</code> 后即可使用后台一键更新。
            </div>
            <button
              type="button"
              disabled
              className="px-4 py-2 rounded bg-theme-500 text-white opacity-50 cursor-not-allowed flex items-center gap-1"
            >
              <BiCloudDownload /> 立即拉取并更新
            </button>
          </div>
        ) : updating ? (
          <button
            type="button"
            disabled
            className="px-4 py-2 rounded bg-theme-500 text-white opacity-70 cursor-wait flex items-center gap-1"
          >
            <BiRefresh className="animate-spin" /> 正在拉取更新…
          </button>
        ) : (
          <ConfirmButton
            label={
              <span className="flex items-center gap-1">
                <BiCloudDownload /> 立即拉取并更新
              </span>
            }
            hint="将拉取最新镜像并重启容器，确定？"
            confirmText="确认更新"
            className="px-4 py-2 rounded bg-theme-500 text-white hover:bg-theme-600 flex items-center gap-1"
            onConfirm={triggerUpdate}
          />
        )}
      </div>

      <details className={card}>
        <summary className="font-semibold cursor-pointer">首次启用或手动兜底更新命令</summary>
        <div className="text-xs opacity-70 mt-3 space-y-2">
          <p>若尚未部署 Watchtower 旁路容器，或容器异常无法通过页面触发时，可在宿主机 compose 目录执行：</p>
          <pre className="p-3 rounded bg-gray-100 dark:bg-gray-900 overflow-x-auto font-mono">
            {"docker compose pull\ndocker compose up -d"}
          </pre>
        </div>
      </details>
    </div>
  );
}

// ----------------------------- 外壳 / 标签切换 -----------------------------

export default function Admin() {
  const [tab, setTab] = useState("bookmarks");

  return (
    <div className="min-h-screen p-6 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <Head>
        <title>后台管理 · 我的导航面板</title>
        <meta name="description" content="管理书签、服务、站点信息与外观设置的私有仪表盘后台" />
      </Head>
      <div className="max-w-4xl mx-auto">
        <div className="flex items-start justify-between mb-6 gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <BiCog /> 后台管理
            </h1>
            <p className="text-sm opacity-60 mt-1">集中管理首页的书签、服务、站点信息与外观设置。</p>
          </div>
          <div className="flex items-center gap-4">
            <ConfirmButton
              label={
                <span className="flex items-center gap-1">
                  <BiLogOut /> 退出登录
                </span>
              }
              hint="确定退出登录？"
              confirmText="退出"
              onConfirm={() => signOut({ callbackUrl: "/auth/signin" })}
              className="flex items-center gap-1 text-theme-600 dark:text-theme-400 hover:underline"
            />
            <Link href="/" className="flex items-center gap-1 text-theme-600 dark:text-theme-400 hover:underline">
              <BiArrowBack /> 返回首页
            </Link>
          </div>
        </div>

        <div className="flex gap-2 mb-6 flex-wrap">
          <button
            onClick={() => setTab("bookmarks")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 ${
              tab === "bookmarks"
                ? "bg-theme-500 text-white"
                : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            }`}
          >
            <BiBook /> 书签链接
          </button>
          <button
            onClick={() => setTab("services")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 ${
              tab === "services"
                ? "bg-theme-500 text-white"
                : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            }`}
          >
            <BiServer /> 服务分组
          </button>
          <button
            onClick={() => setTab("assets")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 ${
              tab === "assets"
                ? "bg-theme-500 text-white"
                : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            }`}
          >
            <BiImages /> 素材库
          </button>
          <button
            onClick={() => setTab("site")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 ${
              tab === "site"
                ? "bg-theme-500 text-white"
                : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            }`}
          >
            <BiGlobe /> 站点信息
          </button>
          <button
            onClick={() => setTab("settings")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 ${
              tab === "settings"
                ? "bg-theme-500 text-white"
                : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            }`}
          >
            <BiSlider /> 全局设置
          </button>
          <button
            onClick={() => setTab("backup")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 ${
              tab === "backup"
                ? "bg-theme-500 text-white"
                : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            }`}
          >
            <BiArchive /> 数据备份
          </button>
          <button
            onClick={() => setTab("update")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 ${
              tab === "update"
                ? "bg-theme-500 text-white"
                : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            }`}
          >
            <BiCloudDownload /> 系统更新
          </button>
        </div>

        {tab === "bookmarks" && <BookmarksPanel />}
        {tab === "services" && <ServicesPanel />}
        {tab === "assets" && <AssetsPanel />}
        {tab === "site" && <SitePanel />}
        {tab === "settings" && <SettingsPanel />}
        {tab === "backup" && <BackupPanel />}
        {tab === "update" && <UpdatePanel />}

        <div
          id="admin-footer"
          className="mt-12 pt-5 border-t border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs opacity-60"
        >
          <span className="min-w-0 truncate">后台管理 · 使用 gethomepage/homepage 二开</span>
          <div className="flex items-center gap-4">
            <Version />
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="GitHub"
              className="flex items-center gap-1 shrink-0 hover:opacity-100"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                <path d="M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2c-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.07.78 2.16v3.2c0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5z" />
              </svg>
              <span>GitHub</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
