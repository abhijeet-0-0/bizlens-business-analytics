import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowDownToLine,
  FlaskConical,
  Info,
  RefreshCw,
  Save,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Button,
  Card,
  Feedback,
  Field,
  Metric,
  PageHeader,
  Table,
} from "../components/ui";
import { Filters } from "../components/Filters";
import { Trend } from "../components/Charts";
import { MarketResearch } from "../components/MarketResearch";
import { reveal, stagger } from "../components/motion";
import { useWorkspace } from "../context/Workspace";
import { download, message, post } from "../services/api";
import { money, numeric, percent } from "../services/format";
import { useData } from "../services/hooks";

const fields = [
  ["price", "Selling price", 0, 1e8, 0.01],
  ["discount", "Discount %", 0, 100, 0.1],
  ["volume", "Expected sales volume", 0, 1e8, 1],
  ["cost", "Product unit cost", 0, 1e8, 0.01],
  ["fixed", "Fixed expenses", 0, 1e12, 0.01],
  ["variable", "Variable expenses per unit", 0, 1e8, 0.01],
  ["marketing", "Marketing expenses", 0, 1e12, 0.01],
  ["demand", "Expected demand growth %", -100, 1000, 0.1],
];

function normalize(defaults) {
  const isEmpty = Object.values(defaults).every((v) => Number(v) === 0);
  const starter = isEmpty
    ? {
        price: 100,
        discount: 0,
        volume: 50,
        cost: 60,
        fixed: 500,
        variable: 0,
        marketing: 0,
        demand: 0,
      }
    : defaults;
  return Object.fromEntries(
    fields.map(([key]) => [key, Number(Number(starter[key]).toFixed(6))]),
  );
}

const metricLabels = {
  revenue: "Sale value",
  expenses: "Total cost",
  gross: "Gross profit / loss",
  profit: "Net profit / loss",
  margin: "Profit margin",
  breakEven: "Break-even units",
};

export function Simulator() {
  const [searchParams] = useSearchParams();
  const productHint = searchParams.get("product") || "";
  const { user, notify, invalidate } = useWorkspace();
  const currency = user.currency;
  const reduced = useReducedMotion();

  const [filters, setFilters] = useState({});
  const [edited, setEdited] = useState(null);
  const [name, setName] = useState(productHint);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const baseline = useData("/simulations/baseline", filters);
  const defaults = baseline.data?.defaults;
  const baseKey = JSON.stringify(defaults || null);
  const params =
    edited?.key === baseKey
      ? edited.values
      : defaults
        ? normalize(defaults)
        : null;
  const scopeKey = JSON.stringify([filters, defaults, baseline.data?.current]);
  const payload = JSON.stringify({ filters, parameters: params });
  const ready = Boolean(
    params &&
    fields.every(
      ([key, , min, max]) =>
        params[key] !== "" &&
        Number(params[key]) >= min &&
        Number(params[key]) <= max,
    ),
  );

  useEffect(() => {
    if (!ready || baseline.loading) return;
    const controller = new AbortController();
    setError("");
    const timeout = setTimeout(async () => {
      try {
        const data = await post("/simulations/calculate", JSON.parse(payload), {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setResult({ payload, scopeKey, data });
      } catch (err) {
        if (!controller.signal.aborted) setError(message(err));
      }
    }, 265);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [payload, scopeKey, ready, baseline.loading]);

  const run =
    ready && !baseline.loading && result?.scopeKey === scopeKey
      ? result.data
      : null;
  const current = run && result.payload === payload && !error;
  const calculating = ready && !baseline.loading && !current && !error;

  const currencyFormat = (key, value) =>
    key === "margin"
      ? percent(value)
      : key === "breakEven"
        ? value == null
          ? "—"
          : numeric(value)
        : money(value, currency);

  const rows = run
    ? Object.entries(metricLabels).map(([key, label]) => ({
        label,
        current: currencyFormat(key, run.baseline.current[key]),
        base: currencyFormat(key, run.base[key]),
        best: currencyFormat(key, run.best[key]),
        worst: currencyFormat(key, run.worst[key]),
      }))
    : [];

  const comparisons = run
    ? [
        ["Current", run.baseline.current],
        ["Worst", run.worst],
        ["Base", run.base],
        ["Best", run.best],
      ].map(([label, data]) => ({
        label,
        revenue: data.revenue,
        expenses: data.expenses,
        profit: data.profit,
      }))
    : [];

  function edit(key, value) {
    setEdited({
      key: baseKey,
      values: { ...params, [key]: value },
    });
  }

  const exportFile = (format) =>
    download("/simulations/export", format, {}, JSON.parse(payload)).catch(
      (err) => notify(message(err), "error"),
    );

  return (
    <>
      <PageHeader
        title={
          productHint
            ? `Profit & loss test · ${productHint}`
            : "Profit & break-even simulator"
        }
        description="Enter expected price, unit cost, volume, and expenses to see whether a product produces a profit or loss."
        aside={
          <Filters
            value={filters}
            onChange={(next) => {
              setFilters(next);
              setEdited(null);
            }}
            range={baseline.data?.range}
          />
        }
      />
      <div className="scope-banner">
        <Info size={17} /> Test pricing and costs before buying stock. Base,
        best, and worst cases vary demand growth by ±10%.
      </div>
      <Feedback {...baseline} />
      {params && (
        <div className="grid-area simulator-grid">
          <Card
            title="Product & cost inputs"
            caption="Adjust sliders or enter exact values."
            aside={
              <Button variant="quiet" onClick={() => setEdited(null)}>
                <RefreshCw size={14} /> Reset
              </Button>
            }
          >
            <motion.div
              className="scenario-fields"
              variants={stagger}
              initial={reduced ? false : "hidden"}
              animate="visible"
            >
              {fields.map(([key, label, min, max, step]) => {
                const value = params[key];
                const sliderMax = ["demand", "discount"].includes(key)
                  ? key === "demand"
                    ? Math.max(100, Number(value))
                    : 100
                  : Math.min(
                      max,
                      Math.max(
                        10,
                        Number(value) * 1.2,
                        Number(defaults[key]) * 2.5,
                      ),
                    );
                return (
                  <motion.div
                    className="scenario-control"
                    key={key}
                    variants={reduced ? undefined : reveal}
                  >
                    <Field label={label}>
                      <input
                        type="number"
                        min={min}
                        max={max}
                        step={step}
                        value={value}
                        onChange={(event) => edit(key, event.target.value)}
                      />
                    </Field>
                    <input
                      aria-label={label + " slider"}
                      type="range"
                      min={min}
                      max={sliderMax}
                      step={key === "volume" ? 1 : step}
                      value={value || 0}
                      onChange={(event) => edit(key, event.target.value)}
                    />
                  </motion.div>
                );
              })}
            </motion.div>
            {!ready && (
              <p className="inline-error">
                Enter a valid value for every field.
              </p>
            )}
            <form
              className="actions save-scenario"
              onSubmit={async (event) => {
                event.preventDefault();
                setSaving(true);
                try {
                  await post("/simulations", {
                    ...JSON.parse(payload),
                    name,
                  });
                  setName("");
                  invalidate();
                  notify("Scenario saved.");
                } catch (err) {
                  notify(message(err), "error");
                } finally {
                  setSaving(false);
                }
              }}
            >
              <input
                aria-label="Scenario name"
                placeholder="Scenario name"
                value={name}
                required
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
              />
              <Button
                type="submit"
                variant="primary"
                busy={saving}
                disabled={!current}
              >
                <Save size={16} /> Save scenario
              </Button>
            </form>
          </Card>

          <section>
            <Card
              title="Projected profit or loss"
              caption={
                run?.assumption ||
                "Compare base, best, and worst outcomes."
              }
              aside={
                <span
                  className="chart-pill scenario-status"
                  data-calculating={calculating}
                  role="status"
                >
                  <FlaskConical size={14} aria-hidden="true" />
                  {error
                    ? "Calculation failed"
                    : calculating
                      ? "Calculating…"
                      : current
                        ? "Up to date"
                        : "Awaiting inputs"}
                </span>
              }
            >
              {error && (
                <div className="inline-error" role="alert">
                  {error}
                </div>
              )}
              {run ? (
                <>
                  <div
                    className={`profit-banner ${run.base.profit >= 0 ? "is-profit" : "is-loss"}`}
                  >
                    <strong>
                      {run.base.profit >= 0
                        ? `Projected Profit: ${money(run.base.profit, currency)}`
                        : `Projected Loss: ${money(Math.abs(run.base.profit), currency)}`}
                    </strong>
                    <small>
                      Sale value {money(run.base.revenue, currency)} · Break-even:{" "}
                      {run.base.breakEven == null
                        ? "Needs higher price or lower cost"
                        : `${numeric(run.base.breakEven)} units`}
                    </small>
                  </div>
                  <div className="metric-grid scenario-metrics">
                    <Metric
                      label="Change vs. current"
                      value={run.changeProfit}
                      currency={currency}
                      icon={Wallet}
                    />
                    <Metric
                      label="Revenue change"
                      value={run.changeRevenue}
                      kind="percent"
                      icon={TrendingUp}
                    />
                  </div>
                  <Trend
                    data={comparisons}
                    type="bar"
                    currency={currency}
                    height={244}
                    series={[
                      ["revenue", "Sale value"],
                      ["expenses", "Total cost"],
                      ["profit", "Net profit / loss"],
                    ]}
                  />
                  <Table
                    columns={[
                      ["label", "Metric"],
                      ["current", "Current"],
                      ["worst", "Worst case"],
                      ["base", "Base case"],
                      ["best", "Best case"],
                    ]}
                    rows={rows}
                  />
                  <div className="actions export-row">
                    {["pdf", "csv", "xlsx"].map((format) => (
                      <Button
                        key={format}
                        disabled={!current}
                        onClick={() => exportFile(format)}
                      >
                        <ArrowDownToLine size={15} />{" "}
                        {format === "xlsx" ? "Excel" : format.toUpperCase()}
                      </Button>
                    ))}
                  </div>
                </>
              ) : (
                <Feedback loading={calculating && !error} />
              )}
            </Card>
          </section>
        </div>
      )}
      <MarketResearch compact />
    </>
  );
}
