import { useState } from "react";
import { CalendarDays, Filter, X } from "lucide-react";
import { useData } from "../services/hooks";
import { prettyDate } from "../services/format";
import { Button, Field, Modal } from "./ui";

export function Filters({
  value,
  onChange,
  range,
  compare = false,
  sales = true,
}) {
  const [draft, setDraft] = useState(null);
  const options = useData("/analytics/options", {}, Boolean(draft && sales));
  const labels = {
    category: "Category",
    product: "Product",
    channel: "Sales channel",
    region: "Region",
  };
  const selected = Object.entries(value).filter(
    ([key, data]) => labels[key] && data,
  );
  function open() {
    setDraft({ from: range?.from || "", to: range?.to || "", ...value });
  }
  function update(key, next) {
    setDraft((previous) => ({ ...previous, [key]: next }));
  }
  return (
    <div className="filters">
      <Button onClick={open}>
        <CalendarDays size={16} />{" "}
        {range?.from
          ? `${prettyDate(range.from)} – ${prettyDate(range.to)}`
          : "Date range"}
      </Button>
      <Button onClick={open}>
        <Filter size={15} /> Filters{" "}
        {selected.length > 0 && (
          <span className="filter-count">{selected.length}</span>
        )}
      </Button>
      {Object.values(value).some(Boolean) && (
        <button
          className="icon-button"
          aria-label="Clear filters"
          onClick={() => onChange({})}
        >
          <X size={16} />
        </button>
      )}
      {draft && (
        <Modal title="Report filters" onClose={() => setDraft(null)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onChange(
                Object.fromEntries(
                  Object.entries(draft).filter(([, entry]) => entry),
                ),
              );
              setDraft(null);
            }}
          >
            <div className="form-grid">
              <Field label="Start date">
                <input
                  value={draft.from || ""}
                  max={draft.to || undefined}
                  onChange={(event) => update("from", event.target.value)}
                  type="date"
                />
              </Field>
              <Field label="End date">
                <input
                  value={draft.to || ""}
                  min={draft.from || undefined}
                  onChange={(event) => update("to", event.target.value)}
                  type="date"
                />
              </Field>
              {compare && (
                <>
                  <Field label="Comparison start">
                    <input
                      value={draft.compareFrom || ""}
                      max={draft.compareTo || undefined}
                      onChange={(event) =>
                        update("compareFrom", event.target.value)
                      }
                      type="date"
                    />
                  </Field>
                  <Field label="Comparison end">
                    <input
                      value={draft.compareTo || ""}
                      min={draft.compareFrom || undefined}
                      onChange={(event) =>
                        update("compareTo", event.target.value)
                      }
                      type="date"
                    />
                  </Field>
                </>
              )}
              {sales &&
                Object.entries(labels).map(([key, label]) => (
                  <Field key={key} label={label}>
                    <select
                      value={draft[key] || ""}
                      onChange={(event) => update(key, event.target.value)}
                    >
                      <option value="">
                        {options.loading ? "Loading…" : "All"}
                      </option>
                      {options.data?.[key].map((row) => (
                        <option key={row.label}>{row.label}</option>
                      ))}
                    </select>
                  </Field>
                ))}
            </div>
            {options.error && sales && <p className="muted">{options.error}</p>}
            <div className="modal-actions">
              <Button
                type="button"
                onClick={() => {
                  onChange({});
                  setDraft(null);
                }}
              >
                Reset
              </Button>
              <Button variant="primary" type="submit">
                Apply filters
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
