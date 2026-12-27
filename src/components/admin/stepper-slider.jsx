import { BiMinus, BiPlus } from "react-icons/bi";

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
      <label className="block text-xs mb-1.5">
        {label}
        {hint && <span className="text-[11px] opacity-50"> -【{hint}】</span>}
      </label>
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
        <input
          type="range"
          className="flex-1 min-w-[120px] accent-theme-500"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(numericValue) ? numericValue : fallback}
          onChange={(e) => onChange(e.target.value)}
        />
        <div className="inline-flex items-center rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 overflow-hidden shrink-0">
          <button
            type="button"
            aria-label={`减小 ${label}`}
            onClick={() => stepBy(-step)}
            className="px-2 py-1.5 text-gray-600 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-600"
          >
            <BiMinus className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center px-1 border-x border-gray-200 dark:border-gray-600">
            <input
              type="number"
              className="w-14 border-0 bg-transparent py-1 px-1 text-center text-xs focus:ring-0"
              min={min}
              max={max}
              step={step}
              value={value === undefined || value === null ? "" : value}
              placeholder={String(fallback)}
              onChange={(e) => onChange(e.target.value)}
            />
            {unit && <span className="pr-1 text-[11px] opacity-60">{unit}</span>}
          </div>
          <button
            type="button"
            aria-label={`增大 ${label}`}
            onClick={() => stepBy(step)}
            className="px-2 py-1.5 text-gray-600 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-600"
          >
            <BiPlus className="w-3.5 h-3.5" />
          </button>
        </div>
        {onClear && (
          <button type="button" className="text-xs opacity-60 hover:opacity-100 shrink-0" onClick={onClear}>
            清除
          </button>
        )}
      </div>
    </div>
  );
}
