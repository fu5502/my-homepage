import { useTranslation } from "next-i18next/pages";
import useSWR from "swr";

export default function ProxmoxStatus({ service, style }) {
  const { t } = useTranslation();

  const vmType = service.proxmoxType || "qemu";
  const apiUrl = `/api/proxmox/stats/${service.proxmoxNode}/${service.proxmoxVMID}?type=${vmType}`;

  const { data, error } = useSWR(apiUrl);

  let statusLabel = t("docker.unknown");
  let backgroundClass = "px-1.5 py-0.5 bg-slate-900/[0.06] dark:bg-theme-900/50";
  let colorClass = "text-slate-600 dark:text-white/40";
  let dotColorClass = "bg-black/20 dark:bg-white/40";

  if (error) {
    statusLabel = t("docker.error");
    colorClass = "text-rose-800 dark:text-rose-500/80";
    dotColorClass = "bg-rose-500";
    backgroundClass = "px-1.5 py-0.5 bg-rose-500/15 dark:bg-theme-900/50";
  } else if (data) {
    if (data.status === "running") {
      statusLabel = t("docker.running");
      colorClass = "text-emerald-800 dark:text-emerald-500/80";
      dotColorClass = "bg-emerald-500";
      backgroundClass = "px-1.5 py-0.5 bg-emerald-500/15 dark:bg-theme-900/50";
    }

    if (data.status === "stopped") {
      statusLabel = t("docker.exited");
      colorClass = "text-amber-800 dark:text-orange-400/80";
      dotColorClass = "bg-orange-400";
      backgroundClass = "px-1.5 py-0.5 bg-amber-500/15 dark:bg-theme-900/50";
    }

    if (data.status === "paused") {
      statusLabel = "paused";
      colorClass = "text-sky-800 dark:text-blue-500/80";
      dotColorClass = "bg-blue-500";
      backgroundClass = "px-1.5 py-0.5 bg-sky-500/15 dark:bg-theme-900/50";
    }

    if (data.status === "offline") {
      statusLabel = "offline";
      colorClass = "text-amber-800 dark:text-orange-400/80";
      dotColorClass = "bg-orange-400";
      backgroundClass = "px-1.5 py-0.5 bg-amber-500/15 dark:bg-theme-900/50";
    }

    if (data.status === "not found") {
      statusLabel = t("docker.not_found");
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
      className={`w-auto text-center overflow-hidden ${backgroundClass} rounded-b-md dark:rounded-b-[3px] proxmoxstatus proxmoxstatus-${statusLabel
        .toLowerCase()
        .replace(" ", "-")}`}
      title={statusLabel}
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
