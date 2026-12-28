import { t } from "i18next";
import useSWR from "swr";

export default function KubernetesStatus({ service, style }) {
  const podSelectorString = service.podSelector !== undefined ? `podSelector=${service.podSelector}` : "";
  const { data, error } = useSWR(`/api/kubernetes/status/${service.namespace}/${service.app}?${podSelectorString}`);

  let statusLabel = t("docker.unknown");
  let statusTitle = "";
  let backgroundClass = "px-1.5 py-0.5 bg-slate-900/[0.06] dark:bg-theme-900/50";
  let colorClass = "text-slate-600 dark:text-white/40 dark:opacity-20";
  let dotColorClass = "bg-black/20 dark:bg-white/40 opacity-20";

  if (error) {
    statusTitle = t("docker.error");
    statusLabel = statusTitle;
    colorClass = "text-rose-800 dark:text-rose-500/80";
    dotColorClass = "bg-rose-500";
    backgroundClass = "px-1.5 py-0.5 bg-rose-500/15 dark:bg-theme-900/50";
  } else if (data) {
    if (data.status === "running") {
      statusTitle = data.health ?? data.status;
      statusLabel = statusTitle;
      colorClass = "text-emerald-800 dark:text-emerald-500/80";
      dotColorClass = "bg-emerald-500";
      backgroundClass = "px-1.5 py-0.5 bg-emerald-500/15 dark:bg-theme-900/50";
    }

    if (data.status === "not found" || data.status === "down" || data.status === "partial") {
      statusTitle = data.status;
      statusLabel = statusTitle;
      colorClass = "text-amber-800 dark:text-orange-400/80";
      dotColorClass = "bg-orange-400";
      backgroundClass = "px-1.5 py-0.5 bg-amber-500/15 dark:bg-theme-900/50";
    }
  }

  if (style === "dot") {
    backgroundClass = "p-4 hover:bg-theme-500/10 dark:hover:bg-theme-900/20";
  }

  return (
    <div
      className={`w-auto text-center overflow-hidden ${backgroundClass} rounded-b-md dark:rounded-b-[3px] k8s-status`}
      title={statusTitle}
    >
      {style !== "dot" ? (
        <div
          className={`text-[9px] leading-tight font-semibold dark:text-[8px] dark:font-bold ${colorClass} uppercase`}
        >
          {statusLabel}
        </div>
      ) : (
        <div className={`rounded-full h-3 w-3 ${dotColorClass}`} />
      )}
    </div>
  );
}
