import { Disclosure, Transition } from "@headlessui/react";
import classNames from "classnames";
import ResolvedIcon from "components/resolvedicon";
import List from "components/services/list";
import { useContext, useEffect, useRef } from "react";
import { MdKeyboardArrowDown } from "react-icons/md";
import { CollapseContext } from "utils/contexts/collapse";
import { SettingsContext } from "utils/contexts/settings";

import { columnMap, hasServiceWidgetContent } from "../../utils/layout/columns";

export default function ServicesGroup({
  group,
  layout,
  maxGroupColumns,
  disableCollapse,
  useEqualHeights,
  groupsInitiallyCollapsed,
  isSubgroup,
  groupAnchorId,
}) {
  const panel = useRef();
  const collapse = useContext(CollapseContext);
  const settingsCtx = useContext(SettingsContext);
  const settings = settingsCtx?.settings || {};
  const effectiveCardStyle = layout?.cardStyle || settings.serviceCardStyle || "default";
  const isIconTopGroup =
    effectiveCardStyle === "icon-top" &&
    Array.isArray(group.services) &&
    group.services.length > 0 &&
    group.services.every((s) => !hasServiceWidgetContent(s));
  const groupKey = `service:${group.name}`;
  const defaultCollapsed = Boolean(layout?.initiallyCollapsed ?? groupsInitiallyCollapsed);
  const isCollapsed = isSubgroup ? defaultCollapsed : collapse.isGroupCollapsed(groupKey, defaultCollapsed);
  const disclosureKey = isSubgroup ? "subgroup" : `v-${collapse.version}`;

  useEffect(() => {
    if (!panel.current) return;
    if (isCollapsed) {
      panel.current.style.height = `0`;
    } else if (panel.current.style.height === "0px") {
      panel.current.style.height = "auto";
    }
  }, [isCollapsed]);

  let groupPadding = layout?.header === false ? "px-1" : "p-1 pb-0";
  if (isSubgroup) groupPadding = "";

  return (
    <div
      key={group.name}
      id={!isSubgroup ? groupAnchorId : undefined}
      data-group-anchor={!isSubgroup ? group.name : undefined}
      className={classNames(
        "services-group flex-1 scroll-mt-6",
        layout?.style === "row" ? "basis-full" : "basis-full md:basis-1/2 lg:basis-1/3 xl:basis-1/4",
        layout?.style !== "row" && maxGroupColumns ? `3xl:basis-1/${maxGroupColumns}` : "",
        groupPadding,
        !isSubgroup && (isIconTopGroup ? "mb-7" : "mb-4"),
        isSubgroup ? "subgroup" : "",
      )}
    >
      <Disclosure key={disclosureKey} defaultOpen={!isCollapsed}>
        {({ open }) => (
          <>
            {layout?.header !== false && (
              <Disclosure.Button
                disabled={disableCollapse}
                onClick={() => {
                  if (!isSubgroup && !disableCollapse) {
                    collapse.setGroupCollapsed(groupKey, open);
                  }
                }}
                className="flex w-full select-none items-center group"
              >
                {layout?.icon && (
                  <div className="shrink-0 mr-2.5 w-7 h-7 flex items-center justify-center service-group-icon drop-shadow-[0_2px_6px_rgba(15,23,42,0.16)] dark:drop-shadow-[0_2px_8px_rgba(0,0,0,0.42)] transition-transform duration-200 group-hover:scale-105">
                    <ResolvedIcon icon={layout.icon} width={28} height={28} />
                  </div>
                )}
                <h2 className="flex text-theme-900 dark:text-theme-300 text-xl font-semibold dark:font-medium drop-shadow-[0_1px_2px_rgba(255,255,255,0.65)] dark:drop-shadow-none service-group-name">
                  {group.name}
                </h2>
                {isIconTopGroup && (
                  <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-white/55 text-slate-700 border border-white/60 dark:bg-white/10 dark:text-theme-200 dark:border-white/15 backdrop-blur-sm tabular-nums">
                    {group.services.length}
                  </span>
                )}
                <MdKeyboardArrowDown
                  className={classNames(
                    disableCollapse ? "hidden" : "",
                    "transition-all opacity-0 group-hover:opacity-100 ml-auto text-theme-800 dark:text-theme-300 text-xl",
                    open ? "" : "rotate-180",
                  )}
                />
              </Disclosure.Button>
            )}
            <Transition
              // Otherwise the transition group does display: none and cancels animation
              className="block!"
              unmount={false}
              beforeLeave={() => {
                panel.current.style.height = `${panel.current.scrollHeight}px`;
                setTimeout(() => {
                  panel.current.style.height = `0`;
                }, 1);
              }}
              beforeEnter={() => {
                panel.current.style.height = `0px`;
                setTimeout(() => {
                  panel.current.style.height = `${panel.current.scrollHeight}px`;
                }, 1);
                setTimeout(() => {
                  panel.current.style.height = "auto";
                }, 150); // animation is 150ms
              }}
            >
              <Disclosure.Panel className="transition-all overflow-hidden duration-300 ease-out" ref={panel} static>
                <List
                  groupName={group.name}
                  services={group.services}
                  layout={layout}
                  useEqualHeights={useEqualHeights}
                  header={layout?.header !== false}
                  cardStyle={effectiveCardStyle}
                />
                {group.groups?.length > 0 && (
                  <div
                    className={`grid ${
                      layout?.style === "row" ? `grid ${columnMap[layout?.columns]} gap-x-2` : "flex flex-col"
                    } gap-2`}
                  >
                    {group.groups.map((subgroup) => (
                      <ServicesGroup
                        key={subgroup.name}
                        group={subgroup}
                        layout={layout?.[subgroup.name]}
                        maxGroupColumns={maxGroupColumns}
                        disableCollapse={disableCollapse}
                        useEqualHeights={useEqualHeights}
                        groupsInitiallyCollapsed={groupsInitiallyCollapsed}
                        isSubgroup
                      />
                    ))}
                  </div>
                )}
              </Disclosure.Panel>
            </Transition>
          </>
        )}
      </Disclosure>
    </div>
  );
}
