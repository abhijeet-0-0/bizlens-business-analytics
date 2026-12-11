import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  Button,
  Card,
  Empty,
  Feedback,
  Field,
  Metric,
  Modal,
  PageHeader,
  Table,
} from "../components/ui";
import { Trend } from "../components/Charts";
import { Filters } from "../components/Filters";
import { MarketResearch } from "../components/MarketResearch";
import { useWorkspace } from "../context/Workspace";
import { useData } from "../services/hooks";
import { message, post, remove } from "../services/api";
import { money, numeric, percent, prettyDate } from "../services/format";
import ManualSale from "./ManualSale";

const cash = (currency) => (value) => money(value, currency);

export function Overview() {
  const { user } = useWorkspace();
  const source = useData("/analytics/overview", {});
  const data = source.data;
  const recorded = Boolean(data?.current?.orders || data?.current?.operating);

  return (
    <>
      <MarketResearch />
      <Card
        title="Your workspace summary"
        caption={
          recorded
            ? `Workspace records · ${prettyDate(data.range.from)} – ${prettyDate(data.range.to)}`
            : "Add your own products and sales in the editable demo or your workspace."
        }
        aside={
          <div className="actions">
            <Link className="btn secondary" to="/app/products">
              Product Profit <ArrowRight size={15} />
            </Link>
            <Link className="btn quiet" to="/app/data">
              Manage Data
            </Link>
          </div>
        }
      >
        <Feedback {...source} />
        {data &&
          (recorded ? (
            <div className="summary-strip">
              <div>
                <small>Sale value (revenue)</small>
                <strong>{money(data.current.revenue, user.currency, true)}</strong>
              </div>
              <div>
                <small>
                  {data.current.profit >= 0 ? "Net profit" : "Net loss"}
                </small>
                <strong
                  className={
                    data.current.profit >= 0 ? "text-profit" : "text-loss"
                  }
                >
                  {money(data.current.profit, user.currency, true)}
                </strong>
              </div>
              <div>
                <small>Profit margin</small>
                <strong>{percent(data.current.margin)}</strong>
              </div>
              <div>
                <small>Orders logged</small>
                <strong>{numeric(data.current.orders)}</strong>
              </div>
            </div>
          ) : (
            <Empty title="No workspace sales yet">
              {user.is_demo
                ? "You are in an editable demo workspace. Add a product or sale in Product Profit to track profit and loss."
                : "Add a product or record a sale to see your business snapshot here."}
            </Empty>
          ))}
      </Card>
    </>
  );
}

function QuickAddProductModal({ initialName = "", onClose, onSaved }) {
  const { notify, invalidate } = useWorkspace();
  const [form, setForm] = useState({
    product_name: initialName,
    category: "General",
    sku:
      "SKU-" +
      Math.random().toString(36).slice(2, 7).toUpperCase(),
    selling_price: "",
    cost_price: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await post("/products", form);
      invalidate();
      notify("Product added to catalogue.");
      onSaved(created);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Add product" onClose={() => !busy && onClose()}>
      <form onSubmit={submit}>
        <div className="form-grid">
          <Field label="Product name">
            <input
              required
              maxLength={150}
              value={form.product_name}
              placeholder="e.g. Cordless drill"
              onChange={(e) =>
                setForm({ ...form, product_name: e.target.value })
              }
            />
          </Field>
          <Field label="Category">
            <input
              required
              maxLength={100}
              value={form.category}
              placeholder="e.g. Power Tools"
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            />
          </Field>
          <Field label="SKU">
            <input
              required
              maxLength={70}
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
            />
          </Field>
          <Field label="Selling price">
            <input
              type="number"
              required
              min={0}
              step={0.01}
              value={form.selling_price}
              onChange={(e) =>
                setForm({ ...form, selling_price: e.target.value })
              }
            />
          </Field>
          <Field label="Unit cost">
            <input
              type="number"
              required
              min={0}
              step={0.01}
              value={form.cost_price}
              onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
            />
          </Field>
        </div>
        {error && (
          <div className="inline-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          <Button type="button" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" busy={busy}>
            Save product
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const compareColumns = (currency) => [
  ["label", "Product", (value) => <b>{value}</b>],
  ["category", "Category"],
  ["selling_price", "Unit price", cash(currency)],
  [
    "unit_profit",
    "Unit profit / loss",
    (value) => (
      <span className={value >= 0 ? "text-profit" : "text-loss"}>
        {money(value, currency)}
      </span>
    ),
  ],
  ["units", "Units sold", (value) => (value ? numeric(value) : "0")],
  ["revenue", "Sale value", (value) => (value ? money(value, currency) : "—")],
  [
    "gross",
    "Total profit / loss",
    (value, row) =>
      row.orders ? (
        <span className={value >= 0 ? "text-profit" : "text-loss"}>
          {money(value, currency)}
        </span>
      ) : (
        "—"
      ),
  ],
  ["margin", "Margin", (value, row) => (row.orders ? percent(value) : percent(row.unit_margin))],
];

export function Products() {
  const [query, setQuery] = useSearchParams();
  const [filters, setFilters] = useState({});
  const [openGroups, setOpenGroups] = useState({});
  const [picked, setPicked] = useState(null);
  const [search, setSearch] = useState("");
  const [comparison, setComparison] = useState("");
  const [addModal, setAddModal] = useState(() => Boolean(query.get("add")));
  const [saleModal, setSaleModal] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const { user, notify, invalidate } = useWorkspace();
  const { currency } = user;
  const productName = query.get("product");

  const source = useData("/analytics/product-catalog", {
    ...filters,
    product: productName ?? filters.product,
  });
  const data = source.data;
  const products = data?.products || [];

  const selected = products.find((row) =>
    picked ? row.id === picked : productName && row.label === productName,
  );

  const detail = useData(
    "/analytics/product-detail",
    { ...filters, productId: selected?.id },
    Boolean(selected),
  );

  const loadingDetail =
    detail.loading ||
    (!detail.error && detail.data?.productId !== selected?.id);
  const totals = !loadingDetail && !detail.error && detail.data?.totals;

  const grouped = Object.groupBy(
    products.filter((row) =>
      `${row.label} ${row.category} ${row.sku}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    ),
    (row) => row.category,
  );

  const enrichedProducts = products.map((row) => {
    const unitProfit = (row.selling_price || 0) - (row.cost_price || 0);
    const unitMargin =
      row.selling_price > 0 ? (unitProfit / row.selling_price) * 100 : null;
    return {
      ...row,
      unit_profit: unitProfit,
      unit_margin: unitMargin,
    };
  });

  const selectedEnriched = enrichedProducts.find((r) => r.id === selected?.id);
  const betterProducts = selectedEnriched
    ? enrichedProducts
        .filter(
          (row) =>
            row.id !== selectedEnriched.id &&
            (selectedEnriched.orders && row.orders
              ? row.gross > selectedEnriched.gross
              : row.unit_profit > selectedEnriched.unit_profit),
        )
        .sort((a, b) =>
          selectedEnriched.orders && b.orders && a.orders
            ? b.gross - a.gross
            : b.unit_profit - a.unit_profit,
        )
        .slice(0, 3)
    : [];

  const compareRows = selectedEnriched
    ? enrichedProducts.filter(
        (row) =>
          row.id === selectedEnriched.id ||
          String(row.id) === comparison ||
          (!comparison && betterProducts.some((b) => b.id === row.id)),
      )
    : [];

  const activeTrend = (detail.data?.trend || []).filter(
    (point) => point.revenue !== 0 || point.gross !== 0,
  );
  const salesChartData =
    activeTrend.length > 0 ? activeTrend : detail.data?.trend || [];

  const projectionChartData = selected
    ? [1, 10, 25, 50, 100].map((units) => {
        const rev = Math.round(units * (selected.selling_price || 0) * 100) / 100;
        const cost = Math.round(units * (selected.cost_price || 0) * 100) / 100;
        return {
          label: `${units} u`,
          revenue: rev,
          cost,
          gross: Math.round((rev - cost) * 100) / 100,
        };
      })
    : [];

  function selectProduct(row) {
    setPicked(row ? row.id : null);
    setComparison("");
    if (row) {
      setOpenGroups((prev) => ({ ...prev, [row.category]: true }));
    }
  }

  async function removeProduct(row) {
    setDeleting(row.id);
    try {
      await remove("/products/" + row.id);
      if (picked === row.id) setPicked(null);
      if (productName === row.label) setQuery({}, { replace: true });
      invalidate();
      source.reload();
      notify("Product removed.");
    } catch (err) {
      notify(message(err), "error");
    } finally {
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Product profit & comparison"
        description="Expand a category or use the product selector to activate its sale value, profit or loss chart, and comparison."
        aside={
          <div className="actions">
            <Button onClick={() => setAddModal(true)}>
              <Plus size={15} /> Add product
            </Button>
            <Button variant="primary" onClick={() => setSaleModal(true)}>
              <Plus size={15} /> Enter sale
            </Button>
            <Filters
              value={filters}
              range={data?.range}
              onChange={(next) => {
                setFilters(next);
                setPicked(null);
                setQuery({}, { replace: true });
              }}
            />
          </div>
        }
      />
      <Feedback {...source} />

      {data && (
        <div className="product-workspace">
          <Card
            title="Product categories"
            caption={`${Object.keys(grouped).length} ${Object.keys(grouped).length === 1 ? "category" : "categories"} · ${products.length} ${products.length === 1 ? "product" : "products"}`}
          >
            {products.length ? (
              <>
                <input
                  className="catalog-search"
                  type="search"
                  aria-label="Find product or category"
                  placeholder="Find product or category"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <div className="catalog-groups">
                  {Object.entries(grouped).map(([name, rows]) => {
                    const expanded =
                      openGroups[name] ??
                      (Boolean(search.trim()) || selected?.category === name);
                    return (
                      <section key={name}>
                        <button
                          type="button"
                          className="catalog-group"
                          aria-expanded={expanded}
                          onClick={() =>
                            setOpenGroups({ ...openGroups, [name]: !expanded })
                          }
                        >
                          <strong>{name}</strong>
                          <span>
                            {rows.length}{" "}
                            <span aria-hidden="true">
                              {expanded ? "−" : "+"}
                            </span>
                          </span>
                        </button>
                        {expanded && (
                          <ul>
                            {rows.map((row) => (
                              <li key={row.id} className="catalog-item-row">
                                <button
                                  type="button"
                                  className="catalog-product"
                                  aria-pressed={selected?.id === row.id}
                                  onClick={() => selectProduct(row)}
                                >
                                  <strong>{row.label}</strong>
                                  <small>
                                    {row.sku} ·{" "}
                                    {money(row.selling_price, currency)}
                                  </small>
                                </button>
                                <button
                                  type="button"
                                  className="icon-button danger-text"
                                  aria-label={`Remove ${row.label}`}
                                  disabled={deleting === row.id}
                                  onClick={() => removeProduct(row)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    );
                  })}
                  {!Object.keys(grouped).length && (
                    <p className="muted small">
                      No products match that search.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <Empty title="Your product catalogue is empty">
                Click <b>Add product</b> or <b>Enter sale</b> above to add your
                first product.
              </Empty>
            )}
          </Card>

          <Card
            title={selected ? selected.label : "Select a product"}
            caption={
              selected
                ? `${selected.category}${data.range ? ` · ${prettyDate(data.range.from)} – ${prettyDate(data.range.to)}` : ""}`
                : "Choose a product from the categories or from the dropdown to activate its chart."
            }
            aside={
              products.length > 0 && (
                <select
                  aria-label="Select product"
                  value={selected?.id || ""}
                  onChange={(event) => {
                    const found = products.find(
                      (p) => String(p.id) === event.target.value,
                    );
                    selectProduct(found || null);
                  }}
                >
                  <option value="">Choose a product…</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.category} · {p.label}
                    </option>
                  ))}
                </select>
              )
            }
          >
            {selected ? (
              <>
                <Feedback {...detail} loading={loadingDetail} />
                {!loadingDetail &&
                  !detail.error &&
                  (totals ? (
                    <>
                      <div className="product-metrics">
                        <Metric
                          label="Sale value"
                          value={totals.revenue}
                          currency={currency}
                          compact
                        />
                        <Metric
                          label={totals.gross >= 0 ? "Gross profit" : "Gross loss"}
                          value={totals.gross}
                          currency={currency}
                          compact
                        />
                        <Metric
                          label="Gross margin"
                          value={totals.margin}
                          kind="percent"
                        />
                      </div>
                      <div
                        className={`profit-banner ${totals.gross >= 0 ? "is-profit" : "is-loss"}`}
                      >
                        <strong>
                          {totals.gross >= 0
                            ? `Net gain: ${money(totals.gross, currency)} profit across ${numeric(totals.units)} units`
                            : `Net loss: ${money(Math.abs(totals.gross), currency)} loss across ${numeric(totals.units)} units`}
                        </strong>
                        <small>
                          Direct cost: {money(totals.cogs, currency)} · Unit
                          price {money(selected.selling_price, currency)} vs.
                          cost {money(selected.cost_price, currency)}
                        </small>
                      </div>
                      <Trend
                        data={salesChartData}
                        type="bar"
                        currency={currency}
                        height={250}
                        series={[
                          ["revenue", "Sale value"],
                          ["gross", "Gross profit / loss", "#557ed0"],
                        ]}
                      />
                    </>
                  ) : (
                    <>
                      <div className="product-metrics">
                        <Metric
                          label="List price"
                          value={selected.selling_price}
                          currency={currency}
                          compact
                        />
                        <Metric
                          label="Unit cost"
                          value={selected.cost_price}
                          currency={currency}
                          compact
                        />
                        <Metric
                          label={
                            (selected.selling_price || 0) -
                              (selected.cost_price || 0) >=
                            0
                              ? "Unit profit"
                              : "Unit loss"
                          }
                          value={
                            (selected.selling_price || 0) -
                            (selected.cost_price || 0)
                          }
                          currency={currency}
                          compact
                        />
                      </div>
                      <div
                        className={`profit-banner ${(selected.selling_price || 0) - (selected.cost_price || 0) >= 0 ? "is-profit" : "is-loss"}`}
                      >
                        <strong>
                          No recorded sales yet — showing projected sale value &
                          profit by volume
                        </strong>
                        <Button
                          variant="primary"
                          onClick={() => setSaleModal(true)}
                        >
                          <Plus size={15} /> Record a sale
                        </Button>
                      </div>
                      <Trend
                        data={projectionChartData}
                        type="bar"
                        currency={currency}
                        height={240}
                        series={[
                          ["revenue", "Projected sale value"],
                          ["cost", "Direct cost", "#d8a54e"],
                          ["gross", "Projected profit / loss", "#557ed0"],
                        ]}
                      />
                    </>
                  ))}
              </>
            ) : (
              <Empty title="No product selected">
                Expand a category on the left or pick a product from the
                dropdown above to activate its profit & loss chart.
              </Empty>
            )}
          </Card>
        </div>
      )}

      {selectedEnriched && enrichedProducts.length > 1 && (
        <Card
          title="Compare with better-performing products"
          caption="See whether another product in your store earns stronger profit or margin."
          aside={
            <select
              aria-label="Compare with product"
              value={comparison}
              onChange={(event) => setComparison(event.target.value)}
            >
              <option value="">Auto: top alternatives</option>
              {enrichedProducts
                .filter((row) => row.id !== selectedEnriched.id)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label} (
                    {row.orders
                      ? money(row.gross, currency)
                      : `${money(row.unit_profit, currency)}/unit`}
                    )
                  </option>
                ))}
            </select>
          }
        >
          {betterProducts.length > 0 && !comparison && (
            <p className="muted small">
              <Sparkles size={14} /> Showing {selectedEnriched.label} alongside{" "}
              {betterProducts.length} higher-profit{" "}
              {betterProducts.length === 1 ? "product" : "products"} in your
              catalogue.
            </p>
          )}
          <Table rows={compareRows} columns={compareColumns(currency)} />
        </Card>
      )}

      {addModal && (
        <QuickAddProductModal
          initialName={query.get("add") || ""}
          onClose={() => {
            setAddModal(false);
            if (query.get("add")) setQuery({}, { replace: true });
          }}
          onSaved={(created) => {
            setAddModal(false);
            if (query.get("add")) setQuery({}, { replace: true });
            setOpenGroups((prev) => ({ ...prev, [created.category]: true }));
            setPicked(created.id);
          }}
        />
      )}

      {saleModal && (
        <ManualSale
          initialProduct={selected}
          onClose={() => setSaleModal(false)}
          onSaved={(sale) => {
            setSaleModal(false);
            invalidate();
            notify("Sale recorded · " + sale.order_ref, "success");
          }}
        />
      )}
    </>
  );
}
