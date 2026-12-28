import { useTranslation } from "next-i18next/pages";
import useSWR from "swr";

export default function Status({ service, style }) {
  const { t } = useTranslation();

  const { data, error } = useSWR(`/api/docker/status/${service.container}/${service.server || ""}`);

  let statusLabel = t("docker.unknown");
  let backgroundClass =
    "px-1.5 py-0.5 bg-white/40 border-x border-b border-white/60 dark:border-0 dark:bg-theme-900/50";
  let colorClass = "text-slate-600 dark:text-white/40";
  let dotColorClass = "bg-black/20 dark:bg-white/40";

  if (error) {
    statusLabel = t("docker.error");
    colorClass = "text-rose-900 dark:text-rose-500/80";
    dotColorClass = "bg-rose-500";
    backgroundClass =
      "px-1.5 py-0.5 bg-rose-100/70 border-x border-b border-rose-300/60 dark:border-0 dark:bg-theme-900/50";
  } else if (data) {
    if (data.status?.includes("running")) {
      colorClass = "text-emerald-900 dark:text-emerald-500/80";
      dotColorClass = "bg-emerald-500";
      backgroundClass =
        "px-1.5 py-0.5 bg-emerald-100/65 border-x border-b border-emerald-300/60 dark:border-0 dark:bg-theme-900/50";

      if (!data.health) {
        statusLabel = data.status.replace("running", t("docker.running"));
      } else {
        statusLabel = data.health === "healthy" ? t("docker.healthy") : data.health;

        if (data.health === "starting") {
          statusLabel = t("docker.starting");
          colorClass = "text-sky-900 dark:text-blue-500/80";
          dotColorClass = "bg-blue-500";
          backgroundClass =
            "px-1.5 py-0.5 bg-sky-100/70 border-x border-b border-sky-300/60 dark:border-0 dark:bg-theme-900/50";
        }

        if (data.health === "unhealthy") {
          statusLabel = t("docker.unhealthy");
          colorClass = "text-amber-700 dark:text-orange-400/80";
          dotColorClass = "bg-orange-400";
          backgroundClass = "px-1.5 py-0.5 bg-amber-500/15 dark:bg-theme-900/50";
        }
      }
    }

    if (data.status === "not found" || data.status === "exited" || data.status?.startsWith("partial")) {
      if (data.status === "not found") statusLabel = t("docker.not_found");
      else if (data.status === "exited") statusLabel = t("docker.exited");
      else statusLabel = data.status.replace("partial", t("docker.partial"));
      colorClass = "text-amber-900 dark:text-orange-400/80";
      dotColorClass = "bg-orange-400";
      backgroundClass =
        "px-1.5 py-0.5 bg-amber-100/70 border-x border-b border-amber-300/60 dark:border-0 dark:bg-theme-900/50";
    }
  }

  if (style === "dot") {
    backgroundClass = "p-4 hover:bg-theme-500/10 dark:hover:bg-theme-900/20";
  }

  return (
    <div
      className={`w-auto text-center overflow-hidden ${backgroundClass} rounded-b-md dark:rounded-b-[3px] docker-status docker-status-${statusLabel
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
