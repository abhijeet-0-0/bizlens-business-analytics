import { cloneElement, useEffect, useId, useLayoutEffect, useRef } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChartNoAxesColumnIncreasing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  LoaderCircle,
  X,
} from "lucide-react";
import { glide, reveal, snap, stagger } from "./motion";
import { useWorkspace } from "../context/Workspace";
import { money, numeric, percent } from "../services/format";

export function Brand({ compact = false }) {
  return (
    <span className="brand">
      <span className="brand-icon">
        <ChartNoAxesColumnIncreasing size={19} strokeWidth={2.5} />
      </span>
      {!compact && (
        <span>
          BizLens<span className="brand-period">.</span>
        </span>
      )}
    </span>
  );
}
export function Button({
  children,
  variant = "secondary",
  className = "",
  busy = false,
  ...props
}) {
  const interactive = !busy && !props.disabled;
  return (
    <motion.button
      whileHover={interactive ? { y: -2 } : undefined}
      whileTap={interactive ? { scale: 0.97, y: 0 } : undefined}
      transition={snap}
      className={`btn ${variant} ${className}`}
      {...props}
      disabled={busy || props.disabled}
    >
      {busy && <LoaderCircle className="animate-spin" size={16} />} {children}
    </motion.button>
  );
}
export function PageHeader({ title, description, aside }) {
  const reduced = useReducedMotion();
  return (
    <motion.header
      className="page-heading"
      variants={stagger}
      initial={reduced ? false : "hidden"}
      animate="visible"
    >
      <div>
        <motion.h1 variants={reduced ? undefined : reveal}>{title}</motion.h1>
        {description && (
          <motion.p variants={reduced ? undefined : reveal}>
            {description}
          </motion.p>
        )}
      </div>
      {aside && (
        <motion.div className="actions" variants={reduced ? undefined : reveal}>
          {aside}
        </motion.div>
      )}
    </motion.header>
  );
}
export function Card({ title, caption, aside, children, className = "" }) {
  const reduced = useReducedMotion();
  return (
    <motion.section
      className={`card ${className}`}
      initial={reduced ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={glide}
    >
      {(title || aside) && (
        <div className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {caption && <p>{caption}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
    </motion.section>
  );
}
export function Empty({ title = "No records for this selection", children }) {
  return (
    <div className="empty">
      <Database size={23} />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}
export function Feedback({ loading, error, reload }) {
  if (error)
    return (
      <div className="inline-error" role="alert">
        <AlertCircle size={17} />
        <span>{error}</span>
        {reload && <button onClick={reload}>Retry</button>}
      </div>
    );
  if (loading)
    return (
      <div className="skeleton-grid" aria-label="Loading" role="status">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="skeleton" />
        ))}
      </div>
    );
  return null;
}
export function Toasts() {
  const { toasts } = useWorkspace();
  return (
    <div className="toasts" aria-live="polite">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            layout
            key={toast.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={"toast " + toast.kind}
          >
            {toast.kind === "error" ? (
              <AlertCircle size={17} />
            ) : (
              <CheckCircle2 size={17} />
            )}{" "}
            {toast.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
export function Field({ label, children, wide = false }) {
  const labelId = useId();
  const nativeControl = ["input", "select", "textarea"].includes(children.type);
  return (
    <label className={"field " + (wide ? "wide" : "")}>
      <span id={labelId}>{label}</span>
      {nativeControl
        ? cloneElement(children, { "aria-labelledby": labelId })
        : children}
    </label>
  );
}
export function Modal({ title, onClose, children }) {
  const titleId = useId();
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useLayoutEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        closeRef.current();
      }}
      onClick={(event) => {
        if (event.target === ref.current) closeRef.current();
      }}
    >
      <div className="modal-inner">
        <div className="card-head">
          <h2 id={titleId}>{title}</h2>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Table({ columns, rows, empty, renderActions }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map(([key, label]) => (
              <th key={key}>{label}</th>
            ))}
            {renderActions && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id ?? row.label ?? index}>
              {columns.map(([key, , format]) => (
                <td key={key}>
                  {format ? format(row[key], row) : (row[key] ?? "—")}
                </td>
              ))}
              {renderActions && (
                <td>
                  <div className="table-actions">{renderActions(row)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({ data, go }) {
  const pages = Math.max(
    1,
    Math.ceil((data?.total || 0) / (data?.limit || 15)),
  );
  const current = data?.page || 1;
  return (
    <div className="pagination">
      <span>{numeric(data?.total || 0)} records</span>
      <div className="actions">
        <button
          className="icon-button"
          aria-label="Previous page"
          disabled={current <= 1}
          onClick={() => go(current - 1)}
        >
          <ChevronLeft size={17} />
        </button>
        <span>
          {current} / {pages}
        </span>
        <button
          className="icon-button"
          aria-label="Next page"
          disabled={current >= pages}
          onClick={() => go(current + 1)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
  );
}
function Count({ value, format }) {
  const reduced = useReducedMotion();
  const spring = useSpring(0, { stiffness: 155, damping: 30, mass: 0.65 });
  const ref = useRef(null);
  useEffect(() => {
    const unsubscribe = spring.on("change", (next) => {
      if (ref.current) ref.current.textContent = format(next);
    });
    if (value != null && !reduced) spring.set(value);
    return unsubscribe;
  }, [value, format, spring, reduced]);
  return <span ref={ref}>{format(value)}</span>;
}
export function Delta({ value }) {
  if (value == null) return <span className="muted">No comparison</span>;
  return (
    <span className={"delta " + (value < 0 ? "negative" : "positive")}>
      {value < 0 ? <ArrowDown size={12} /> : <ArrowUp size={12} />}{" "}
      {percent(Math.abs(value))}
    </span>
  );
}
export function Metric({
  label,
  value,
  icon: Icon,
  kind = "money",
  compact = false,
  currency,
  change,
  sub,
  index = 0,
}) {
  const format =
    kind === "percent"
      ? percent
      : kind === "number"
        ? (value) => (value == null ? "—" : numeric(value))
        : kind === "text"
          ? (value) => value ?? "—"
          : (value) => money(value, currency, compact);
  return (
    <motion.article
      initial={{ opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...glide, delay: Math.min(index, 8) * 0.055 }}
      className="card metric"
    >
      <div className="metric-top">
        <span>{label}</span>
        {Icon && (
          <span className="metric-icon">
            <Icon size={17} />
          </span>
        )}
      </div>
      <strong className={kind === "text" ? "metric-text" : ""}>
        {kind === "text" ? (
          format(value)
        ) : (
          <Count value={value} format={format} />
        )}
      </strong>
      {(change !== undefined || sub) && (
        <div className="metric-foot">
          {change !== undefined && <Delta value={change} />}{" "}
          {sub && <span>{sub}</span>}
        </div>
      )}
    </motion.article>
  );
}
export function Tabs({ items, value, onChange, label = "View" }) {
  const highlight = useId();
  const reduced = useReducedMotion();
  return (
    <div className="tabs" role="group" aria-label={label}>
      {items.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          className={value === key ? "active" : ""}
          onClick={() => onChange(key)}
        >
          {value === key && (
            <motion.span
              aria-hidden="true"
              className="tab-highlight"
              layoutId={reduced ? undefined : highlight}
              initial={false}
              transition={snap}
            />
          )}
          <span className="tab-label">{name}</span>
        </button>
      ))}
    </div>
  );
}
