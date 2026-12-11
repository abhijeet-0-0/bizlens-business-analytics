import {
  growth,
  ratio,
  round,
  analytics,
  period,
  products,
  previous,
} from "./analytics.js";
import { number } from "../middleware/http.js";

export const scenarioFields = [
  ["price", "Selling price", 1e8],
  ["discount", "Discount %", 100],
  ["volume", "Sales volume", 1e8],
  ["cost", "Unit cost", 1e8],
  ["fixed", "Fixed expenses", 1e12],
  ["variable", "Variable expense per unit", 1e8],
  ["marketing", "Marketing expenses", 1e12],
  ["demand", "Demand growth %", 1000],
];
export function projection(input) {
  const p = Object.fromEntries(
    scenarioFields.map(([key, label, max]) => [
      key,
      number(
        input[key],
        key === "demand" ? -100 : 0,
        max,
        label,
        key === "volume",
      ),
    ]),
  );
  const units = Math.round(p.volume * (1 + p.demand / 100));
  const netPrice = p.price * (1 - p.discount / 100);
  const revenue = round(units * netPrice),
    cogs = round(units * p.cost);
  const operating = round(p.fixed + p.marketing + units * p.variable),
    gross = round(revenue - cogs),
    profit = round(gross - operating);
  const contribution = netPrice - p.cost - p.variable;
  return {
    units,
    revenue,
    cogs,
    operating,
    expenses: round(cogs + operating),
    gross,
    profit,
    margin: ratio(profit, revenue),
    breakEven:
      contribution > 0
        ? Math.ceil((p.fixed + p.marketing) / contribution)
        : null,
  };
}
export async function scenarioBaseline(user, params = {}) {
  const data = await analytics("profitability", user, params);
  const { current, expenses } = data;
  // Marketing is removed from its original fixed/variable bucket before it becomes a scenario control.
  const marketing =
    expenses.find((row) => row.label.toLowerCase() === "marketing")?.amount ||
    0;
  const marketingFixed =
    expenses.find((row) => row.label.toLowerCase() === "marketing")?.fixed || 0;
  const selected = Boolean(
    params.product || params.category || params.region || params.channel,
  );
  const defaults = {
    price: current.units ? current.revenue / current.units : 0,
    discount: 0,
    volume: current.units,
    cost: current.units ? current.cogs / current.units : 0,
    fixed: current.fixed - marketingFixed,
    variable: current.units
      ? (current.variable - marketing + marketingFixed) / current.units
      : 0,
    marketing:
      marketing +
      (current.units ? 0 : current.variable - marketing + marketingFixed),
    demand: 0,
  };
  return {
    range: data.range,
    current,
    defaults,
    scope: selected
      ? data.expenseScope
      : "Operating costs are separated into fixed costs, variable costs per unit, and marketing.",
  };
}
export async function simulate(user, body) {
  const baseline = await scenarioBaseline(user, body.filters);
  const parameters = body.parameters;
  const base = projection(parameters || {});
  const best = projection({
    ...parameters,
    demand: Math.min(1000, Number(parameters.demand) + 10),
  });
  const worst = projection({
    ...parameters,
    demand: Math.max(-100, Number(parameters.demand) - 10),
  });
  return {
    baseline,
    parameters,
    base,
    best,
    worst,
    changeProfit: round(base.profit - baseline.current.profit),
    changeRevenue: growth(base.revenue, baseline.current.revenue),
    assumption:
      "Best and worst vary your demand-growth assumption by ±10 percentage points. Price changes never modify demand automatically.",
  };
}

export const thresholds = {
  revenueDecline: 10,
  lowMargin: 10,
  productGrowth: 20,
  operatingRatio: 40,
  concentration: 75,
};
export const thresholdLabels = {
  revenueDecline: "Revenue decline %",
  lowMargin: "Low gross margin %",
  productGrowth: "Product unit growth %",
  operatingRatio: "Operating expenses / revenue %",
  concentration: "Top 20% revenue share %",
};
export async function insights(user, params, config) {
  const rule = { ...thresholds, ...config };
  const data = await analytics("profitability", user, params);
  const range = await period(user, params);
  const [currentProducts, previousProducts] = await Promise.all([
    products(user, params, range),
    products(user, params, previous(range, params)),
  ]);
  const priorProducts = new Map(previousProducts.map((row) => [row.id, row]));
  const found = [];
  function add(
    insight_type,
    severity,
    insight_title,
    description,
    supporting_data,
    triggered_rule,
    recommendation,
  ) {
    found.push({
      insight_type,
      severity,
      insight_title,
      description,
      supporting_data,
      triggered_rule,
      recommendation,
      created_at: new Date().toISOString(),
    });
  }
  const { current, prior } = data;
  if (current.growth !== null && current.growth < -rule.revenueDecline)
    add(
      "Warnings",
      "high",
      "Revenue declined",
      "Sales revenue fell against the comparison period.",
      {
        change_pct: round(current.growth),
        revenue: current.revenue,
        prior_revenue: prior.revenue,
      },
      `Revenue growth < -${rule.revenueDecline}%`,
      "Check category and channel contributions to the decline.",
    );
  if (
    current.operatingRatio !== null &&
    current.operatingRatio > rule.operatingRatio
  )
    add(
      "Warnings",
      "high",
      "Operating costs are elevated",
      "Operating expenses account for a high share of revenue.",
      {
        ratio_pct: round(current.operatingRatio),
        operating: current.operating,
      },
      `Operating expenses / revenue > ${rule.operatingRatio}%`,
      "Review the highest operating expense categories.",
    );
  if (current.revenue > prior.revenue && current.profit < prior.profit)
    add(
      "Critical issues",
      "critical",
      "Revenue rose while net profit fell",
      "Sales gains did not offset changes in costs.",
      {
        revenue: current.revenue,
        prior_revenue: prior.revenue,
        profit: current.profit,
        prior_profit: prior.profit,
      },
      "Current revenue > prior revenue and current net profit < prior net profit",
      "Compare gross margin and operating expenses across both periods.",
    );
  if (current.growth > 0 && current.profit > 0 && current.profit > prior.profit)
    add(
      "Positive performance",
      "info",
      "Revenue and profit improved",
      "The period generated positive net profit and improved on both measures.",
      {
        growth_pct: round(current.growth),
        profit: current.profit,
        prior_profit: prior.profit,
      },
      "Revenue growth > 0% and net profit is positive and rising",
      "Identify the channels and products that contributed to the improvement.",
    );
  if (currentProducts.length >= 5) {
    const count = Math.ceil(currentProducts.length / 5);
    const share = currentProducts[count - 1].cumulative;
    if (share !== null && share >= rule.concentration)
      add(
        "Warnings",
        "high",
        "Revenue is concentrated",
        "A fifth of active products generates most sales.",
        { top_products: count, share_pct: round(share) },
        `Top 20% of products account for at least ${rule.concentration}% of revenue`,
        "Test promotions or distribution for promising products outside the top group.",
      );
  }
  for (const product of currentProducts) {
    if (product.gross < 0)
      add(
        "Critical issues",
        "critical",
        product.label + " is loss-making",
        "The cost of the units sold exceeded their net sales.",
        {
          gross_profit: product.gross,
          revenue: product.revenue,
          cogs: product.cogs,
        },
        "Product gross profit < 0",
        "Review acquisition cost, actual discounts and selling price.",
      );
    else if (product.margin !== null && product.margin < rule.lowMargin)
      add(
        "Warnings",
        "medium",
        product.label + " has low margin",
        "The product keeps a small share of revenue after direct costs.",
        { margin_pct: round(product.margin), revenue: product.revenue },
        `Gross margin < ${rule.lowMargin}%`,
        "Simulate price or sourcing adjustments.",
      );
    const change = growth(product.units, priorProducts.get(product.id)?.units);
    if (change !== null && change > rule.productGrowth)
      add(
        "Opportunities",
        "info",
        product.label + " sold more units",
        "Units sold grew against the comparison period.",
        { unit_growth_pct: round(change), units: product.units },
        `Unit growth > ${rule.productGrowth}%`,
        "Check stock and margin before expanding distribution.",
      );
  }
  return found;
}
const methods = {
  moving(values, step) {
    const window = values.slice(-3);
    for (let index = 0; index < step; index++)
      window.push(window.slice(-3).reduce((a, b) => a + b, 0) / 3);
    return window.at(-1);
  },
  linear(values, step) {
    const xMean = (values.length - 1) / 2,
      yMean = values.reduce((a, b) => a + b, 0) / values.length;
    const numerator = values.reduce(
      (sum, y, x) => sum + (x - xMean) * (y - yMean),
      0,
    );
    const denominator = values.reduce((sum, _, x) => sum + (x - xMean) ** 2, 0);
    return (
      yMean + (numerator / denominator) * (values.length - 1 + step - xMean)
    );
  },
  growth(values, step) {
    const rates = values
      .slice(1)
      .flatMap((value, index) =>
        values[index] > 0 ? [value / values[index] - 1] : [],
      );
    const change = rates.length
      ? Math.max(
          -1,
          Math.min(2, rates.reduce((a, b) => a + b, 0) / rates.length),
        )
      : 0;
    return values.at(-1) * (1 + change) ** step;
  },
};
const assumptions = {
  moving:
    "Recursive three-month moving average. Recent revenue is representative. Seasonal peaks may be smoothed.",
  linear:
    "Least-squares time trend. The historical slope continues. Negative predictions are floored at zero.",
  growth:
    "Average month-over-month growth, skipping zero denominators and bounding the average to −100% through +200%. Compounding makes long horizons sensitive to volatility.",
};
export function forecast(history, method, horizon) {
  const predict = methods[method];
  if (!predict) return null;
  if (history.length < 3)
    return {
      history,
      estimated: [],
      mae: null,
      mape: null,
      observations: 0,
      assumption: assumptions[method],
      message: "At least 3 monthly observations are required.",
    };
  const [year, month] = history.at(-1).label.split("-").map(Number);
  const values = history.map((row) => row.revenue);
  const estimated = Array.from({ length: horizon }, (_, index) => ({
    label: new Date(Date.UTC(year, month + index, 1)).toISOString().slice(0, 7),
    forecast: round(Math.max(0, predict(values, index + 1))),
  }));
  const errors = values.slice(3).map((actual, index) => ({
    actual,
    error: Math.abs(
      actual - Math.max(0, predict(values.slice(0, index + 3), 1)),
    ),
  }));
  const positive = errors.filter((row) => row.actual > 0);
  return {
    history,
    estimated,
    observations: errors.length,
    mae: errors.length
      ? round(errors.reduce((s, r) => s + r.error, 0) / errors.length)
      : null,
    mape: positive.length
      ? round(
          (100 * positive.reduce((s, r) => s + r.error / r.actual, 0)) /
            positive.length,
        )
      : null,
    assumption: assumptions[method],
  };
}
