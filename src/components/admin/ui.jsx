import { useEffect, useState } from "react";
import { BiCheckCircle, BiErrorCircle } from "react-icons/bi";

export const ADMIN_CLS = {
  canvas: "min-h-screen bg-[#F7F5F0] dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F5F4]",
  card: "rounded-2xl bg-white dark:bg-[#1C1A17] border border-[#E7E4DC] dark:border-[#2E2A25] text-[#1C1917] dark:text-[#F5F5F4]",
  subSurface: "bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E4E0D8] dark:border-[#35302A]",
  divider: "border-[#ECE9E1] dark:border-[#2A2622]",
  divideList: "divide-y divide-[#EFECE6] dark:divide-[#2A2622]",
  input:
    "w-full h-9 px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E4E0D8] dark:border-[#35302A] text-[13px] text-[#1C1917] dark:text-[#F5F5F4] placeholder-[#A8A29E] dark:placeholder-[#78716C] focus:bg-white dark:focus:bg-[#1C1A17] focus:border-[#A85000] dark:focus:border-amber-500 focus:ring-0 focus:outline-none",
  textarea:
    "w-full p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E4E0D8] dark:border-[#35302A] text-[12.5px] text-[#1C1917] dark:text-[#F5F5F4] placeholder-[#A8A29E] dark:placeholder-[#78716C] focus:bg-white dark:focus:bg-[#1C1A17] focus:border-[#A85000] dark:focus:border-amber-500 focus:ring-0 focus:outline-none",
  btnPrimary:
    "h-9 px-4 rounded-xl bg-[#292524] hover:bg-[#1C1917] text-[#FAF9F6] dark:bg-[#F5F5F4] dark:hover:bg-white dark:text-[#1C1917] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50",
  btnAccent:
    "h-9 px-3.5 rounded-xl bg-[#A85000] hover:bg-[#92400E] text-white dark:bg-amber-600 dark:hover:bg-amber-500 text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50",
  btnSecondary:
    "h-9 px-3 rounded-xl border border-[#E4E0D8] dark:border-[#35302A] bg-[#FAF9F6] dark:bg-[#24211D] hover:bg-[#F2EFE9] dark:hover:bg-[#2E2A25] text-[#44403C] dark:text-[#D6D3D1] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50",
  btnIcon:
    "h-8 w-8 rounded-xl border border-[#E4E0D8] dark:border-[#35302A] bg-[#FAF9F6] dark:bg-[#24211D] hover:bg-[#F2EFE9] dark:hover:bg-[#2E2A25] text-[#44403C] dark:text-[#D6D3D1] inline-flex items-center justify-center shrink-0",
  btnRowEdit:
    "px-2.5 py-1 rounded-lg border border-[#E7E4DC] dark:border-[#35302A] bg-white dark:bg-[#24211D] hover:bg-[#F2EFE9] dark:hover:bg-[#2E2A25] text-[11.5px] font-medium text-[#44403C] dark:text-[#D6D3D1] inline-flex items-center gap-1",
  btnRowDanger:
    "px-2.5 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11.5px] font-medium text-[#78716C] dark:text-[#A8A29E] hover:text-rose-700 dark:hover:text-rose-300 inline-flex items-center gap-1",
  label: "block text-[12px] font-medium text-[#57534E] dark:text-[#A8A29E] mb-1",
  muted: "text-[#78716C] dark:text-[#A8A29E]",
  pillCount:
    "font-mono text-[11px] px-2 py-0.5 rounded-full bg-[#EFECE6] dark:bg-[#2E2A25] text-[#57534E] dark:text-[#D6D3D1] tabular-nums",
};

export function resolveIconPreviewSrc(icon) {
  const val = String(icon || "").trim();
  if (!val) return "";
  if (val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/")) return val;
  if (val.startsWith("sh-")) {
    const clean = val.replace(/^sh-/, "").replace(/\.(svg|png|webp)$/i, "");
    const ext = val.endsWith(".svg") ? "svg" : val.endsWith(".webp") ? "webp" : "png";
    return `https://cdn.jsdelivr.net/gh/selfhst/icons@main/${ext}/${clean}.${ext}`;
  }
  if (val.startsWith("mdi-")) {
    const clean = val
      .replace(/^mdi-/, "")
      .replace(/\.svg$/i, "")
      .replace(/-[a-f0-9]{6}$/i, "");
    return `https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/${clean}.svg`;
  }
  if (val.startsWith("si-")) {
    const clean = val
      .replace(/^si-/, "")
      .replace(/\.svg$/i, "")
      .replace(/-[a-f0-9]{6}$/i, "");
    return `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${clean}.svg`;
  }
  if (val.endsWith(".svg")) {
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/${val.replace(/\.svg$/i, "")}.svg`;
  }
  if (val.endsWith(".webp")) {
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/webp/${val.replace(/\.webp$/i, "")}.webp`;
  }
  if (val.endsWith(".png")) {
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${val.replace(/\.png$/i, "")}.png`;
  }
  return "";
}

export function BentoCard({ children, className = "" }) {
  return <div className={`${ADMIN_CLS.card} ${className}`}>{children}</div>;
}

export function NoticeBanner({ error, notice, warning }) {
  if (!error && !notice && !warning) return null;
  return (
    <div className="space-y-2">
      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 text-[12.5px]">
          <BiErrorCircle className="shrink-0 w-4 h-4" />
          <span>{error}</span>
        </div>
      )}
      {warning && (
        <div className="flex items-center gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 px-3.5 py-2.5 text-[12.5px]">
          <BiErrorCircle className="shrink-0 w-4 h-4" />
          <span>{warning}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 px-3.5 py-2.5 text-[12.5px]">
          <BiCheckCircle className="shrink-0 w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
}

export function ConfirmButton({ label, hint = "确定删除？", confirmText = "确认", onConfirm, className = "" }) {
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
    <span className="inline-flex items-center gap-1.5 text-[11.5px] shrink-0">
      <span className={ADMIN_CLS.muted}>{hint}</span>
      <button
        type="button"
        className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium"
        onClick={() => {
          setArmed(false);
          onConfirm();
        }}
      >
        {confirmText}
      </button>
      <button
        type="button"
        className="text-[#78716C] hover:text-[#1C1917] dark:hover:text-[#F5F5F4]"
        onClick={() => setArmed(false)}
      >
        取消
      </button>
    </span>
  );
}

export function GroupInput({ listId, value, groups, onChange, placeholder }) {
  return (
    <>
      <input
        list={listId}
        className={ADMIN_CLS.input}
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

export function IconPreviewBox({ icon, fallbackText = "", size = "md" }) {
  const src = resolveIconPreviewSrc(icon);
  const sizeCls = size === "lg" ? "w-10 h-10 rounded-xl" : "w-8 h-8 rounded-lg";
  const imgCls = size === "lg" ? "w-6 h-6" : "w-5 h-5";
  const label = String(fallbackText || "?")
    .trim()
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className={`${sizeCls} bg-[#FAF9F6] dark:bg-slate-200/90 border border-[#E7E4DC] dark:border-[#35302A] flex items-center justify-center shrink-0 overflow-hidden`}
    >
      {src ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={src} alt={fallbackText || "icon"} className={`${imgCls} object-contain`} loading="lazy" />
      ) : (
        <span className="text-[11px] font-semibold text-[#57534E] dark:text-[#292524]">{label}</span>
      )}
    </div>
  );
}
