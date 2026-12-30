import { Disclosure, Transition } from "@headlessui/react";
import classNames from "classnames";
import List from "components/bookmarks/list";
import ErrorBoundary from "components/errorboundry";
import ResolvedIcon from "components/resolvedicon";
import { useContext, useEffect, useRef } from "react";
import { MdKeyboardArrowDown } from "react-icons/md";
import { CollapseContext } from "utils/contexts/collapse";

export default function BookmarksGroup({
  bookmarks,
  layout,
  disableCollapse,
  groupsInitiallyCollapsed,
  bookmarksStyle,
  maxGroupColumns,
  groupAnchorId,
}) {
  const panel = useRef();
  const collapse = useContext(CollapseContext);
  const groupKey = `bookmark:${bookmarks.name}`;
  const defaultCollapsed = Boolean(layout?.initiallyCollapsed ?? groupsInitiallyCollapsed);
  const isCollapsed = collapse.isGroupCollapsed(groupKey, defaultCollapsed);

  useEffect(() => {
    if (!panel.current) return;
    if (isCollapsed) {
      panel.current.style.height = `0`;
    } else if (panel.current.style.height === "0px") {
      panel.current.style.height = "auto";
    }
  }, [isCollapsed]);

  return (
    <div
      key={bookmarks.name}
      id={groupAnchorId}
      data-group-anchor={bookmarks.name}
      className={classNames(
        "bookmark-group flex-1 overflow-hidden scroll-mt-6",
        layout?.style === "row" ? "basis-full" : "basis-full md:basis-1/4 lg:basis-1/5 xl:basis-1/6",
        layout?.style !== "row" && maxGroupColumns && parseInt(maxGroupColumns, 10) > 6
          ? `3xl:basis-1/${maxGroupColumns}`
          : "",
        layout?.header === false ? "px-1" : "p-1 pb-0",
      )}
    >
      <Disclosure key={`v-${collapse.version}`} defaultOpen={!isCollapsed}>
        {({ open }) => (
          <>
            {layout?.header !== false && (
              <Disclosure.Button
                disabled={disableCollapse}
                onClick={() => {
                  if (!disableCollapse) {
                    collapse.setGroupCollapsed(groupKey, open);
                  }
                }}
                className="flex w-full select-none items-center group"
              >
                {layout?.icon && (
                  <div className="shrink-0 mr-2.5 w-7 h-7 flex items-center justify-center bookmark-group-icon drop-shadow-[0_2px_6px_rgba(15,23,42,0.16)] dark:drop-shadow-[0_2px_8px_rgba(0,0,0,0.42)] transition-transform duration-200 group-hover:scale-105">
                    <ResolvedIcon icon={layout.icon} width={28} height={28} />
                  </div>
                )}
                <h2 className="text-theme-900 dark:text-theme-300 text-xl font-semibold dark:font-medium drop-shadow-[0_1px_2px_rgba(255,255,255,0.65)] dark:drop-shadow-none bookmark-group-name">
                  {bookmarks.name}
                </h2>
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
              }}
            >
              <Disclosure.Panel className="transition-all overflow-hidden duration-300 ease-out" ref={panel} static>
                <ErrorBoundary>
                  <List
                    groupName={bookmarks.name}
                    bookmarks={bookmarks.bookmarks}
                    layout={layout}
                    bookmarksStyle={bookmarksStyle}
                  />
                </ErrorBoundary>
              </Disclosure.Panel>
            </Transition>
          </>
        )}
      </Disclosure>
    </div>
  );
}
