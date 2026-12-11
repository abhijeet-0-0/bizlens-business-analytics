export const numeric = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
export const money = (value, currency = "INR", compact = false) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency,
        notation: compact ? "compact" : "standard",
        maximumFractionDigits: compact ? 1 : 0,
      }).format(value);
export const percent = (value) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: 1,
        minimumFractionDigits: 1,
      }).format(value) + "%";
export const prettyDate = (value) =>
  value
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(String(value).replace(" ", "T")))
    : "—";
export const axisLabel = (value) =>
  /^\d{4}-\d{2}$/.test(value)
    ? new Intl.DateTimeFormat("en-GB", {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }).format(new Date(value + "-01"))
    : value;
