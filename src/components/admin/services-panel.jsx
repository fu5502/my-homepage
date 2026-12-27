import yaml from "js-yaml";
import { useCallback, useEffect, useRef, useState } from "react";
import { BiChevronDown, BiChevronRight, BiGridVertical, BiPlus, BiSearch, BiTrash } from "react-icons/bi";

import IconPicker from "./icon-picker";
import { ADMIN_CLS, BentoCard, ConfirmButton, GroupInput, IconPreviewBox, NoticeBanner } from "./ui";

function emptyServiceForm(group = "") {
  return {
    group,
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

export default function ServicesPanel({ onDataChanged, initialEdit = null, onInitialEditConsumed }) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState(() => new Set());
  const [dragGroup, setDragGroup] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);

  const [quickUrl, setQuickUrl] = useState("");
  const [form, setForm] = useState(emptyServiceForm());
  const [editing, setEditing] = useState(null);
  const [widgetText, setWidgetText] = useState("");
  const [optionsText, setOptionsText] = useState("");
  const [saving, setSaving] = useState(false);
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [duplicates, setDuplicates] = useState([]);
  const [candidateIcons, setCandidateIcons] = useState([]);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  const nameInputRef = useRef(null);
  const initializedExpand = useRef(false);
  const consumedEditRef = useRef("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/services");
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
    const svc = g?.services?.find((s) => s.name === initialEdit.name);
    if (svc) {
      consumedEditRef.current = token;
      setExpanded((prev) => new Set([...prev, g.name]));
      setEditing({ group: g.name, name: svc.name });
      setDuplicates([]);
      setCandidateIcons([]);
      setForm({
        group: g.name,
        name: svc.name,
        href: svc.href || "",
        icon: svc.icon || "",
        description: svc.description || "",
        server: svc.server || "",
        container: svc.container || "",
        ping: svc.ping || "",
        showStats: Boolean(svc.showStats),
      });
      setWidgetText(
        svc.widget && typeof svc.widget === "object" && Object.keys(svc.widget).length
          ? yaml.dump(svc.widget, { lineWidth: -1 })
          : "",
      );
      setOptionsText(
        svc.options && Array.isArray(svc.options) && svc.options.length
          ? yaml.dump(svc.options, { lineWidth: -1 })
          : "",
      );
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
    setForm(emptyServiceForm(preferredGroup || groups[0]?.name || ""));
    setEditing(null);
    setWidgetText("");
    setOptionsText("");
    setDuplicates([]);
    setCandidateIcons([]);
  };

  const fetchMetaForUrl = async (targetUrl, { overwriteEmptyOnly = true, prefillHref = false } = {}) => {
    const trimmed = String(targetUrl || "").trim();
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
        href: prefillHref ? trimmed : prev.href,
        group: prev.group || groups[0]?.name || "服务器监控",
        name: overwriteEmptyOnly ? prev.name || data.title || "" : data.title || prev.name,
        description: overwriteEmptyOnly
          ? prev.description || data.description || ""
          : data.description || prev.description,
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
    setWidgetText("");
    setOptionsText("");
    setForm({
      ...emptyServiceForm(form.group || groups[0]?.name || "服务器监控"),
      href: url,
    });
    setQuickUrl("");
    await fetchMetaForUrl(url, { overwriteEmptyOnly: false, prefillHref: true });
    nameInputRef.current?.focus();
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
    setSaving(true);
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
            body: JSON.stringify({ ...payload, oldGroup: editing.group, oldName: editing.name }),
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
      setGroups(await res.json());
      setExpanded((prev) => new Set([...prev, form.group]));
      setNotice(editing ? `已更新服务「${form.name}」` : `已添加服务「${form.name}」`);
      resetForm(form.group);
      onDataChanged?.();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setSaving(false);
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
      if (editing && editing.group === group && editing.name === name) resetForm();
      setNotice(`已删除服务「${name}」`);
      onDataChanged?.();
    } catch (e) {
      setError(e.message);
    }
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
      if (editing && editing.group === name) resetForm();
      setNotice(`已删除分组「${name}」`);
      onDataChanged?.();
    } catch (e) {
      setError(e.message);
    }
  };

  const editService = (group, svc) => {
    setEditing({ group, name: svc.name });
    setDuplicates([]);
    setCandidateIcons([]);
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
    setWidgetText(
      svc.widget && typeof svc.widget === "object" && Object.keys(svc.widget).length
        ? yaml.dump(svc.widget, { lineWidth: -1 })
        : "",
    );
    setOptionsText(
      svc.options && Array.isArray(svc.options) && svc.options.length ? yaml.dump(svc.options, { lineWidth: -1 }) : "",
    );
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
    const arr = [...group.services];
    const [moved] = arr.splice(from, 1);
    arr.splice(dropIndex, 0, moved);
    setGroups((prev) => prev.map((g) => (g.name === groupName ? { ...g, services: arr } : g)));
    try {
      const res = await fetch("/api/admin/services", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: groupName, order: arr.map((s) => s.name) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "排序保存失败");
      }
      setGroups(await res.json());
      setNotice(`已保存「${groupName}」的服务顺序`);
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

      <BentoCard className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              resetForm(form.group);
              nameInputRef.current?.focus();
            }}
            className={ADMIN_CLS.btnAccent}
          >
            <BiPlus className="w-4 h-4" /> 新增服务
          </button>
          <span className={`text-[12px] ${ADMIN_CLS.muted}`}>支持 Docker 绑定、健康检查与原始 YAML widget</span>
        </div>

        <form onSubmit={handleQuickAddBar} className="flex items-center gap-2 flex-1 lg:max-w-[520px]">
          <input
            type="text"
            value={quickUrl}
            onChange={(e) => setQuickUrl(e.target.value)}
            placeholder="快速粘贴服务 URL 抓取信息填入右侧，例如 http://192.168..."
            className={`${ADMIN_CLS.input} flex-1`}
          />
          <button type="submit" disabled={fetchingMeta} className={`${ADMIN_CLS.btnPrimary} shrink-0`}>
            {fetchingMeta ? "抓取中…" : "快速添加"}
          </button>
        </form>
      </BentoCard>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-4 items-start">
        <div className="space-y-3.5 min-w-0">
          {loading ? (
            <BentoCard className="p-8 text-center text-sm opacity-60">加载服务分组中…</BentoCard>
          ) : groups.length === 0 ? (
            <BentoCard className="p-8 text-center text-sm opacity-60">
              还没有任何分组，先在右侧添加一个服务吧。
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
                      <span className={ADMIN_CLS.pillCount}>{g.services.length}</span>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className={`hidden sm:inline text-[11px] ${ADMIN_CLS.muted}`}>拖拽排序</span>
                      <ConfirmButton
                        label={
                          <span className="inline-flex items-center gap-1">
                            <BiTrash className="w-3.5 h-3.5" /> 删分组
                          </span>
                        }
                        hint="删除整个分组？"
                        className={ADMIN_CLS.btnRowDanger}
                        onConfirm={() => deleteGroupFn(g.name)}
                      />
                    </div>
                  </div>

                  {open && (
                    <div className={ADMIN_CLS.divideList}>
                      {g.services.map((svc, i) => {
                        const isEditingRow = editing && editing.group === g.name && editing.name === svc.name;
                        const isDragging = dragGroup === g.name && dragIndex === i;
                        return (
                          <div
                            key={svc.name}
                            draggable
                            onDragStart={(e) => onDragStart(e, g.name, i)}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = "move";
                            }}
                            onDrop={(e) => onDrop(e, g.name, i)}
                            onClick={() => editService(g.name, svc)}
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
                              />
                              <IconPreviewBox icon={svc.icon} fallbackText={svc.name} size="md" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[13.5px] font-medium truncate">{svc.name}</span>
                                  {svc.widget?.type && (
                                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-stone-100 dark:bg-[#2E2A25] text-[#57534E] dark:text-[#D6D3D1]">
                                      {svc.widget.type}
                                    </span>
                                  )}
                                  {svc.container && (
                                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300">
                                      docker
                                    </span>
                                  )}
                                  {svc.ping && (
                                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                                      ping
                                    </span>
                                  )}
                                </div>
                                <div className={`font-mono text-[11.5px] truncate ${ADMIN_CLS.muted}`}>{svc.href}</div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                              {isEditingRow ? (
                                <button
                                  type="button"
                                  onClick={() => editService(g.name, svc)}
                                  className="px-2.5 py-1 rounded-lg bg-[#A85000]/15 dark:bg-amber-500/20 text-[#92400E] dark:text-amber-300 text-[11.5px] font-semibold"
                                >
                                  编辑中
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => editService(g.name, svc)}
                                  className={ADMIN_CLS.btnRowEdit}
                                >
                                  编辑
                                </button>
                              )}
                              <ConfirmButton
                                label="删除"
                                hint="删除？"
                                className={ADMIN_CLS.btnRowDanger}
                                onConfirm={() => deleteService(g.name, svc.name)}
                              />
                            </div>
                          </div>
                        );
                      })}
                      {g.services.length === 0 && (
                        <div className={`px-5 py-4 text-[12px] ${ADMIN_CLS.muted}`}>（空分组）</div>
                      )}
                    </div>
                  )}
                </BentoCard>
              );
            })
          )}
        </div>

        {/* Right: Sticky Bento Service Editor */}
        <BentoCard className="p-5 flex flex-col gap-4 lg:sticky lg:top-4">
          <div className={`flex items-center justify-between pb-3 border-b ${ADMIN_CLS.divider}`}>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold truncate">
                {editing ? `编辑服务 · ${editing.name}` : "新增服务"}
              </h2>
              <p className={`text-[11.5px] mt-0.5 ${ADMIN_CLS.muted}`}>
                {editing ? "保存后保留原分组排序位置" : "写入 config/services.yaml"}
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

          <form onSubmit={submitService} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className={ADMIN_CLS.label}>分组 *</label>
                <GroupInput
                  listId="svc-groups"
                  value={form.group}
                  groups={groups}
                  onChange={(v) => setForm({ ...form, group: v })}
                  placeholder="服务器监控"
                />
              </div>
              <div>
                <label className={ADMIN_CLS.label}>服务名称 *</label>
                <input
                  ref={nameInputRef}
                  className={ADMIN_CLS.input}
                  value={form.name}
                  placeholder="Synology"
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
            </div>

            <div>
              <label className={ADMIN_CLS.label}>跳转 URL *</label>
              <div className="flex items-center gap-2">
                <input
                  className={`${ADMIN_CLS.input} font-mono text-[12px] flex-1 min-w-0`}
                  value={form.href}
                  placeholder="https://nas.example.com:5001/"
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
                    <IconPreviewBox icon={form.icon} fallbackText={form.name} size="lg" />
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium truncate">
                        {form.icon ? "当前图标预览" : "未设置图标"}
                      </div>
                      <div className={`text-[11px] truncate ${ADMIN_CLS.muted}`}>支持本地缓存与在线库</div>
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
                  placeholder="/api/assets/icons/... 或 docker.png"
                  onChange={(e) => setForm({ ...form, icon: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className={ADMIN_CLS.label}>描述</label>
              <input
                className={ADMIN_CLS.input}
                value={form.description}
                placeholder="群晖内网/外网访问入口"
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <details
              className={`rounded-xl p-3 ${ADMIN_CLS.subSurface}`}
              open={Boolean(form.server || form.container || form.ping)}
            >
              <summary className="text-[12px] font-medium cursor-pointer">Docker 绑定与健康检查</summary>
              <div className="space-y-2.5 pt-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={ADMIN_CLS.label}>Docker 主机</label>
                    <input
                      className={`${ADMIN_CLS.input} h-8 text-[12px]`}
                      value={form.server}
                      placeholder="my-docker"
                      onChange={(e) => setForm({ ...form, server: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={ADMIN_CLS.label}>容器名</label>
                    <input
                      className={`${ADMIN_CLS.input} h-8 text-[12px]`}
                      value={form.container}
                      placeholder="portainer"
                      onChange={(e) => setForm({ ...form, container: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className={ADMIN_CLS.label}>健康检查 ping 地址</label>
                  <input
                    className={`${ADMIN_CLS.input} h-8 font-mono text-[11.5px]`}
                    value={form.ping}
                    placeholder="http://192.168.1.100:5000"
                    onChange={(e) => setForm({ ...form, ping: e.target.value })}
                  />
                </div>
                <label className="flex items-center gap-2 text-[12px]">
                  <input
                    type="checkbox"
                    checked={Boolean(form.showStats)}
                    onChange={(e) => setForm({ ...form, showStats: e.target.checked })}
                    className="rounded text-[#A85000] focus:ring-[#A85000]"
                  />
                  默认展开容器统计 (showStats)
                </label>
              </div>
            </details>

            <div>
              <label className={ADMIN_CLS.label}>
                监控组件 widget <span className={`font-normal ${ADMIN_CLS.muted}`}>(原始 YAML)</span>
              </label>
              <textarea
                className={`${ADMIN_CLS.textarea} font-mono text-[11.5px]`}
                rows={4}
                value={widgetText}
                placeholder={"type: qbittorrent\nurl: http://192.168.1.100:8080"}
                onChange={(e) => setWidgetText(e.target.value)}
              />
            </div>

            <div>
              <label className={ADMIN_CLS.label}>
                列表选项 options <span className={`font-normal ${ADMIN_CLS.muted}`}>(原始 YAML)</span>
              </label>
              <textarea
                className={`${ADMIN_CLS.textarea} font-mono text-[11.5px]`}
                rows={2}
                value={optionsText}
                placeholder={"- cpu\n- memory"}
                onChange={(e) => setOptionsText(e.target.value)}
              />
            </div>

            <div className={`pt-3 border-t ${ADMIN_CLS.divider} flex items-center gap-2.5`}>
              <button type="button" onClick={() => resetForm()} className={ADMIN_CLS.btnSecondary}>
                {editing ? "取消" : "重置"}
              </button>
              <button type="submit" disabled={saving} className={`${ADMIN_CLS.btnPrimary} flex-1`}>
                {saving ? "保存中…" : editing ? "保存更改" : "添加服务"}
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
    </div>
  );
}
