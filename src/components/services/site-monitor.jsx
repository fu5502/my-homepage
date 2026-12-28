import { useTranslation } from "next-i18next/pages";
import useSWR from "swr";

export default function SiteMonitor({ groupName, serviceName, style }) {
  const { t } = useTranslation();
  const { data, error } = useSWR(`/api/siteMonitor?${new URLSearchParams({ groupName, serviceName }).toString()}`, {
    refreshInterval: 30000,
  });

  let colorClass = "text-slate-600 dark:text-white/40 dark:opacity-20";
  let dotColorClass = "bg-black/20 dark:bg-white/40 opacity-20";
  let backgroundClass =
    "bg-white/40 border-x border-b border-white/60 dark:border-0 dark:bg-theme-900/50 px-1.5 py-0.5";
  let statusTitle = t("siteMonitor.http_status");
  let statusText = "";

  if (error || (data && data.error)) {
    colorClass = "text-rose-900 dark:text-rose-500";
    dotColorClass = "bg-rose-500";
    backgroundClass =
      "bg-rose-100/70 border-x border-b border-rose-300/60 dark:border-0 dark:bg-theme-900/50 px-1.5 py-0.5";
    statusText = t("siteMonitor.error");
    statusTitle += ` ${t("siteMonitor.error")}`;
  } else if (!data) {
    statusText = t("siteMonitor.response");
    statusTitle += ` ${t("siteMonitor.not_available")}`;
  } else if (data.status > 403) {
    colorClass = "text-rose-900 dark:text-rose-500/80";
    dotColorClass = "bg-rose-500";
    backgroundClass =
      "bg-rose-100/70 border-x border-b border-rose-300/60 dark:border-0 dark:bg-theme-900/50 px-1.5 py-0.5";
    statusTitle += ` ${data.status}`;

    if (style === "basic") {
      statusText = t("siteMonitor.down");
    } else {
      statusText = data.status;
    }
  } else if (data) {
    const responseTime = t("common.ms", {
      value: data.latency,
      style: "unit",
      unit: "millisecond",
      maximumFractionDigits: 0,
    });
    statusTitle += ` ${data.status} (${responseTime})`;
    colorClass = "text-emerald-900 dark:text-emerald-500/80";
    dotColorClass = "bg-emerald-500";
    backgroundClass =
      "bg-emerald-100/65 border-x border-b border-emerald-300/60 dark:border-0 dark:bg-theme-900/50 px-1.5 py-0.5";

    if (style === "basic") {
      statusText = t("siteMonitor.up");
    } else {
      statusText = responseTime;
      colorClass += " lowercase";
    }
  }

  if (style === "dot") {
    backgroundClass = "p-4";
  }

  return (
    <div
      className={`w-auto text-center rounded-b-md dark:rounded-b-[3px] overflow-hidden site-monitor-status ${backgroundClass}`}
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
