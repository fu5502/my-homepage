import yaml from "js-yaml";
import { useCallback, useEffect, useState } from "react";
import { BiGridVertical, BiImage, BiImages, BiMoon, BiPlus, BiSun, BiTrash, BiUpload } from "react-icons/bi";
import { getAppearanceProps, resolveBackgroundState } from "utils/styles/appearance";

import IconPicker from "./icon-picker";
import StepperSlider from "./stepper-slider";
import { ADMIN_CLS, BentoCard, IconPreviewBox, NoticeBanner } from "./ui";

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
  { key: "title", label: "站点标题", placeholder: "我的导航页", hint: "浏览器标签页与顶部标题" },
  { key: "favicon", label: "Favicon 图标 URL", placeholder: "https://example.com/favicon.png" },
  { key: "base", label: "Base URL", placeholder: "反代到子路径时才填" },
];

const SETTING_SELECTS = [
  { key: "language", label: "界面语言", empty: "默认（English）", options: LANGUAGES },
  {
    key: "theme",
    label: "明暗主题",
    empty: "允许用户自行切换",
    options: [
      ["light", "浅色"],
      ["dark", "深色"],
    ],
  },
  { key: "color", label: "主题配色", empty: "允许用户自行切换", options: THEME_COLORS.map((c) => [c, c]) },
  {
    key: "headerStyle",
    label: "页眉样式",
    empty: "默认",
    options: [
      ["underlined", "underlined 下划线"],
      ["boxed", "boxed 盒子"],
      ["clean", "clean 简洁"],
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
  { key: "iconStyle", label: "图标样式", empty: "默认", options: [["theme", "theme 主题着色"]] },
  {
    key: "statusStyle",
    label: "状态指示样式",
    empty: "默认",
    options: [
      ["dot", "dot 圆点"],
      ["basic", "basic 文字"],
    ],
  },
  { key: "cardBlur", label: "卡片毛玻璃", empty: "不启用", options: BLUR_LEVELS.map((b) => [b, b]) },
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
  { key: "maxGroupColumns", label: "分组最大列数", min: 1, max: 10, hint: "超宽屏 > 6 列时生效" },
];

const BG_NUMBERS = [
  { key: "brightness", label: "亮度 brightness", min: 0, max: 200, fallback: 100, hint: "100 = 原始亮度" },
  { key: "opacity", label: "通用不透明度 opacity", min: 0, max: 100, fallback: 100, hint: "0 = 完全透明" },
  { key: "saturate", label: "饱和度 saturate", min: 0, max: 200, fallback: 100, hint: "0 = 黑白" },
  { key: "contrast", label: "对比度 contrast", min: 0, max: 200, fallback: 100, hint: "70-80 更柔和" },
  { key: "grayscale", label: "灰度 grayscale", min: 0, max: 100, fallback: 0, hint: "100 = 黑白" },
  { key: "hueRotate", label: "色相旋转 hueRotate", min: 0, max: 360, fallback: 0, hint: "单位：度" },
];

const LAYOUT_KNOWN_KEYS = ["icon", "style", "cardStyle", "columns", "header", "iconsOnly", "initiallyCollapsed"];

const MANAGED_SETTING_KEYS = new Set([
  ...SETTING_TEXTS.map((f) => f.key),
  ...SETTING_SELECTS.map((f) => f.key),
  ...SETTING_BOOLS.map((f) => f.key),
  ...SETTING_NUMBERS.map((f) => f.key),
  "cardRadius",
  "cardOpacity",
  "showNavRail",
  "enableContextMenu",
  "serviceCardStyle",
  "background",
  "layout",
  "providers",
]);

export default function SettingsPanel({ onDataChanged }) {
  const [subTab, setSubTab] = useState("visual");
  const [previewTheme, setPreviewTheme] = useState("dark");
  const [fields, setFields] = useState({});
  const [showNavRail, setShowNavRail] = useState(true);
  const [enableContextMenu, setEnableContextMenu] = useState(true);
  const [serviceCardStyle, setServiceCardStyle] = useState("");
  const [cardRadius, setCardRadius] = useState("");
  const [cardOpacity, setCardOpacity] = useState("");
  const [bg, setBg] = useState({ image: "", blur: "", disabled: false, lightOpacity: "", darkOpacity: "" });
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
      setEnableContextMenu(data.enableContextMenu !== false);
      setServiceCardStyle(data.serviceCardStyle ?? "");
      setCardRadius(data.cardRadius ?? "");
      setCardOpacity(data.cardOpacity ?? "");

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
            cardStyle: o.cardStyle ?? "",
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
      onDataChanged?.();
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

    if (enableContextMenu === false) payload.enableContextMenu = false;
    else delete payload.enableContextMenu;

    if (serviceCardStyle) payload.serviceCardStyle = serviceCardStyle;
    else delete payload.serviceCardStyle;

    if (String(cardRadius ?? "").trim() !== "") {
      const r = Number(cardRadius);
      if (Number.isNaN(r)) throw new Error("卡片圆角必须是数字");
      payload.cardRadius = r;
    } else {
      delete payload.cardRadius;
    }

    if (String(cardOpacity ?? "").trim() !== "") {
      const o = Number(cardOpacity);
      if (Number.isNaN(o)) throw new Error("卡片背景不透明度必须是数字");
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
      if (row.cardStyle) o.cardStyle = row.cardStyle;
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
    } catch (e2) {
      setError(e2.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <BentoCard className="p-8 text-center text-sm opacity-60">加载全局设置中…</BentoCard>;
  }

  const previewBgState = resolveBackgroundState(
    { background: { ...bg, disabled: Boolean(bg.disabled) } },
    previewTheme,
  );
  const previewAppearance = getAppearanceProps({ cardRadius, cardOpacity });
  const previewOverlayColor = previewTheme === "light" ? "248,250,252" : "17,24,39";
  const sampleCardStyle = {
    borderRadius: previewAppearance.style["--card-radius"] || "10px",
    backgroundColor:
      previewAppearance.style["--card-bg-opacity"] !== undefined
        ? `rgba(${previewTheme === "light" ? "255,255,255" : "15,23,42"}, ${Number(cardOpacity) / 100})`
        : previewTheme === "light"
          ? "rgba(255,255,255,0.55)"
          : "rgba(255,255,255,0.08)",
  };

  const visualSelectKeys = new Set(["theme", "color", "headerStyle", "cardBlur"]);
  const basicSelectKeys = new Set(["language", "target", "iconStyle", "statusStyle"]);
  const layoutBoolKeys = new Set(["disableCollapse", "fiveColumns", "fullWidth", "useEqualHeights"]);
  const basicBoolKeys = new Set(["hideVersion", "disableUpdateCheck", "hideErrors", "showStats"]);

  const renderSelectField = (f) => {
    const current = fields[f.key] ?? "";
    const known = f.options.some(([v]) => v === current);
    return (
      <div key={f.key}>
        <label className={ADMIN_CLS.label}>{f.label}</label>
        <select className={ADMIN_CLS.input} value={current} onChange={(e) => setField(f.key, e.target.value)}>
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
    <form onSubmit={save} className="space-y-4">
      <NoticeBanner error={error} notice={notice} />

      <BentoCard className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className={`inline-flex rounded-xl p-1 gap-1 ${ADMIN_CLS.subSurface}`}>
          {[
            ["visual", "视觉与背景"],
            ["layout", "布局与分组"],
            ["basic", "基础与高级"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`px-3.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
                subTab === key
                  ? "bg-[#292524] text-[#FAF9F6] dark:bg-[#F5F5F4] dark:text-[#1C1917]"
                  : "text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F5F4]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className={`text-[11.5px] ${ADMIN_CLS.muted}`}>
          保存后写回 config/settings.yaml（原 YAML 注释会丢失）
        </span>
      </BentoCard>

      {subTab === "visual" && (
        <div className="space-y-4">
          <BentoCard className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-[14px] font-semibold">壁纸与实时预览</h2>
              <div className={`inline-flex rounded-xl overflow-hidden text-[11.5px] ${ADMIN_CLS.subSurface}`}>
                <button
                  type="button"
                  onClick={() => setPreviewTheme("light")}
                  className={`px-3 py-1.5 inline-flex items-center gap-1 ${
                    previewTheme === "light"
                      ? "bg-[#292524] text-white dark:bg-[#F5F5F4] dark:text-[#1C1917]"
                      : ADMIN_CLS.muted
                  }`}
                >
                  <BiSun /> 浅色预览
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTheme("dark")}
                  className={`px-3 py-1.5 inline-flex items-center gap-1 ${
                    previewTheme === "dark"
                      ? "bg-[#292524] text-white dark:bg-[#F5F5F4] dark:text-[#1C1917]"
                      : ADMIN_CLS.muted
                  }`}
                >
                  <BiMoon /> 深色预览
                </button>
              </div>
            </div>

            <div
              className={`relative h-48 rounded-2xl overflow-hidden border border-[#E7E4DC] dark:border-[#2E2A25] ${
                previewTheme === "light" ? "bg-[#F2EFE9]" : "bg-[#141210]"
              }`}
            >
              {previewBgState.backgroundImage ? (
                <div
                  className="absolute inset-0 bg-cover bg-center"
                  style={{ backgroundImage: `url('${previewBgState.backgroundImage}')` }}
                />
              ) : (
                <div className={`absolute inset-0 flex items-center justify-center text-[12px] ${ADMIN_CLS.muted}`}>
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
                      previewTheme === "light" ? "text-[#1C1917]" : "text-white"
                    }`}
                  >
                    <div className="text-[13.5px] font-semibold">示例服务卡片</div>
                    <div className="text-[11px] opacity-75">圆角与卡片透明度实时生效</div>
                  </div>
                </div>
                <span className="self-start px-2.5 py-0.5 rounded-full bg-black/50 text-[11px] text-white">
                  实时预览 · {previewTheme === "light" ? "浅色" : "深色"}遮罩{" "}
                  {Math.round((1 - previewBgState.opacity) * 100)}%
                </span>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(bg.disabled)}
                onChange={(e) => setBgField("disabled", e.target.checked)}
                className="rounded text-[#A85000] focus:ring-[#A85000]"
              />
              纯净画布模式（暂时关闭壁纸展示，但保留下方壁纸地址）
            </label>

            <div>
              <label className={ADMIN_CLS.label}>背景图片地址</label>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  className={`${ADMIN_CLS.input} font-mono text-[12px] flex-1 min-w-[200px]`}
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
                  className={`${ADMIN_CLS.btnSecondary} shrink-0`}
                >
                  <BiImages className="w-3.5 h-3.5" /> 素材库选壁纸
                </button>
                <label className={`${ADMIN_CLS.btnAccent} cursor-pointer shrink-0`}>
                  <BiUpload className="w-3.5 h-3.5" /> {uploadingWp ? "上传中…" : "上传壁纸"}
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
              <div className={`rounded-xl p-3 ${ADMIN_CLS.subSurface}`}>
                {wallpapers.length === 0 ? (
                  <p className={`text-[12px] ${ADMIN_CLS.muted}`}>壁纸素材库暂无图片，请点击右侧「上传壁纸」。</p>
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
                        className={`relative h-20 rounded-xl overflow-hidden border-2 transition ${
                          bg.image === wp.url ? "border-[#A85000]" : "border-transparent hover:border-amber-500/60"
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

            <div className={`grid grid-cols-1 gap-3.5 pt-4 border-t ${ADMIN_CLS.divider}`}>
              <StepperSlider
                label="浅色模式壁纸可见度 lightOpacity"
                hint="100% = 纯壁纸无遮罩"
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
                hint="建议 30–60%"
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
          </BentoCard>

          <BentoCard className="p-5 space-y-4">
            <h2 className="text-[14px] font-semibold">主题与卡片质感</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {SETTING_SELECTS.filter((f) => visualSelectKeys.has(f.key)).map(renderSelectField)}
            </div>
            <div className={`space-y-3.5 pt-4 border-t ${ADMIN_CLS.divider}`}>
              <StepperSlider
                label="全局卡片圆角 cardRadius"
                hint="留空保持默认"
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
                hint="0% 透明，100% 实色"
                min={0}
                max={100}
                unit="%"
                value={cardOpacity}
                fallback={20}
                onChange={setCardOpacity}
                onClear={() => setCardOpacity("")}
              />
            </div>
          </BentoCard>
        </div>
      )}

      {subTab === "layout" && (
        <div className="space-y-4">
          <BentoCard className="p-5 space-y-4">
            <h2 className="text-[14px] font-semibold">版面与交互开关</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SETTING_NUMBERS.map((f) => (
                <div key={f.key}>
                  <label className={ADMIN_CLS.label}>
                    {f.label}
                    {f.hint && <span className={`font-normal ml-1.5 text-[11px] ${ADMIN_CLS.muted}`}>· {f.hint}</span>}
                  </label>
                  <input
                    type="number"
                    min={f.min}
                    max={f.max}
                    className={ADMIN_CLS.input}
                    value={fields[f.key] ?? ""}
                    placeholder="未设置"
                    onChange={(e) => setField(f.key, e.target.value)}
                  />
                </div>
              ))}
              <div>
                <label className={ADMIN_CLS.label}>服务链接卡片样式 serviceCardStyle</label>
                <select
                  className={ADMIN_CLS.input}
                  value={serviceCardStyle}
                  onChange={(e) => setServiceCardStyle(e.target.value)}
                >
                  <option value="">左图标右标题（默认经典）</option>
                  <option value="icon-top">上图标下标题（AnGe-Panel 图标样式，监控卡自动保持原样）</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
              <label className="flex items-center gap-2 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showNavRail}
                  onChange={(e) => setShowNavRail(e.target.checked)}
                  className="rounded text-[#A85000] focus:ring-[#A85000]"
                />
                宽屏显示左侧分组目录轨（showNavRail）
              </label>
              <label className="flex items-center gap-2 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableContextMenu}
                  onChange={(e) => setEnableContextMenu(e.target.checked)}
                  className="rounded text-[#A85000] focus:ring-[#A85000]"
                />
                启用前台卡片右键菜单（Shift+右键用原生）
              </label>
              {SETTING_BOOLS.filter((f) => layoutBoolKeys.has(f.key)).map((f) => (
                <label key={f.key} className="flex items-center gap-2 text-[13px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(fields[f.key])}
                    onChange={(e) => setField(f.key, e.target.checked)}
                    className="rounded text-[#A85000] focus:ring-[#A85000]"
                  />
                  {f.label}
                </label>
              ))}
            </div>
          </BentoCard>

          <BentoCard className="overflow-hidden">
            <div
              className={`px-5 py-3.5 bg-[#FAF9F6] dark:bg-[#24211D] border-b ${ADMIN_CLS.divider} flex items-center justify-between`}
            >
              <div>
                <h2 className="text-[14px] font-semibold">分组布局 layout（支持拖拽排序）</h2>
                <p className={`text-[11.5px] mt-0.5 ${ADMIN_CLS.muted}`}>分组名需与书签/服务分组名一致</p>
              </div>
              <button
                type="button"
                className={ADMIN_CLS.btnAccent}
                onClick={() =>
                  setLayoutRows((prev) => [
                    ...prev,
                    {
                      name: "",
                      icon: "",
                      style: "",
                      cardStyle: "",
                      columns: "",
                      header: "",
                      iconsOnly: false,
                      initiallyCollapsed: false,
                      extra: {},
                    },
                  ])
                }
              >
                <BiPlus className="w-4 h-4" /> 添加分组
              </button>
            </div>

            <div className="p-5 space-y-3">
              {layoutRows.length === 0 && (
                <p className={`text-[13px] text-center py-4 ${ADMIN_CLS.muted}`}>还没有配置任何分组布局。</p>
              )}
              {layoutRows.map((row, idx) => (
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
                  className={`p-4 rounded-xl ${ADMIN_CLS.subSurface} space-y-3 ${dragRowIdx === idx ? "opacity-50" : ""}`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <div>
                      <label className={ADMIN_CLS.label}>分组名称</label>
                      <input
                        className={ADMIN_CLS.input}
                        value={row.name}
                        placeholder="服务器监控"
                        onChange={(e) => updateRow(idx, { name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={ADMIN_CLS.label}>图标 URL / 名称</label>
                      <div className="flex gap-1.5">
                        <input
                          className={`${ADMIN_CLS.input} font-mono text-[12px] flex-1 min-w-0`}
                          value={row.icon}
                          placeholder="docker.png"
                          onChange={(e) => updateRow(idx, { icon: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => setIconPickerTarget({ type: "layout", idx, query: row.name })}
                          className={`${ADMIN_CLS.btnSecondary} px-2.5 shrink-0`}
                          title="选择分组图标"
                        >
                          <BiImage className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className={ADMIN_CLS.label}>排列方式 style</label>
                      <select
                        className={ADMIN_CLS.input}
                        value={row.style}
                        onChange={(e) => updateRow(idx, { style: e.target.value })}
                      >
                        <option value="">默认</option>
                        <option value="row">row 横排</option>
                        <option value="column">column 竖排</option>
                      </select>
                    </div>
                    <div>
                      <label className={ADMIN_CLS.label}>卡片样式 cardStyle</label>
                      <select
                        className={ADMIN_CLS.input}
                        value={row.cardStyle ?? ""}
                        onChange={(e) => updateRow(idx, { cardStyle: e.target.value })}
                      >
                        <option value="">跟随全局</option>
                        <option value="default">左图标右标题（经典）</option>
                        <option value="icon-top">上图标下标题（AnGe-Panel）</option>
                      </select>
                    </div>
                    <div>
                      <label className={ADMIN_CLS.label}>列数 columns</label>
                      <input
                        type="number"
                        min={1}
                        className={ADMIN_CLS.input}
                        value={row.columns}
                        placeholder="未设置（如 12、16、18）"
                        onChange={(e) => updateRow(idx, { columns: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={ADMIN_CLS.label}>分组标题 header</label>
                      <select
                        className={ADMIN_CLS.input}
                        value={row.header}
                        onChange={(e) => updateRow(idx, { header: e.target.value })}
                      >
                        <option value="">默认（显示）</option>
                        <option value="true">显示</option>
                        <option value="false">隐藏</option>
                      </select>
                    </div>
                    <div className="flex items-end gap-4 text-[12.5px] pb-2">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.iconsOnly}
                          onChange={(e) => updateRow(idx, { iconsOnly: e.target.checked })}
                          className="rounded text-[#A85000] focus:ring-[#A85000]"
                        />
                        仅图标
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.initiallyCollapsed}
                          onChange={(e) => updateRow(idx, { initiallyCollapsed: e.target.checked })}
                          className="rounded text-[#A85000] focus:ring-[#A85000]"
                        />
                        默认折叠
                      </label>
                    </div>
                  </div>
                  <div className={`flex items-center gap-3 pt-2 border-t ${ADMIN_CLS.divider}`}>
                    <span className={`inline-flex items-center gap-1 text-[11.5px] cursor-grab ${ADMIN_CLS.muted}`}>
                      <BiGridVertical /> 拖拽排序
                    </span>
                    <button type="button" className={ADMIN_CLS.btnRowEdit} onClick={() => moveRow(idx, -1)}>
                      ↑ 上移
                    </button>
                    <button type="button" className={ADMIN_CLS.btnRowEdit} onClick={() => moveRow(idx, 1)}>
                      ↓ 下移
                    </button>
                    <button
                      type="button"
                      className={`${ADMIN_CLS.btnRowDanger} ml-auto`}
                      onClick={() => setLayoutRows((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <BiTrash className="w-3.5 h-3.5" /> 移除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </BentoCard>
        </div>
      )}

      {subTab === "basic" && (
        <div className="space-y-4">
          <BentoCard className="p-5 space-y-4">
            <h2 className="text-[14px] font-semibold">基础配置</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SETTING_TEXTS.map((f) =>
                f.key === "favicon" ? (
                  <div key={f.key}>
                    <label className={ADMIN_CLS.label}>{f.label}</label>
                    <div className="flex items-center gap-2">
                      <IconPreviewBox icon={fields.favicon} fallbackText="FV" size="md" />
                      <input
                        className={`${ADMIN_CLS.input} font-mono text-[12px] flex-1 min-w-0`}
                        value={fields[f.key] ?? ""}
                        placeholder={f.placeholder}
                        onChange={(e) => setField(f.key, e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setIconPickerTarget({ type: "favicon", query: "home" })}
                        className={`${ADMIN_CLS.btnSecondary} shrink-0`}
                      >
                        <BiImage className="w-3.5 h-3.5" /> 选图标
                      </button>
                    </div>
                  </div>
                ) : (
                  <div key={f.key}>
                    <label className={ADMIN_CLS.label}>
                      {f.label}
                      {f.hint && (
                        <span className={`font-normal ml-1.5 text-[11px] ${ADMIN_CLS.muted}`}>· {f.hint}</span>
                      )}
                    </label>
                    <input
                      className={ADMIN_CLS.input}
                      value={fields[f.key] ?? ""}
                      placeholder={f.placeholder}
                      onChange={(e) => setField(f.key, e.target.value)}
                    />
                  </div>
                ),
              )}
              {SETTING_SELECTS.filter((f) => basicSelectKeys.has(f.key)).map(renderSelectField)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2">
              {SETTING_BOOLS.filter((f) => basicBoolKeys.has(f.key)).map((f) => (
                <label key={f.key} className="flex items-center gap-2 text-[13px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(fields[f.key])}
                    onChange={(e) => setField(f.key, e.target.checked)}
                    className="rounded text-[#A85000] focus:ring-[#A85000]"
                  />
                  {f.label}
                </label>
              ))}
            </div>
          </BentoCard>

          <BentoCard className="p-5 space-y-2">
            <h2 className="text-[14px] font-semibold">服务商 API Key（providers）</h2>
            <textarea
              className={`${ADMIN_CLS.textarea} font-mono text-[12px]`}
              rows={4}
              value={providersText}
              placeholder={"openweathermap: your-api-key\nweatherapi: your-api-key"}
              onChange={(e) => setProvidersText(e.target.value)}
            />
            <p className={`text-[11px] ${ADMIN_CLS.muted}`}>原始 YAML，仅在服务端使用，不会下发到首页。</p>
          </BentoCard>

          <BentoCard className="p-5">
            <details>
              <summary className="text-[13.5px] font-semibold cursor-pointer">其他高级设置（原始 YAML）</summary>
              <textarea
                className={`${ADMIN_CLS.textarea} font-mono text-[12px] mt-3`}
                rows={7}
                value={advancedText}
                placeholder={"quicklaunch:\n  searchDescriptions: true\n  hideInternetSearch: true"}
                onChange={(e) => setAdvancedText(e.target.value)}
              />
            </details>
          </BentoCard>
        </div>
      )}

      <BentoCard className="px-5 py-3.5 flex items-center justify-between gap-3 flex-wrap">
        <button type="button" onClick={load} className={ADMIN_CLS.btnSecondary}>
          放弃修改并重新加载
        </button>
        <button type="submit" disabled={saving} className={ADMIN_CLS.btnPrimary}>
          {saving ? "保存中…" : "保存全局设置"}
        </button>
      </BentoCard>

      <IconPicker
        isOpen={Boolean(iconPickerTarget)}
        onClose={() => setIconPickerTarget(null)}
        initialQuery={iconPickerTarget?.query || ""}
        onSelect={(val) => {
          if (iconPickerTarget?.type === "favicon") setField("favicon", val);
          else if (iconPickerTarget?.type === "layout") updateRow(iconPickerTarget.idx, { icon: val });
        }}
      />
    </form>
  );
}
