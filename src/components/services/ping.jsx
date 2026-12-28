import { useTranslation } from "next-i18next/pages";
import useSWR from "swr";

export default function Ping({ groupName, serviceName, style }) {
  const { t } = useTranslation();
  const { data, error } = useSWR(`/api/ping?${new URLSearchParams({ groupName, serviceName }).toString()}`, {
    refreshInterval: 30000,
  });

  let colorClass = "text-slate-600 dark:text-white/40 dark:opacity-20";
  let dotColorClass = "bg-black/20 dark:bg-white/40 opacity-20";
  let backgroundClass =
    "bg-white/40 border-x border-b border-white/60 dark:border-0 dark:bg-theme-900/50 px-1.5 py-0.5";
  let statusTitle = t("ping.ping");
  let statusText = "";

  if (error) {
    colorClass = "text-rose-900 dark:text-rose-500";
    dotColorClass = "bg-rose-500";
    backgroundClass =
      "bg-rose-100/70 border-x border-b border-rose-300/60 dark:border-0 dark:bg-theme-900/50 px-1.5 py-0.5";
    statusText = t("ping.error");
    statusTitle += ` ${t("ping.error")}`;
  } else if (!data) {
    statusText = t("ping.ping");
    statusTitle += ` ${t("ping.not_available")}`;
  } else if (!data.alive) {
    colorClass = "text-rose-900 dark:text-rose-500/80";
    dotColorClass = "bg-rose-500";
    backgroundClass =
      "bg-rose-100/70 border-x border-b border-rose-300/60 dark:border-0 dark:bg-theme-900/50 px-1.5 py-0.5";
    statusTitle += ` ${t("ping.down")}`;
    statusText = t("ping.down");
  } else if (data.alive) {
    const ping = t("common.ms", { value: data.time, style: "unit", unit: "millisecond", maximumFractionDigits: 0 });
    statusTitle += ` ${t("ping.up")} (${ping})`;
    colorClass = "text-emerald-900 dark:text-emerald-500/80";
    dotColorClass = "bg-emerald-500";
    backgroundClass =
      "bg-emerald-100/65 border-x border-b border-emerald-300/60 dark:border-0 dark:bg-theme-900/50 px-1.5 py-0.5";

    if (style === "basic") {
      statusText = t("ping.up");
    } else {
      statusText = ping;
      colorClass += " lowercase";
    }
  }

  if (style === "dot") {
    backgroundClass = "p-4";
  }

  return (
    <div
      className={`w-auto text-center rounded-b-md dark:rounded-b-[3px] overflow-hidden ping-status ${backgroundClass}`}
      title={statusTitle}
    >
      {style !== "dot" && (
        <div
          className={`text-[9px] leading-tight font-semibold dark:text-[8px] dark:font-bold uppercase ${colorClass}`}
        >
          {statusText}
        </div>
      )}
      {style === "dot" && <div className={`rounded-full h-3 w-3 ${dotColorClass}`} />}
    </div>
  );
}
