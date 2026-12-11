import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ChevronDown,
  ChevronsUpDown,
  Command,
  Compass,
  Database,
  FlaskConical,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useWorkspace } from "../context/Workspace";
import { useData } from "../services/hooks";
import { message } from "../services/api";
import { Brand, Modal } from "./ui";
import { glide, snap } from "./motion";

export const pages = [
  ["", "Market Explorer", Compass],
  ["products", "Product Profit", Package],
  ["simulator", "Profit Simulator", FlaskConical],
  ["data", "Manage Data", Database],
  ["settings", "Settings", Settings],
];

export const appPath = (slug) => "/app" + (slug ? "/" + slug : "");

export function Layout() {
  const reduced = useReducedMotion();
  const { user, theme, changeTheme, logout, notify } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [popup, setPopup] = useState("");
  const [term, setTerm] = useState("");

  const selected = pages.find(([slug]) => appPath(slug) === location.pathname);
  const active = selected?.[1] || "Workspace";

  const openSearch = () => {
    setTerm("");
    setPopup("search");
  };

  const lookup = useData(
    "/products",
    { q: term, limit: 5 },
    popup === "search" && term.trim().length >= 2,
  );

  useEffect(() => {
    const shortcut = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setTerm("");
        setPopup("search");
      }
      if (event.key === "Escape") {
        setPopup("");
        setMobile(false);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  function go(path) {
    setPopup("");
    setMobile(false);
    navigate(path);
  }

  async function signOut() {
    try {
      await logout();
      navigate("/");
    } catch (error) {
      notify(message(error), "error");
    }
  }

  return (
    <div
      className={`shell ${collapsed ? "collapsed" : ""} ${mobile ? "mobile-open" : ""}`}
    >
      {mobile && (
        <button
          className="mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Link
            to="/app"
            onClick={() => setMobile(false)}
            aria-label="BizLens overview"
          >
            <Brand compact={collapsed} />
          </Link>
          <button
            onClick={() => setCollapsed((value) => !value)}
            className="icon-button desktop-toggle"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen size={17} />
            ) : (
              <PanelLeftClose size={17} />
            )}
          </button>
          <button
            onClick={() => setMobile(false)}
            className="icon-button mobile-toggle"
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <button
          className="workspace-chip"
          title={user.business_name}
          onClick={() => go("/app/settings")}
        >
          <span className="workspace-letter">
            {user.business_name.slice(0, 1).toUpperCase()}
          </span>
          <span className="collapse-hide">
            <b>{user.business_name}</b>
            <small>
              {user.is_demo ? "Demo workspace" : "Business workspace"}
            </small>
          </span>
          <ChevronsUpDown className="collapse-hide" size={14} />
        </button>

        <nav aria-label="Workspace navigation">
          <div className="nav-group">
            <div className="nav-label">Menu</div>
            {pages.map(([slug, label, Icon]) => (
              <NavLink
                key={label}
                end={!slug}
                to={appPath(slug)}
                title={label}
                onClick={() => {
                  setMobile(false);
                  setPopup("");
                }}
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        aria-hidden="true"
                        className="nav-highlight"
                        layoutId={reduced ? undefined : "workspace-nav"}
                        initial={false}
                        transition={snap}
                      />
                    )}
                    <Icon size={18} strokeWidth={1.85} />
                    <span className="collapse-hide">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="sidebar-bottom">
          {user.is_demo ? (
            <Link className="workspace-foot" to="/register">
              <span className="demo-dot" />
              <span className="collapse-hide">Editable demo</span>
            </Link>
          ) : (
            <div className="workspace-foot">
              <span className="demo-dot" />
              <span className="collapse-hide">MongoDB workspace</span>
            </div>
          )}
        </div>
      </aside>

      <div className="workspace-main">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-toggle"
              aria-label="Open sidebar"
              onClick={() => setMobile(true)}
            >
              <Menu size={19} />
            </button>
            <span className="bread-root">BizLens</span>
            <span className="bread-slash">/</span>
            <b>{active}</b>
          </div>

          <div className="header-actions">
            <button className="header-search" onClick={openSearch}>
              <Search size={16} />
              <span>Quick find</span>
              <kbd>
                <Command size={11} /> K
              </kbd>
            </button>
            <button
              className="icon-button"
              aria-label={theme === "dark" ? "Light theme" : "Dark theme"}
              onClick={() => changeTheme(theme === "dark" ? "light" : "dark")}
            >
              <span className="theme-icon" aria-hidden="true">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.span
                    key={theme}
                    initial={
                      reduced ? false : { opacity: 0, rotate: -30, scale: 0.75 }
                    }
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={
                      reduced
                        ? undefined
                        : { opacity: 0, rotate: 30, scale: 0.75 }
                    }
                    transition={snap}
                  >
                    {theme === "dark" ? <Sun size={18} /> : <Moon size={17} />}
                  </motion.span>
                </AnimatePresence>
              </span>
            </button>
            <button
              className="profile-trigger"
              aria-label="Account menu"
              aria-expanded={popup === "profile"}
              onClick={() => setPopup(popup === "profile" ? "" : "profile")}
            >
              <span className="avatar">
                {user.full_name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <ChevronDown size={13} />
            </button>
          </div>

          <AnimatePresence>
            {popup === "profile" && (
              <motion.div
                className="popover"
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
              >
                <b>{user.full_name}</b>
                <small>
                  {user.is_demo ? "Editable demo session" : user.email}
                </small>
                <button onClick={() => go("/app/settings")}>
                  <Settings size={16} /> Account settings
                </button>
                <button onClick={signOut}>
                  <LogOut size={16} /> Sign out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <main id="content" className="workspace-content">
          <motion.div
            key={location.pathname}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={glide}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      {popup === "search" && (
        <Modal title="Quick find" onClose={() => setPopup("")}>
          <input
            className="search-input"
            type="search"
            autoFocus
            placeholder="Find a page or product"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
          />
          <div className="search-result">
            {pages
              .filter(([, name]) =>
                name.toLowerCase().includes(term.toLowerCase()),
              )
              .map(([slug, name, Icon]) => (
                <button key={name} onClick={() => go(appPath(slug))}>
                  <Icon size={17} /> {name}
                </button>
              ))}
            {term.length >= 2 &&
              lookup.data?.rows.map((row) => (
                <button
                  key={row.id}
                  onClick={() =>
                    go(
                      "/app/products?product=" +
                        encodeURIComponent(row.product_name),
                    )
                  }
                >
                  <Package size={17} /> {row.product_name}
                  <small>{row.sku}</small>
                </button>
              ))}
            {lookup.error && term.length >= 2 && (
              <p className="muted">{lookup.error}</p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
