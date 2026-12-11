import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowDownToLine,
  CloudUpload,
  FileSpreadsheet,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import {
  Button,
  Card,
  Feedback,
  Field,
  Modal,
  PageHeader,
  Pagination,
  Table,
  Tabs,
} from "../components/ui";
import { useWorkspace } from "../context/Workspace";
import { download, get, message, post, put, remove } from "../services/api";
import { money, numeric, prettyDate } from "../services/format";
import { useData } from "../services/hooks";

import ManualSale from "./ManualSale";

const columns = {
  sales: [
    ["order_ref", "Order reference"],
    ["customer_name", "Customer"],
    ["order_date", "Order date", "date"],
    ["sales_channel", "Sales channel"],
    ["region", "Region"],
  ],
  expenses: [
    ["expense_date", "Date", "date"],
    ["expense_category", "Expense category"],
    ["expense_type", "Cost type", "type"],
    ["amount", "Amount", "money"],
    ["description", "Description", "optional"],
  ],
  products: [
    ["sku", "SKU"],
    ["product_name", "Product name"],
    ["category", "Category"],
    ["selling_price", "Selling price", "money"],
    ["cost_price", "Unit cost", "money"],
  ],
};

const types = [
  ["products", "Products"],
  ["orders", "Sales orders"],
  ["expenses", "Expenses"],
  ["history", "Import history"],
];

const today = () => new Date().toISOString().slice(0, 10);
const blankItem = () => ({
  product_id: "",
  quantity: 1,
  unit_selling_price: "",
  unit_cost_price: "",
  discount_percentage: 0,
});
const capitalize = (key) =>
  key.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());

function downloadTemplate(kind) {
  const headers =
    kind === "sales"
      ? "order_ref,order_date,customer_name,region,sales_channel,sku,product_name,category,quantity,unit_selling_price,unit_cost_price,discount_percentage\n"
      : "expense_date,expense_category,expense_type,amount,description\n";
  const blob = new Blob([headers], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `bizlens-${kind}-template.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function exportButtons(run) {
  return (
    <>
      <Button onClick={() => run("csv")}>
        <ArrowDownToLine size={15} /> CSV
      </Button>
      <Button onClick={() => run("xlsx")}>
        <ArrowDownToLine size={15} /> Excel
      </Button>
    </>
  );
}

function RecordForm({ type, row, onClose }) {
  const { invalidate, notify } = useWorkspace();
  const [model, setModel] = useState(
    row || {
      order_date: today(),
      expense_date: today(),
      expense_type: "fixed",
    },
  );
  const [items, setItems] = useState(row?.items || [blankItem()]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const catalog = useData(
    "/products",
    { q: search, limit: 100 },
    type === "orders",
  );
  const fields = columns[type === "orders" ? "sales" : type];

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = type === "orders" ? { ...model, items } : model;
      if (row?.id) await put("/" + type + "/" + row.id, data);
      else await post("/" + type, data);
      invalidate();
      notify("Record saved.");
      onClose();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  function update(index, change) {
    setItems((current) =>
      current.map((item, i) => (i === index ? { ...item, ...change } : item)),
    );
  }

  return (
    <Modal
      title={
        (row ? "Edit " : "New ") +
        { orders: "sales order", products: "product", expenses: "expense" }[
          type
        ]
      }
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          {fields.map(([key, label, kind]) => (
            <Field label={label} wide={kind === "optional"} key={key}>
              {kind === "type" ? (
                <select
                  value={model[key]}
                  onChange={(event) =>
                    setModel({ ...model, [key]: event.target.value })
                  }
                >
                  <option value="fixed">Fixed</option>
                  <option value="variable">Variable</option>
                </select>
              ) : (
                <input
                  type={
                    kind === "money"
                      ? "number"
                      : kind === "date"
                        ? "date"
                        : "text"
                  }
                  step={kind === "money" ? 0.01 : undefined}
                  min={kind === "money" ? 0 : undefined}
                  required={kind !== "optional"}
                  value={model[key] ?? ""}
                  onChange={(event) =>
                    setModel({ ...model, [key]: event.target.value })
                  }
                />
              )}
            </Field>
          ))}
        </div>
        {type === "orders" && (
          <div className="order-editor">
            <h3>Line items</h3>
            <Field label="Find a product by name or SKU">
              <input
                value={search}
                type="search"
                onChange={(event) => setSearch(event.target.value)}
              />
            </Field>
            {catalog.error && <p className="muted">{catalog.error}</p>}
            {catalog.data?.total === 0 && !row && (
              <p className="muted">
                Create a product in the Products tab first.
              </p>
            )}
            {items.map((item, index) => {
              const available = catalog.data?.rows || [];
              return (
                <div className="order-item form-grid" key={index}>
                  <Field label={"Product · line " + (index + 1)}>
                    <select
                      required
                      value={item.product_id}
                      onChange={(event) => {
                        const product = available.find(
                          (option) => String(option.id) === event.target.value,
                        );
                        if (product)
                          update(index, {
                            product_id: product.id,
                            product_name: product.product_name,
                            unit_selling_price: product.selling_price,
                            unit_cost_price: product.cost_price,
                          });
                        else update(index, { product_id: event.target.value });
                      }}
                    >
                      <option value="">Choose a product</option>
                      {item.product_id &&
                        !available.some(
                          (option) => option.id === item.product_id,
                        ) && (
                          <option value={item.product_id}>
                            {item.product_name || "Selected product"}
                          </option>
                        )}
                      {available.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.product_name} · {option.sku}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {[
                    ["quantity", "Quantity", 1, 1],
                    ["unit_selling_price", "Unit sale price", 0, 0.01],
                    ["unit_cost_price", "Unit cost", 0, 0.01],
                    ["discount_percentage", "Discount %", 0, 0.01, 100],
                  ].map(([key, label, min, step, max]) => (
                    <Field key={key} label={label}>
                      <input
                        type="number"
                        min={min}
                        max={max}
                        step={step}
                        value={item[key]}
                        required
                        onChange={(event) =>
                          update(index, { [key]: event.target.value })
                        }
                      />
                    </Field>
                  ))}
                  {items.length > 1 && (
                    <Button
                      type="button"
                      variant="quiet"
                      onClick={() =>
                        setItems(
                          items.filter((_, position) => position !== index),
                        )
                      }
                    >
                      <X size={15} /> Remove item
                    </Button>
                  )}
                </div>
              );
            })}
            <Button
              type="button"
              disabled={items.length >= 100}
              onClick={() => setItems([...items, blankItem()])}
            >
              <Plus size={15} /> Add item
            </Button>
          </div>
        )}
        {error && (
          <div className="inline-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          <Button type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" busy={busy}>
            Save record
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Importer() {
  const { notify, invalidate } = useWorkspace();
  const [file, setFile] = useState(null);
  const [kind, setKind] = useState("sales");
  const [result, setResult] = useState(null);
  const [mapping, setMapping] = useState({});
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const ref = useRef(null);

  async function run(nextFile, nextKind, sheet = "", mapped, commit = false) {
    if (!nextFile) return;
    setBusy(true);
    setError("");
    setProgress(0);
    const body = new FormData();
    body.append("file", nextFile);
    body.append("kind", nextKind);
    if (sheet) body.append("sheet", sheet);
    if (mapped) body.append("mapping", JSON.stringify(mapped));
    try {
      const data = await post(
        "/upload/" + (commit ? "import" : "preview"),
        body,
        {
          onUploadProgress: (event) =>
            setProgress(
              event.total
                ? Math.round((event.loaded / event.total) * 100)
                : null,
            ),
        },
      );
      setResult(data);
      setMapping(data.mapping);
      if (commit) {
        invalidate();
        notify(
          `Import complete. ${data.accepted} accepted, ${data.rejected.length} rejected.`,
        );
      }
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  function select(next) {
    if (!next || busy) return;
    setFile(next);
    setResult(null);
    setMapping({});
    run(next, kind);
  }

  return (
    <Card
      title="Import CSV or Excel"
      caption="Upload your own sales or expense spreadsheets."
      aside={
        <div className="actions">
          <Button variant="quiet" onClick={() => downloadTemplate("sales")}>
            <ArrowDownToLine size={14} /> Sales CSV headers
          </Button>
          <Button variant="quiet" onClick={() => downloadTemplate("expenses")}>
            <ArrowDownToLine size={14} /> Expenses CSV headers
          </Button>
        </div>
      }
    >
      <Tabs
        items={[
          ["sales", "Sales file"],
          ["expenses", "Expense file"],
        ]}
        value={kind}
        onChange={(next) => {
          if (!busy) {
            setKind(next);
            setResult(null);
            setError("");
            if (file) run(file, next);
          }
        }}
        label="Import type"
      />
      <input
        type="file"
        ref={ref}
        accept=".csv,.xlsx"
        hidden
        onChange={(event) => {
          select(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <button
        className={"dropzone " + (drag ? "drag" : "")}
        type="button"
        disabled={busy}
        onClick={() => ref.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDrag(false);
          select(event.dataTransfer.files?.[0]);
        }}
      >
        {file ? <FileSpreadsheet size={27} /> : <CloudUpload size={29} />}
        <b>{file?.name || "Drop a CSV or Excel file here"}</b>
        <small>
          {file
            ? "Click to choose a different file"
            : "or browse your files · up to 5 MB"}
        </small>
      </button>
      {busy && (
        <div className="import-progress" aria-live="polite">
          <div
            role="progressbar"
            aria-label="Upload progress"
            aria-valuenow={progress ?? undefined}
          >
            <motion.span animate={{ width: (progress ?? 35) + "%" }} />
          </div>
          <small>
            {progress === 100
              ? "Validating rows and database records…"
              : "Uploading file…"}
          </small>
        </div>
      )}
      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}
      {result && (
        <div className="upload-result">
          {result.sheets.length > 1 && (
            <Field label="Worksheet">
              <select
                value={result.selectedSheet}
                disabled={busy}
                onChange={(event) => run(file, kind, event.target.value)}
              >
                {result.sheets.map((sheet) => (
                  <option key={sheet}>{sheet}</option>
                ))}
              </select>
            </Field>
          )}
          <h3>File preview</h3>
          <Table
            columns={result.headers.map((key, index) => [String(index), key])}
            rows={result.preview}
          />
          <h3>Column mapping</h3>
          <div className="form-grid mapping">
            {result.columns.map((key) => (
              <Field
                key={key}
                label={
                  capitalize(key) + (result.required.includes(key) ? " *" : "")
                }
              >
                <select
                  value={mapping[key] || ""}
                  disabled={busy}
                  onChange={(event) =>
                    setMapping({ ...mapping, [key]: event.target.value })
                  }
                >
                  <option value="">Choose source column</option>
                  {result.headers.map((header) => (
                    <option key={header}>{header}</option>
                  ))}
                </select>
              </Field>
            ))}
          </div>
          {!!result.missing.length && (
            <p className="inline-error">
              Resolve mapping fields ·{" "}
              {result.missing.map(capitalize).join(", ")}
            </p>
          )}
          <div className="quality">
            <span>
              <b>{numeric(result.total)}</b> rows
            </span>
            <span>
              <b>{numeric(result.accepted)}</b> accepted
            </span>
            <span>
              <b>{numeric(result.rejected.length)}</b> rejected
            </span>
            {result.status && (
              <span className="chart-pill">{result.status}</span>
            )}
          </div>
          {!!result.rejected.length && (
            <details>
              <summary>
                Invalid and duplicate rows ({result.rejected.length})
              </summary>
              <Table
                columns={[
                  ["row", "Row"],
                  ["message", "Reason"],
                ]}
                rows={result.rejected}
              />
            </details>
          )}
          <div className="actions">
            <Button
              busy={busy}
              onClick={() => run(file, kind, result.selectedSheet, mapping)}
            >
              Validate mapping
            </Button>
            <Button
              variant="primary"
              busy={busy}
              disabled={
                Boolean(result.status) ||
                result.missing.length > 0 ||
                JSON.stringify(mapping) !== JSON.stringify(result.mapping)
              }
              onClick={() =>
                run(file, kind, result.selectedSheet, mapping, true)
              }
            >
              <CloudUpload size={16} /> Import valid rows
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

export function DataPage() {
  const { user, notify, invalidate } = useWorkspace();
  const currency = user.currency;
  const [params, setParams] = useSearchParams();
  const type = types.some(([key]) => key === params.get("type"))
    ? params.get("type")
    : "products";
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [entry, setEntry] = useState(null);
  const [manual, setManual] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);

  const listing = useData(
    "/" + (type === "history" ? "upload/history" : type),
    type === "history" ? { page: historyPage, limit: 15 } : { q, page },
    true,
  );

  const display = {
    orders: [
      ["order_ref", "Order"],
      ["order_date", "Date", prettyDate],
      ["customer_name", "Customer"],
      ["region", "Region"],
      ["sales_channel", "Channel"],
      ["line_count", "Items", numeric],
      ["revenue", "Sale value", (value) => money(value, currency)],
    ],
    products: [
      ["sku", "SKU"],
      ["product_name", "Product"],
      ["category", "Category"],
      ["selling_price", "Price", (value) => money(value, currency)],
      ["cost_price", "Unit cost", (value) => money(value, currency)],
    ],
    expenses: [
      ["expense_date", "Date", prettyDate],
      ["expense_category", "Category"],
      ["expense_type", "Type", capitalize],
      ["amount", "Amount", (value) => money(value, currency)],
      ["description", "Description"],
    ],
    history: [
      ["file_name", "File"],
      ["uploaded_at", "Imported", prettyDate],
      ["total_records", "Rows"],
      ["successful_records", "Accepted"],
      ["rejected_records", "Rejected"],
      ["upload_status", "Status", capitalize],
    ],
  };

  const fileType = type === "orders" ? "sales" : type;
  const exports = (format) =>
    download("/export", format, { type: fileType }).catch((error) =>
      notify(message(error), "error"),
    );

  return (
    <>
      <PageHeader
        title="Manage data"
        description="Full evaluator access to add, edit, import, and remove products, sales, and expenses."
        aside={
          <div className="actions">
            <Button variant="primary" onClick={() => setManual(true)}>
              <Plus size={16} /> Enter a sale
            </Button>
            {user.is_demo && (
              <Button variant="danger" onClick={() => setResetOpen(true)}>
                <RotateCcw size={15} /> Reset demo
              </Button>
            )}
          </div>
        }
      />

      {manual && (
        <ManualSale
          onClose={() => setManual(false)}
          onSaved={(sale) => {
            setManual(false);
            setParams({ type: "orders" });
            setPage(1);
            setQ("");
            invalidate();
            notify("Sale saved · " + sale.order_ref, "success");
          }}
        />
      )}

      <Card
        title="Workspace records"
        aside={
          type !== "history" && (
            <div className="actions">
              {exportButtons(exports)}
              <Button variant="primary" onClick={() => setEntry({ new: true })}>
                <Plus size={16} /> Add{" "}
                {type === "orders"
                  ? "order"
                  : type === "expenses"
                    ? "expense"
                    : "product"}
              </Button>
            </div>
          )
        }
      >
        <div className="record-tools">
          <Tabs
            items={types}
            value={type}
            onChange={(next) => {
              setParams({ type: next });
              setPage(1);
              setQ("");
            }}
            label="Record type"
          />
          {type !== "history" && (
            <div className="input-icon">
              <Search size={16} />
              <input
                type="search"
                aria-label="Search records"
                placeholder="Search records"
                value={q}
                onChange={(event) => {
                  setQ(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          )}
        </div>
        <Feedback {...listing} />
        {!listing.loading &&
          listing.data &&
          (type === "history" ? (
            <>
              <Table columns={display.history} rows={listing.data} />
              <div className="pagination">
                <Button
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((value) => value - 1)}
                >
                  Previous
                </Button>
                <Button
                  disabled={listing.data.length < 15}
                  onClick={() => setHistoryPage((value) => value + 1)}
                >
                  Next
                </Button>
              </div>
            </>
          ) : (
            <>
              <Table
                columns={display[type]}
                rows={listing.data.rows}
                renderActions={(row) => (
                  <>
                    <button
                      className="icon-button"
                      aria-label="Edit record"
                      onClick={async () => {
                        try {
                          setEntry({
                            row: await get("/" + type + "/" + row.id),
                          });
                        } catch (error) {
                          notify(message(error), "error");
                        }
                      }}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className="icon-button danger-text"
                      aria-label="Delete record"
                      onClick={() => setConfirm(row)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              />
              <Pagination data={listing.data} go={setPage} />
            </>
          ))}
      </Card>

      <details className="card workspace-disclosure">
        <summary>Import sales or expenses from CSV / Excel</summary>
        <div className="workspace-disclosure-content">
          <Importer />
        </div>
      </details>

      {entry && (
        <RecordForm
          type={type}
          row={entry.row}
          onClose={() => setEntry(null)}
        />
      )}

      {confirm && (
        <Modal
          title={
            type === "products"
              ? "Remove this product?"
              : "Delete this record?"
          }
          onClose={() => !busy && setConfirm(null)}
        >
          <p>
            {type === "products"
              ? "Unused products are deleted permanently; products with existing sales are archived so historical profit records stay accurate."
              : "Deleting this record updates your profit and loss analytics immediately."}
          </p>
          <div className="modal-actions">
            <Button onClick={() => setConfirm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              busy={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await remove("/" + type + "/" + confirm.id);
                  setConfirm(null);
                  setPage(1);
                  invalidate();
                  notify("Record removed.");
                } catch (error) {
                  notify(message(error), "error");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Remove
            </Button>
          </div>
        </Modal>
      )}

      {resetOpen && (
        <Modal
          title="Reset demo workspace?"
          onClose={() => !busy && setResetOpen(false)}
        >
          <p>
            This clears all products, sales, expenses, and saved scenarios in
            your current demo session so you can start fresh.
          </p>
          <div className="modal-actions">
            <Button onClick={() => setResetOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              busy={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await post("/auth/demo/reset", {});
                  setResetOpen(false);
                  setPage(1);
                  invalidate();
                  notify("Demo workspace cleared.");
                } catch (error) {
                  notify(message(error), "error");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Clear demo data
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
