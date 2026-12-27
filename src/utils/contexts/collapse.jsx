import { createContext, useCallback, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "homepage-group-collapsed-v1";

const DEFAULT_CONTEXT = {
  collapsedMap: {},
  version: 0,
  isGroupCollapsed: (_key, fallbackCollapsed) => Boolean(fallbackCollapsed),
  setGroupCollapsed: () => {},
  collapseAll: () => {},
  expandAll: () => {},
  areAllCollapsed: (groups) => (groups?.length ? groups.every((g) => Boolean(g.defaultCollapsed)) : false),
};

export const CollapseContext = createContext(DEFAULT_CONTEXT);

export function CollapseProvider({ children }) {
  const [collapsedMap, setCollapsedMap] = useState({});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        setCollapsedMap(parsed);
        setVersion((v) => v + 1);
      }
    } catch (e) {
      // ignore corrupted storage
    }
  }, []);

  const persist = useCallback((next) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      // ignore storage quota errors
    }
  }, []);

  const isGroupCollapsed = useCallback(
    (key, fallbackCollapsed = false) => {
      if (key && Object.prototype.hasOwnProperty.call(collapsedMap, key)) {
        return Boolean(collapsedMap[key]);
      }
      return Boolean(fallbackCollapsed);
    },
    [collapsedMap],
  );

  const setGroupCollapsed = useCallback(
    (key, collapsed) => {
      if (!key) return;
      setCollapsedMap((prev) => {
        const next = { ...prev, [key]: Boolean(collapsed) };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const collapseAll = useCallback(
    (keys) => {
      if (!Array.isArray(keys) || keys.length === 0) return;
      setCollapsedMap((prev) => {
        const next = { ...prev };
        keys.forEach((key) => {
          next[key] = true;
        });
        persist(next);
        return next;
      });
      setVersion((v) => v + 1);
    },
    [persist],
  );

  const expandAll = useCallback(
    (keys) => {
      if (!Array.isArray(keys) || keys.length === 0) return;
      setCollapsedMap((prev) => {
        const next = { ...prev };
        keys.forEach((key) => {
          next[key] = false;
        });
        persist(next);
        return next;
      });
      setVersion((v) => v + 1);
    },
    [persist],
  );

  const areAllCollapsed = useCallback(
    (groups) => {
      if (!Array.isArray(groups) || groups.length === 0) return false;
      return groups.every((g) => isGroupCollapsed(g.key, g.defaultCollapsed));
    },
    [isGroupCollapsed],
  );

  const value = useMemo(
    () => ({
      collapsedMap,
      version,
      isGroupCollapsed,
      setGroupCollapsed,
      collapseAll,
      expandAll,
      areAllCollapsed,
    }),
    [collapsedMap, version, isGroupCollapsed, setGroupCollapsed, collapseAll, expandAll, areAllCollapsed],
  );

  return <CollapseContext.Provider value={value}>{children}</CollapseContext.Provider>;
}
