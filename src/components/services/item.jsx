import classNames from "classnames";
import ResolvedIcon from "components/resolvedicon";
import { useContext, useState } from "react";
import { ContextMenuContext } from "utils/contexts/context-menu";
import { SettingsContext } from "utils/contexts/settings";
import { hasServiceWidgetContent } from "utils/layout/columns";
import Docker from "widgets/docker/component";
import Kubernetes from "widgets/kubernetes/component";
import ProxmoxVM from "widgets/proxmoxvm/component";

import KubernetesStatus from "./kubernetes-status";
import Ping from "./ping";
import ProxmoxStatus from "./proxmox-status";
import SiteMonitor from "./site-monitor";
import Status from "./status";
import Widget from "./widget";

export default function Item({ service, groupName, useEqualHeights, cardStyle = "default" }) {
  const hasLink = service.href && service.href !== "#";
  const { settings } = useContext(SettingsContext);
  const { openMenu } = useContext(ContextMenuContext);
  const showStats = service.showStats === false ? false : settings.showStats;
  const statusStyle = service.statusStyle !== undefined ? service.statusStyle : settings.statusStyle;
  const [statsOpen, setStatsOpen] = useState(service.showStats);
  const [statsClosing, setStatsClosing] = useState(false);
  const isIconTop = cardStyle === "icon-top" && !hasServiceWidgetContent(service);
  const cardTitle = service.description ? `${service.name} - ${service.description}` : service.name;

  const handleContextMenu = (e) => {
    if (settings.enableContextMenu === false || e.shiftKey || !groupName) return;
    e.preventDefault();
    e.stopPropagation();
    openMenu({
      x: e.clientX,
      y: e.clientY,
      kind: "service",
      groupName,
      item: service,
    });
  };

  // set stats to closed after 300ms
  const closeStats = () => {
    if (statsOpen) {
      setStatsClosing(true);
      setTimeout(() => {
        setStatsOpen(false);
        setStatsClosing(false);
      }, 300);
    }
  };

  if (isIconTop) {
    const tileContent = (
      <>
        <div
          className={classNames(
            settings.cardBlur !== undefined &&
              `backdrop-blur${settings.cardBlur.length ? "-" : ""}${settings.cardBlur}`,
            "relative flex items-center justify-center w-14 h-14 sm:w-[60px] sm:h-[60px] rounded-2xl transition-all duration-150 ease-out group-hover/tile:-translate-y-0.5 group-hover/tile:scale-[1.04] bg-white/55 dark:bg-white/10 border border-white/60 dark:border-white/15 shadow-sm shadow-slate-900/10 dark:shadow-black/25 service-icon-tile",
          )}
        >
          {service.icon ? (
            <ResolvedIcon icon={service.icon} width={34} height={34} alt={service.name} />
          ) : (
            <span className="text-sm font-semibold text-slate-700 dark:text-theme-200">
              {String(service.name || "?")
                .slice(0, 2)
                .toUpperCase()}
            </span>
          )}
          {(service.ping || service.siteMonitor) && (
            <div className="absolute -top-1.5 -right-1.5 flex gap-1 z-10 service-tags">
              {service.ping && (
                <div className="shrink-0 flex items-center justify-center service-tag service-ping">
                  <Ping groupName={groupName} serviceName={service.name} style={statusStyle} />
                  <span className="sr-only">Ping status</span>
                </div>
              )}
              {service.siteMonitor && (
                <div className="shrink-0 flex items-center justify-center service-tag service-site-monitor">
                  <SiteMonitor groupName={groupName} serviceName={service.name} style={statusStyle} />
                  <span className="sr-only">Site monitor status</span>
                </div>
              )}
            </div>
          )}
        </div>
        <span className="w-full max-w-[92px] truncate text-xs font-medium text-slate-900 dark:text-theme-100 leading-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.5)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] service-name">
          {service.name}
        </span>
      </>
    );

    const tileCls =
      "group/tile relative flex flex-col items-center justify-start gap-2 py-1 px-1 text-center select-none cursor-pointer service-card-icon-top";

    return (
      <li
        key={service.name}
        id={service.id}
        className="service service-icon-top"
        data-name={service.name || ""}
        onContextMenu={handleContextMenu}
      >
        {hasLink ? (
          <a
            href={service.href}
            target={service.target ?? settings.target ?? "_blank"}
            rel="noreferrer"
            title={cardTitle}
            className={tileCls}
          >
            {tileContent}
          </a>
        ) : (
          <div title={cardTitle} className={tileCls}>
            {tileContent}
          </div>
        )}
      </li>
    );
  }

  return (
    <li
      key={service.name}
      id={service.id}
      className="service min-w-0"
      data-name={service.name || ""}
      onContextMenu={handleContextMenu}
    >
      <div
        className={classNames(
          settings.cardBlur !== undefined && `backdrop-blur${settings.cardBlur.length ? "-" : ""}${settings.cardBlur}`,
          useEqualHeights && "h-[calc(100%-0.5rem)]",
          "transition-all mb-2 p-1 rounded-xl dark:rounded-md font-medium text-slate-900 dark:text-theme-200 dark:hover:text-theme-300 dark:shadow-md dark:shadow-theme-900/20 dark:bg-white/5 dark:hover:bg-white/10 relative overflow-clip service-card",
        )}
      >
        <div className="flex select-none z-0 service-title">
          {service.icon &&
            (hasLink ? (
              <a
                href={service.href}
                target={service.target ?? settings.target ?? "_blank"}
                rel="noreferrer"
                className="shrink-0 flex items-center justify-center w-12 service-icon z-10"
                aria-label={service.icon}
              >
                <ResolvedIcon icon={service.icon} />
              </a>
            ) : (
              <div className="shrink-0 flex items-center justify-center w-12 service-icon z-10">
                <ResolvedIcon icon={service.icon} />
              </div>
            ))}

          {hasLink ? (
            <a
              href={service.href}
              target={service.target ?? settings.target ?? "_blank"}
              rel="noreferrer"
              title={cardTitle}
              className="flex-1 min-w-0 flex items-center justify-between rounded-r-md service-title-text"
            >
              <div className="flex-1 min-w-0 px-2 py-2 text-sm font-semibold dark:font-medium text-left z-10 service-name">
                <div className="truncate">{service.name}</div>
                <p className="truncate text-slate-700/85 dark:text-theme-300 text-xs font-normal dark:font-light service-description">
                  {service.description}
                </p>
              </div>
            </a>
          ) : (
            <div
              title={cardTitle}
              className="flex-1 min-w-0 flex items-center justify-between rounded-r-md service-title-text"
            >
              <div className="flex-1 min-w-0 px-2 py-2 text-sm font-semibold dark:font-medium text-left z-10 service-name">
                <div className="truncate">{service.name}</div>
                <p className="truncate text-slate-700/85 dark:text-theme-300 text-xs font-normal dark:font-light service-description">
                  {service.description}
                </p>
              </div>
            </div>
          )}

          <div
            className={`absolute top-0 right-0 flex flex-row justify-end ${
              statusStyle === "dot" ? "gap-0" : "gap-2 mr-2"
            } z-10 service-tags`}
          >
            {service.ping && (
              <div className="shrink-0 flex items-center justify-center service-tag service-ping">
                <Ping groupName={groupName} serviceName={service.name} style={statusStyle} />
                <span className="sr-only">Ping status</span>
              </div>
            )}

            {service.siteMonitor && (
              <div className="shrink-0 flex items-center justify-center service-tag service-site-monitor">
                <SiteMonitor groupName={groupName} serviceName={service.name} style={statusStyle} />
                <span className="sr-only">Site monitor status</span>
              </div>
            )}

            {service.container && (
              <button
                type="button"
                onClick={() => (statsOpen ? closeStats() : setStatsOpen(true))}
                className="shrink-0 flex items-center justify-center cursor-pointer service-tag service-container-stats"
              >
                <Status service={service} style={statusStyle} />
                <span className="sr-only">View container stats</span>
              </button>
            )}
            {service.app && !service.external && (
              <button
                type="button"
                onClick={() => (statsOpen ? closeStats() : setStatsOpen(true))}
                className="shrink-0 flex items-center justify-center cursor-pointer service-tag service-app"
              >
                <KubernetesStatus service={service} style={statusStyle} />
                <span className="sr-only">View container stats</span>
              </button>
            )}
            {service.proxmoxNode && service.proxmoxVMID && (
              <button
                type="button"
                onClick={() => (statsOpen ? closeStats() : setStatsOpen(true))}
                className="shrink-0 flex items-center justify-center cursor-pointer service-tag service-proxmoxstatus"
              >
                <ProxmoxStatus service={service} style={statusStyle} />
                <span className="sr-only">View Proxmox stats</span>
              </button>
            )}
          </div>
        </div>

        {service.container && service.server && (
          <div
            className={classNames(
              showStats || (statsOpen && !statsClosing) ? "max-h-[110px] opacity-100" : " max-h-0 opacity-0",
              "w-full overflow-hidden transition-all duration-300 ease-in-out service-stats",
            )}
          >
            {(showStats || statsOpen) && (
              <Docker service={{ widget: { container: service.container, server: service.server } }} />
            )}
          </div>
        )}
        {service.app && (
          <div
            className={classNames(
              showStats || (statsOpen && !statsClosing) ? "max-h-[55px] opacity-100" : " max-h-0 opacity-0",
              "w-full overflow-hidden transition-all duration-300 ease-in-out service-stats",
            )}
          >
            {(showStats || statsOpen) && (
              <Kubernetes
                service={{
                  widget: { namespace: service.namespace, app: service.app, podSelector: service.podSelector },
                }}
              />
            )}
          </div>
        )}
        {service.proxmoxNode && service.proxmoxVMID && (
          <div
            className={classNames(
              showStats || (statsOpen && !statsClosing) ? "max-h-[110px] opacity-100" : " max-h-0 opacity-0",
              "w-full overflow-hidden transition-all duration-300 ease-in-out service-stats",
            )}
          >
            {(showStats || statsOpen) && (
              <ProxmoxVM
                service={{
                  widget: {
                    node: service.proxmoxNode,
                    vmid: service.proxmoxVMID,
                    type: service.proxmoxType,
                  },
                }}
              />
            )}
          </div>
        )}

        {service.widgets.map((widget) => (
          <Widget widget={widget} service={service} key={widget.index} />
        ))}
      </div>
    </li>
  );
}
