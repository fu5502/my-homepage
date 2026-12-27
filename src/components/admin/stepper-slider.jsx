import { BiMinus, BiPlus } from "react-icons/bi";

import { ADMIN_CLS } from "./ui";

export default function StepperSlider({
  label,
  hint,
  min = 0,
  max = 100,
  step = 1,
  unit = "",
  value,
  fallback = 0,
  onChange,
  onClear,
}) {
  const numericValue = value === "" || value === undefined || value === null ? fallback : Number(value);
  const clamp = (n) => Math.min(max, Math.max(min, n));

  const stepBy = (delta) => {
    const base = Number.isFinite(numericValue) ? numericValue : fallback;
    onChange(String(clamp(Math.round((base + delta) / step) * step)));
  };

  return (
    <div>
      <label className={ADMIN_CLS.label}>
        {label}
        {hint && <span className={`font-normal text-[11px] ml-1.5 ${ADMIN_CLS.muted}`}>· {hint}</span>}
      </label>
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
        <input
          type="range"
          className="flex-1 min-w-[120px] accent-[#A85000] dark:accent-amber-500"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(numericValue) ? numericValue : fallback}
          onChange={(e) => onChange(e.target.value)}
        />
        <div className="inline-flex items-center rounded-xl border border-[#E4E0D8] dark:border-[#35302A] bg-[#FAF9F6] dark:bg-[#24211D] overflow-hidden shrink-0">
          <button
            type="button"
            aria-label={`减小 ${label}`}
            onClick={() => stepBy(-step)}
            className="px-2.5 py-1.5 text-[#57534E] dark:text-[#D6D3D1] hover:bg-[#F2EFE9] dark:hover:bg-[#2E2A25]"
          >
            <BiMinus className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center px-1 border-x border-[#E4E0D8] dark:border-[#35302A]">
            <input
              type="number"
              className="w-14 border-0 bg-transparent py-1 px-1 text-center font-mono text-[12px] text-[#1C1917] dark:text-[#F5F5F4] focus:ring-0 tabular-nums"
              min={min}
              max={max}
              step={step}
              value={value === undefined || value === null ? "" : value}
              placeholder={String(fallback)}
              onChange={(e) => onChange(e.target.value)}
            />
            {unit && <span className={`pr-1.5 text-[11px] font-mono ${ADMIN_CLS.muted}`}>{unit}</span>}
          </div>
          <button
            type="button"
            aria-label={`增大 ${label}`}
            onClick={() => stepBy(step)}
            className="px-2.5 py-1.5 text-[#57534E] dark:text-[#D6D3D1] hover:bg-[#F2EFE9] dark:hover:bg-[#2E2A25]"
          >
            <BiPlus className="w-3.5 h-3.5" />
          </button>
        </div>
        {onClear && (
          <button
            type="button"
            className={`text-[11.5px] hover:text-[#1C1917] dark:hover:text-[#F5F5F4] shrink-0 ${ADMIN_CLS.muted}`}
            onClick={onClear}
          >
            清除
          </button>
        )}
      </div>
    </div>
  );
}
