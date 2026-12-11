import { useState } from "react";
import { Button, Field, Modal, Tabs } from "../components/ui";
import { useWorkspace } from "../context/Workspace";
import { message, post } from "../services/api";
import { useData } from "../services/hooks";

function localDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

export default function ManualSale({ initialProduct = null, onClose, onSaved }) {
  const { user } = useWorkspace();
  const [mode, setMode] = useState(initialProduct ? "existing" : "new");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(
    initialProduct
      ? {
          id: initialProduct.id,
          product_name: initialProduct.label || initialProduct.product_name,
          sku: initialProduct.sku,
          selling_price: initialProduct.selling_price,
          cost_price: initialProduct.cost_price,
        }
      : null,
  );
  const [price, setPrice] = useState(
    initialProduct?.selling_price != null
      ? String(initialProduct.selling_price)
      : "",
  );
  const [cost, setCost] = useState(
    initialProduct?.cost_price != null ? String(initialProduct.cost_price) : "",
  );
  const [quantity, setQuantity] = useState("1");
  const [discount, setDiscount] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const catalog = useData(
    "/products",
    { q: search, limit: 30 },
    mode === "existing",
  );
  const products = catalog.data?.rows ?? [];
  const amount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: user.currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const revenue =
    Math.round(
      Number(quantity) * Number(price) * (1 - Number(discount) / 100) * 100,
    ) / 100;
  const validPrice = price !== "" && Number(price) >= 0;
  const close = () => {
    if (!busy) onClose();
  };

  function choose(product) {
    setSelected(product ?? null);
    setPrice(product?.selling_price ?? "");
    setCost(product?.cost_price ?? "");
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError("");
    setBusy(true);
    try {
      const sale = await post("/orders/manual", {
        ...fields,
        ...(mode === "existing" ? { product_id: selected.id } : {}),
      });
      onSaved(sale);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Enter a sale manually" onClose={close}>
      <p className="muted small">
        Enter one product and its sale details. A new product is added to your
        catalogue when the sale is saved.
      </p>
      <Tabs
        label="Product source"
        value={mode}
        items={[
          ["new", "New product"],
          ["existing", "Existing product"],
        ]}
        onChange={(next) => {
          if (next !== mode && !busy) {
            choose(null);
            setSearch("");
            setMode(next);
          }
        }}
      />
      <form onSubmit={save}>
        <fieldset disabled={busy} className="form-grid">
          {mode === "new" ? (
            <>
              <Field label="Product name">
                <input
                  name="product_name"
                  maxLength={150}
                  required
                  placeholder="e.g. Cotton T-shirt"
                />
              </Field>
              <Field label="Category (optional)">
                <input
                  name="category"
                  maxLength={100}
                  placeholder="e.g. Clothing"
                />
              </Field>
            </>
          ) : (
            <>
              <Field label="Find a product">
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by name or SKU"
                />
              </Field>
              <Field label="Product">
                <select
                  required
                  value={selected?.id ?? ""}
                  onChange={(event) =>
                    choose(
                      products.find(
                        (row) => String(row.id) === event.target.value,
                      ),
                    )
                  }
                >
                  <option value="">
                    {catalog.loading
                      ? "Searching…"
                      : products.length
                        ? "Select a product"
                        : "No matching products"}
                  </option>
                  {selected &&
                    !products.some((row) => row.id === selected.id) && (
                      <option value={selected.id}>
                        {selected.product_name} · {selected.sku}
                      </option>
                    )}
                  {products.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.product_name} · {row.sku}
                    </option>
                  ))}
                </select>
              </Field>
              {catalog.error && (
                <p className="inline-error" role="alert">
                  {catalog.error}
                </p>
              )}
            </>
          )}
          <Field label="Quantity sold">
            <input
              name="quantity"
              type="number"
              min="1"
              max="10000000"
              step="1"
              required
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </Field>
          <Field label="Selling price per unit">
            <input
              name="unit_selling_price"
              type="number"
              min="0"
              max="10000000000"
              step=".01"
              required
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
          </Field>
          <Field label="Cost per unit">
            <input
              name="unit_cost_price"
              type="number"
              min="0"
              max="10000000000"
              step=".01"
              required
              value={cost}
              onChange={(event) => setCost(event.target.value)}
            />
          </Field>
          <Field label="Discount (%)">
            <input
              name="discount_percentage"
              type="number"
              min="0"
              max="100"
              step=".01"
              required
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
          </Field>
          <Field label="Sale date">
            <input
              name="order_date"
              type="date"
              defaultValue={localDate()}
              required
            />
          </Field>
        </fieldset>
        <details className="manual-sale-details">
          <summary>Optional sale details</summary>
          <fieldset disabled={busy} className="form-grid">
            <Field label="Customer">
              <input name="customer_name" maxLength={140} />
            </Field>
            <Field label="Region">
              <input name="region" maxLength={100} />
            </Field>
            <Field label="Sales channel">
              <input
                name="sales_channel"
                maxLength={100}
                placeholder="e.g. Retail"
              />
            </Field>
          </fieldset>
        </details>
        <div className="manual-sale-totals" aria-live="polite">
          <span>
            Net sales{" "}
            <strong>{validPrice ? amount.format(revenue) : "—"}</strong>
          </span>
          <span>
            Gross profit{" "}
            <strong>
              {validPrice && cost !== ""
                ? amount.format(revenue - Number(cost) * Number(quantity))
                : "—"}
            </strong>
          </span>
        </div>
        {error && (
          <div className="inline-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          <Button type="button" disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            busy={busy}
            disabled={mode === "existing" && !selected}
          >
            Save sale
          </Button>
        </div>
      </form>
    </Modal>
  );
}
