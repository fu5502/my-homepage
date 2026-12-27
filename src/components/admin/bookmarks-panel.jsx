import { useCallback, useEffect, useRef, useState } from "react";
import {
  BiBookmarkPlus,
  BiChevronDown,
  BiChevronRight,
  BiGridVertical,
  BiPlus,
  BiSearch,
  BiTrash,
  BiUpload,
} from "react-icons/bi";

import { BookmarkImportModal, BookmarkletModal } from "./bookmark-import-modal";
import IconPicker from "./icon-picker";
import { ADMIN_CLS, BentoCard, ConfirmButton, GroupInput, IconPreviewBox, NoticeBanner } from "./ui";

const EMPTY_FORM = {
  group: "",
  name: "",
  href: "",
  abbr: "",
  icon: "",
  description: "",
};

export default function BookmarksPanel({ onDataChanged, initialEdit = null, onInitialEditConsumed }) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState(() => new Set());
  const [dragGroup, setDragGroup] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);

  const [quickUrl, setQuickUrl] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [duplicates, setDuplicates] = useState([]);
  const [candidateIcons, setCandidateIcons] = useState([]);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [bookmarkletOpen, setBookmarkletOpen] = useState(false);

  const nameInputRef = useRef(null);
  const initializedExpand = useRef(false);
  const consumedEditRef = useRef("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/bookmarks");
      if (!res.ok) throw new Error("加载失败");
      const data = await res.json();
      setGroups(data);
      if (!initializedExpand.current && Array.isArray(data) && data.length > 0) {
        setExpanded(new Set(data.map((g) => g.name)));
        initializedExpand.current = true;
      }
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

  useEffect(() => {
    if (!initialEdit || !initialEdit.group || !initialEdit.name || groups.length === 0) return;
    const token = `${initialEdit.group}::${initialEdit.name}`;
    if (consumedEditRef.current === token) return;
    const g = groups.find((x) => x.name === initialEdit.group);
    const bm = g?.bookmarks?.find((b) => b.name === initialEdit.name);
    if (bm) {
      consumedEditRef.current = token;
      setExpanded((prev) => new Set([...prev, g.name]));
      setEditing({ group: g.name, name: bm.name });
      setDuplicates([]);
      setCandidateIcons([]);
      setForm({
        group: g.name,
        name: bm.name,
        href: bm.href || "",
        abbr: bm.abbr || "",
        icon: bm.icon || "",
        description: bm.description || "",
      });
      onInitialEditConsumed?.();
    }
  }, [initialEdit, groups, onInitialEditConsumed]);

  const toggleGroup = (name) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  const resetForm = (preferredGroup = "") => {
    setForm({ ...EMPTY_FORM, group: preferredGroup || groups[0]?.name || "" });
    setEditing(null);
    setDuplicates([]);
    setCandidateIcons([]);
  };

  const fetchMetaForUrl = async (targetUrl, { overwriteEmptyOnly = true, prefillHref = false } = {}) => {
    const trimmed = String(targetUrl || "").trim();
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
        href: prefillHref ? trimmed : prev.href,
        group: prev.group || groups[0]?.name || "快捷链接",
        name: overwriteEmptyOnly ? prev.name || data.title || "" : data.title || prev.name,
        description: overwriteEmptyOnly
          ? prev.description || data.description || ""
          : data.description || prev.description,
        abbr: overwriteEmptyOnly ? prev.abbr || data.abbr || "" : data.abbr || prev.abbr,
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

  const handleQuickAddBar = async (e) => {
    e.preventDefault();
    const url = quickUrl.trim();
    if (!url) return;
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      group: form.group || groups[0]?.name || "快捷链接",
      href: url,
    });
    setQuickUrl("");
    await fetchMetaForUrl(url, { overwriteEmptyOnly: false, prefillHref: true });
    nameInputRef.current?.focus();
  };

  const submitLink = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = editing
        ? await fetch("/api/admin/bookmarks", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...form, oldGroup: editing.group, oldName: editing.name }),
          })
        : await fetch("/api/admin/bookmarks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "保存失败");
      }
      const nextGroups = await res.json();
      setGroups(nextGroups);
      setExpanded((prev) => new Set([...prev, form.group]));
      setNotice(editing ? `已更新链接「${form.name}」` : `已添加链接「${form.name}」`);
      resetForm(form.group);
      onDataChanged?.();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setSaving(false);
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
      if (editing && editing.group === group && editing.name === name) resetForm();
      setNotice(`已删除链接「${name}」`);
      onDataChanged?.();
    } catch (e) {
      setError(e.message);
    }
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
      if (editing && editing.group === name) resetForm();
      setNotice(`已删除分类「${name}」`);
      onDataChanged?.();
    } catch (e) {
      setError(e.message);
    }
  };

  const editLink = (group, bm) => {
    setEditing({ group, name: bm.name });
    setDuplicates([]);
    setCandidateIcons([]);
    setForm({
      group,
      name: bm.name,
      href: bm.href || "",
      abbr: bm.abbr || "",
      icon: bm.icon || "",
      description: bm.description || "",
    });
  };

  const onDragStart = (e, groupName, index) => {
    setDragGroup(groupName);
    setDragIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };

  const onDrop = async (e, groupName, dropIndex) => {
    e.preventDefault();
    const from = Number(e.dataTransfer.getData("text/plain"));
    setDragGroup(null);
    setDragIndex(null);
    if (dragGroup !== groupName || Number.isNaN(from) || from === dropIndex) return;
    const group = groups.find((g) => g.name === groupName);
    if (!group) return;
    const arr = [...group.bookmarks];
    const [moved] = arr.splice(from, 1);
    arr.splice(dropIndex, 0, moved);
    setGroups((prev) => prev.map((g) => (g.name === groupName ? { ...g, bookmarks: arr } : g)));
    try {
      const res = await fetch("/api/admin/bookmarks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: groupName, order: arr.map((b) => b.name) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "排序保存失败");
      }
      setGroups(await res.json());
      setNotice(`已保存「${groupName}」的链接顺序`);
    } catch (err) {
      setError(err.message);
      load();
    }
  };

  const duplicateWarning =
    duplicates.length > 0
      ? `重复链接提醒：${duplicates
          .map((d) => `${d.kind === "service" ? "服务" : "书签"}「${d.group} / ${d.name}」`)
          .join("、")}`
      : "";

  return (
    <div className="space-y-4">
      <NoticeBanner error={error} notice={notice} warning={duplicateWarning} />

      {/* Action Bar + Inline Quick-Add Strip */}
      <BentoCard className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              resetForm(form.group);
              nameInputRef.current?.focus();
            }}
            className={ADMIN_CLS.btnAccent}
          >
            <BiPlus className="w-4 h-4" /> 新增站点链接
          </button>
          <button type="button" onClick={() => setImportOpen(true)} className={ADMIN_CLS.btnSecondary}>
            <BiUpload className="w-3.5 h-3.5" /> 导入浏览器书签
          </button>
          <button type="button" onClick={() => setBookmarkletOpen(true)} className={ADMIN_CLS.btnSecondary}>
            <BiBookmarkPlus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> 书签栏快捷收藏
          </button>
        </div>

        <form onSubmit={handleQuickAddBar} className="flex items-center gap-2 flex-1 lg:max-w-[520px]">
          <input
            type="text"
            value={quickUrl}
            onChange={(e) => setQuickUrl(e.target.value)}
            placeholder="快速粘贴 URL 即可抓取信息填入右侧，例如 https://..."
            className={`${ADMIN_CLS.input} flex-1`}
          />
          <button type="submit" disabled={fetchingMeta} className={`${ADMIN_CLS.btnPrimary} shrink-0`}>
            {fetchingMeta ? "抓取中…" : "快速添加"}
          </button>
        </form>
      </BentoCard>

      {/* Main 2-Column Bento Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-4 items-start">
        {/* Left: Modular Bento Group Cards */}
        <div className="space-y-3.5 min-w-0">
          {loading ? (
            <BentoCard className="p-8 text-center text-sm opacity-60">加载书签列表中…</BentoCard>
          ) : groups.length === 0 ? (
            <BentoCard className="p-8 text-center text-sm opacity-60">
              还没有任何分类，先在右侧新增一条站点链接或导入浏览器书签吧。
            </BentoCard>
          ) : (
            groups.map((g) => {
              const open = expanded.has(g.name);
              return (
                <BentoCard key={g.name} className="overflow-hidden">
                  <div
                    className={`px-4 sm:px-5 py-3 bg-[#FAF9F6] dark:bg-[#24211D] ${
                      open ? `border-b ${ADMIN_CLS.divider}` : ""
                    } flex items-center justify-between gap-2`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleGroup(g.name)}
                      className="flex items-center gap-2 text-left min-w-0"
                    >
                      {open ? (
                        <BiChevronDown className="w-4 h-4 text-[#78716C] shrink-0" />
                      ) : (
                        <BiChevronRight className="w-4 h-4 text-[#78716C] shrink-0" />
                      )}
                      <span className="text-[13.5px] font-semibold truncate">{g.name}</span>
                      <span className={ADMIN_CLS.pillCount}>{g.bookmarks.length}</span>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className={`hidden sm:inline text-[11px] ${ADMIN_CLS.muted}`}>拖拽排序</span>
                      <ConfirmButton
                        label={
                          <span className="inline-flex items-center gap-1">
                            <BiTrash className="w-3.5 h-3.5" /> 删分类
                          </span>
                        }
                        hint="删除整个分类？"
                        className={ADMIN_CLS.btnRowDanger}
                        onConfirm={() => deleteGroupFn(g.name)}
                      />
                    </div>
                  </div>

                  {open && (
                    <div className={ADMIN_CLS.divideList}>
                      {g.bookmarks.map((bm, i) => {
                        const isEditingRow = editing && editing.group === g.name && editing.name === bm.name;
                        const isDragging = dragGroup === g.name && dragIndex === i;
                        return (
                          <div
                            key={bm.name}
                            draggable
                            onDragStart={(e) => onDragStart(e, g.name, i)}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = "move";
                            }}
                            onDrop={(e) => onDrop(e, g.name, i)}
                            onClick={() => editLink(g.name, bm)}
                            className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                              isEditingRow
                                ? "bg-amber-50/70 dark:bg-amber-950/35"
                                : "hover:bg-[#FAF9F6] dark:hover:bg-[#24211D]/60"
                            } ${isDragging ? "opacity-40" : ""}`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <BiGridVertical
                                className={`w-4 h-4 shrink-0 cursor-grab active:cursor-grabbing ${
                                  isEditingRow
                                    ? "text-[#A85000] dark:text-amber-400"
                                    : "text-[#D6D3CB] dark:text-[#44403C]"
                                }`}
                                title="拖动调整顺序"
                              />
                              <IconPreviewBox icon={bm.icon} fallbackText={bm.abbr || bm.name} size="md" />
                              <div className="min-w-0 sm:flex sm:items-center sm:gap-3">
                                <span className="block text-[13.5px] font-medium truncate sm:w-32 sm:shrink-0">
                                  {bm.name}
                                </span>
                                <span className={`block font-mono text-[12px] truncate ${ADMIN_CLS.muted}`}>
                                  {bm.href}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                              {isEditingRow ? (
                                <button
                                  type="button"
                                  onClick={() => editLink(g.name, bm)}
                                  className="px-2.5 py-1 rounded-lg bg-[#A85000]/15 dark:bg-amber-500/20 text-[#92400E] dark:text-amber-300 text-[11.5px] font-semibold"
                                >
                                  编辑中
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => editLink(g.name, bm)}
                                  className={ADMIN_CLS.btnRowEdit}
                                >
                                  编辑
                                </button>
                              )}
                              <ConfirmButton
                                label="删除"
                                hint="删除？"
                                className={ADMIN_CLS.btnRowDanger}
                                onConfirm={() => deleteLink(g.name, bm.name)}
                              />
                            </div>
                          </div>
                        );
                      })}
                      {g.bookmarks.length === 0 && (
                        <div className={`px-5 py-4 text-[12px] ${ADMIN_CLS.muted}`}>（空分类）</div>
                      )}
                    </div>
                  )}
                </BentoCard>
              );
            })
          )}
        </div>

        {/* Right: Sticky Bento Edit Inspector */}
        <BentoCard className="p-5 flex flex-col gap-4 lg:sticky lg:top-4">
          <div className={`flex items-center justify-between pb-3 border-b ${ADMIN_CLS.divider}`}>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold truncate">
                {editing ? `编辑书签 · ${editing.name}` : "新增站点链接"}
              </h2>
              <p className={`text-[11.5px] mt-0.5 ${ADMIN_CLS.muted}`}>
                {editing ? "保存后保留原分组排序位置" : "写入 config/bookmarks.yaml"}
              </p>
            </div>
            <span
              className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full font-medium border ${
                editing
                  ? "bg-amber-50 dark:bg-amber-950/45 text-[#A85000] dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60"
                  : "bg-[#FAF9F6] dark:bg-[#24211D] text-[#57534E] dark:text-[#A8A29E] border-[#E7E4DC] dark:border-[#35302A]"
              }`}
            >
              {editing ? "编辑中" : "新建"}
            </span>
          </div>

          <form onSubmit={submitLink} className="space-y-3">
            <div>
              <label className={ADMIN_CLS.label}>分类 *</label>
              <GroupInput
                listId="bm-groups"
                value={form.group}
                groups={groups}
                onChange={(v) => setForm({ ...form, group: v })}
                placeholder="选择或输入新分类，如 开发工具"
              />
            </div>

            <div className="grid grid-cols-[1fr_92px] gap-2.5">
              <div>
                <label className={ADMIN_CLS.label}>名称 *</label>
                <input
                  ref={nameInputRef}
                  className={ADMIN_CLS.input}
                  value={form.name}
                  placeholder="GitHub"
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className={ADMIN_CLS.label}>缩写</label>
                <input
                  className={ADMIN_CLS.input}
                  value={form.abbr}
                  placeholder="GH"
                  onChange={(e) => setForm({ ...form, abbr: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className={ADMIN_CLS.label}>链接 URL *</label>
              <div className="flex items-center gap-2">
                <input
                  className={`${ADMIN_CLS.input} font-mono text-[12px] flex-1 min-w-0`}
                  value={form.href}
                  placeholder="https://github.com"
                  onChange={(e) => setForm({ ...form, href: e.target.value })}
                  required
                />
                <button
                  type="button"
                  disabled={fetchingMeta}
                  onClick={() => fetchMetaForUrl(form.href)}
                  className={`${ADMIN_CLS.btnSecondary} text-[#A85000] dark:text-amber-400 shrink-0`}
                >
                  <BiSearch className="w-3.5 h-3.5" /> {fetchingMeta ? "抓取中" : "智能抓取"}
                </button>
              </div>
            </div>

            <div>
              <label className={ADMIN_CLS.label}>图标</label>
              <div className={`p-2.5 rounded-xl ${ADMIN_CLS.subSurface} space-y-2`}>
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <IconPreviewBox icon={form.icon} fallbackText={form.abbr || form.name} size="lg" />
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium truncate">
                        {form.icon ? "当前图标预览" : "未设置图标"}
                      </div>
                      <div className={`text-[11px] truncate ${ADMIN_CLS.muted}`}>
                        {form.icon ? "支持本地缓存与在线库" : "将显示文字缩写"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen(true)}
                    className={`${ADMIN_CLS.btnRowEdit} h-8 px-3 shrink-0`}
                  >
                    选择图标
                  </button>
                </div>
                <input
                  className={`${ADMIN_CLS.input} h-8 font-mono text-[11.5px]`}
                  value={form.icon}
                  placeholder="/api/assets/icons/... 或 github.png"
                  onChange={(e) => setForm({ ...form, icon: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className={ADMIN_CLS.label}>描述</label>
              <textarea
                rows={2}
                className={`${ADMIN_CLS.textarea} resize-none`}
                value={form.description}
                placeholder="代码托管与开源协作平台"
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className={`pt-3 border-t ${ADMIN_CLS.divider} flex items-center gap-2.5`}>
              <button type="button" onClick={() => resetForm()} className={ADMIN_CLS.btnSecondary}>
                {editing ? "取消" : "重置"}
              </button>
              <button type="submit" disabled={saving} className={`${ADMIN_CLS.btnPrimary} flex-1`}>
                {saving ? "保存中…" : editing ? "保存更改" : "添加链接"}
              </button>
            </div>
          </form>
        </BentoCard>
      </div>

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
          setExpanded(new Set((nextGroups || []).map((g) => g.name)));
          setNotice(msg);
          onDataChanged?.();
        }}
      />
      <BookmarkletModal isOpen={bookmarkletOpen} onClose={() => setBookmarkletOpen(false)} />
    </div>
  );
}
