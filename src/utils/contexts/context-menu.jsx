import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";

const DEFAULT_CONTEXT = {
  menu: null,
  openMenu: () => {},
  closeMenu: () => {},
  toast: "",
  showToast: () => {},
};

export const ContextMenuContext = createContext(DEFAULT_CONTEXT);

export function ContextMenuProvider({ children }) {
  const [menu, setMenu] = useState(null);
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef(null);

  const openMenu = useCallback((payload) => {
    setMenu(payload);
  }, []);

  const closeMenu = useCallback(() => {
    setMenu(null);
  }, []);

  const showToast = useCallback((message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(String(message || ""));
    toastTimerRef.current = setTimeout(() => {
      setToast("");
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const value = useMemo(
    () => ({
      menu,
      openMenu,
      closeMenu,
      toast,
      showToast,
    }),
    [menu, openMenu, closeMenu, toast, showToast],
  );

  return <ContextMenuContext.Provider value={value}>{children}</ContextMenuContext.Provider>;
}
