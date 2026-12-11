import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { get, post } from "../services/api";

const Workspace = createContext(null);
export function WorkspaceProvider({ children }) {
  const [user, setUser] = useState(undefined);
  const [theme, setTheme] = useState(() =>
    localStorage.getItem("bizlens-theme") === "dark" ? "dark" : "light",
  );
  const [toasts, setToasts] = useState([]);
  const [revision, setRevision] = useState(0);
  const [notices, setNotices] = useState(true);
  const notify = useCallback((text, kind = "success") => {
    const id = crypto.randomUUID();
    setToasts((current) => [...current, { id, text, kind }].slice(-4));
    setTimeout(
      () => setToasts((current) => current.filter((item) => item.id !== id)),
      5200,
    );
  }, []);
  const invalidate = useCallback(() => setRevision((value) => value + 1), []);
  const config = useCallback(async (profile) => {
    if (!profile) return;
    try {
      const saved = await get("/settings");
      if (!profile.is_demo && !localStorage.getItem("bizlens-theme"))
        setTheme(saved.theme);
      setNotices(saved.notifications?.insights !== false);
    } catch {
      /* session can continue with local preferences */
    }
  }, []);
  useEffect(() => {
    let active = true;
    get("/auth/me")
      .then((profile) => {
        if (active) {
          setUser(profile);
          config(profile);
        }
      })
      .catch(() => {
        if (active) setUser(null);
      });
    const expired = () => {
      setUser(null);
      notify("Your session expired. Sign in to continue.", "error");
    };
    window.addEventListener("bizlens:expired", expired);
    return () => {
      active = false;
      window.removeEventListener("bizlens:expired", expired);
    };
  }, [config, notify]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  const changeTheme = useCallback((value) => {
    localStorage.setItem("bizlens-theme", value);
    setTheme(value);
  }, []);
  const enter = useCallback(
    async (kind, payload = {}) => {
      const profile = await post("/auth/" + kind, payload);
      setUser(profile);
      config(profile);
      return profile;
    },
    [config],
  );
  const logout = useCallback(async () => {
    await post("/auth/logout");
    setUser(null);
  }, []);
  const ctx = useMemo(
    () => ({
      user,
      setUser,
      theme,
      changeTheme,
      toasts,
      notify,
      revision,
      invalidate,
      enter,
      logout,
      notices,
      setNotices,
    }),
    [
      user,
      theme,
      changeTheme,
      toasts,
      notify,
      revision,
      invalidate,
      enter,
      logout,
      notices,
    ],
  );
  return <Workspace.Provider value={ctx}>{children}</Workspace.Provider>;
}
export const useWorkspace = () => useContext(Workspace);
