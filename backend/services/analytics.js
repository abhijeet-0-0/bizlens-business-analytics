import { Category, Expense, Order, Product } from "../models/schemas.js";
import { date, HttpError, id, text } from "../middleware/http.js";

const ISO = (value) => new Date(value).toISOString().slice(0, 10);
const addDays = (value, days) => ISO(Date.parse(value) + days * 86400000);

export const ratio = (value, total) =>
  total > 0 ? (100 * value) / total : null;

export const growth = (current, previousValue) =>
  previousValue > 0 ? ratio(current - previousValue, previousValue) : null;

export const round = (value) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const lineRevenue = (item) =>
  round(
    item.quantity *
      item.unit_selling_price *
      (1 - (item.discount_percentage || 0) / 100),
  );

const lineCogs = (item) => round(item.quantity * item.unit_cost_price);

export async function period(userId, params = {}) {
  const [orderDates, expenseDates] = await Promise.all([
    Order.aggregate([
      { $match: { user_id: (await import("../config/db.js")).mongoose.Types.ObjectId.createFromHexString(String(userId)) } },
      { $group: { _id: null, first: { $min: "$order_date" }, last: { $max: "$order_date" } } },
    ]),
    Expense.aggregate([
      { $match: { user_id: (await import("../config/db.js")).mongoose.Types.ObjectId.createFromHexString(String(userId)) } },
      { $group: { _id: null, first: { $min: "$expense_date" }, last: { $max: "$expense_date" } } },
    ]),
  ]);

  const candidatesFirst = [orderDates[0]?.first, expenseDates[0]?.first].filter(Boolean);
  const candidatesLast = [orderDates[0]?.last, expenseDates[0]?.last].filter(Boolean);
  const first = candidatesFirst.length ? candidatesFirst.sort()[0] : null;
  const last = candidatesLast.length ? candidatesLast.sort().at(-1) : null;

  const end = last || ISO(Date.now());
  const [year, month] = end.split("-").map(Number);
  const defaultStart = ISO(Date.UTC(year, month - 12, 1));
  const from = params.from || defaultStart;
  const to = params.to || end;

  if (
    !date(from) ||
    !date(to) ||
    from > to ||
    Date.parse(to) - Date.parse(from) > 3660 * 86400000
  ) {
    throw new HttpError(422, "Choose a valid date range of ten years or less.");
  }

  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  return {
    from,
    to,
    first,
    last,
    previousFrom: addDays(from, -days),
    previousTo: addDays(from, -1),
  };
}

function itemMatches(item, order, params) {
  if (params.category && item.category_name !== text(params.category, 150, "category"))
    return false;
  if (params.product && item.product_name !== text(params.product, 150, "product"))
    return false;
  if (params.channel && order.sales_channel !== text(params.channel, 150, "channel"))
    return false;
  if (params.region && order.region !== text(params.region, 150, "region"))
    return false;
  if (params.productId != null && String(item.product_id) !== id(params.productId))
    return false;
  return true;
}

async function loadScopedData(userId, params, range) {
  const orderFilter = {
    user_id: userId,
    order_date: { $gte: range.from, $lte: range.to },
  };
  if (params.channel) orderFilter.sales_channel = text(params.channel, 150, "channel");
  if (params.region) orderFilter.region = text(params.region, 150, "region");

  const [orders, expenses] = await Promise.all([
    Order.find(orderFilter).sort({ order_date: -1, _id: -1 }).lean(),
    Expense.find({
      user_id: userId,
      expense_date: { $gte: range.from, $lte: range.to },
    }).lean(),
  ]);

  return { orders, expenses };
}

function bucketLabel(day, grain) {
  if (grain === "day") return day;
  if (grain === "year") return day.slice(0, 4);
  if (grain === "week") {
    const weekday = (new Date(day).getUTCDay() + 6) % 7;
    return addDays(day, -weekday);
  }
  return day.slice(0, 7);
}

function buildSeries(orders, expenses, params, range, grain = "month") {
  if (!["day", "week", "month", "year"].includes(grain))
    throw new HttpError(422, "Select day, week, month or year.");

  const salesBuckets = new Map();
  for (const order of orders) {
    const label = bucketLabel(order.order_date, grain);
    let bucket = salesBuckets.get(label);
    let orderMatched = false;
    for (const item of order.items || []) {
      if (!itemMatches(item, order, params)) continue;
      if (!bucket) {
        bucket = { revenue: 0, cogs: 0, units: 0, orderIds: new Set() };
        salesBuckets.set(label, bucket);
      }
      bucket.revenue = round(bucket.revenue + lineRevenue(item));
      bucket.cogs = round(bucket.cogs + lineCogs(item));
      bucket.units += item.quantity;
      orderMatched = true;
    }
    if (orderMatched) bucket.orderIds.add(String(order._id));
  }

  const expenseBuckets = new Map();
  for (const exp of expenses) {
    const label = bucketLabel(exp.expense_date, grain);
    expenseBuckets.set(label, round((expenseBuckets.get(label) || 0) + exp.amount));
  }

  const labels = new Set();
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) {
    labels.add(bucketLabel(d, grain));
  }

  return [...labels].map((label) => {
    const row = salesBuckets.get(label);
    const revenue = row ? row.revenue : 0;
    const cogs = row ? row.cogs : 0;
    const units = row ? row.units : 0;
    const orderCount = row ? row.orderIds.size : 0;
    const operating = expenseBuckets.get(label) || 0;
    return {
      label,
      revenue,
      cogs,
      units,
      orders: orderCount,
      operating,
      expenses: round(cogs + operating),
      profit: round(revenue - cogs - operating),
      aov: orderCount ? round(revenue / orderCount) : 0,
    };
  });
}

function summarize(orders, expenses, params) {
  let revenue = 0;
  let cogs = 0;
  let units = 0;
  const orderIds = new Set();
  const customers = new Set();

  for (const order of orders) {
    let matched = false;
    for (const item of order.items || []) {
      if (!itemMatches(item, order, params)) continue;
      revenue = round(revenue + lineRevenue(item));
      cogs = round(cogs + lineCogs(item));
      units += item.quantity;
      matched = true;
    }
    if (matched) {
      orderIds.add(String(order._id));
      customers.add(`${order.customer_name}::${order.region}`);
    }
  }

  let operating = 0;
  let fixed = 0;
  let variable = 0;
  for (const exp of expenses) {
    operating = round(operating + exp.amount);
    if (exp.expense_type === "fixed") fixed = round(fixed + exp.amount);
    else variable = round(variable + exp.amount);
  }

  const gross = round(revenue - cogs);
  const profit = round(gross - operating);
  const contribution = units ? (gross - variable) / units : 0;

  return {
    revenue,
    cogs,
    units,
    orders: orderIds.size,
    customers: customers.size,
    operating,
    fixed,
    variable,
    gross,
    profit,
    expenses: round(cogs + operating),
    margin: ratio(profit, revenue),
    operatingRatio: ratio(operating, revenue),
    aov: orderIds.size ? round(revenue / orderIds.size) : 0,
    contribution,
    breakEven: contribution > 0 ? Math.ceil(fixed / contribution) : null,
  };
}

async function computeProducts(userId, orders, params) {
  const catalog = await Product.find({ user_id: userId }).lean();
  const catalogMap = new Map(catalog.map((p) => [String(p._id), p]));
  const stats = new Map();

  for (const order of orders) {
    for (const item of order.items || []) {
      if (!itemMatches(item, order, params)) continue;
      const pid = String(item.product_id);
      let entry = stats.get(pid);
      if (!entry) {
        const p = catalogMap.get(pid);
        entry = {
          id: pid,
          label: p?.product_name || item.product_name,
          sku: p?.sku || item.sku,
          category: p?.category_name || item.category_name,
          selling_price: p?.selling_price ?? item.unit_selling_price,
          cost_price: p?.cost_price ?? item.unit_cost_price,
          revenue: 0,
          cogs: 0,
          units: 0,
          orderIds: new Set(),
        };
        stats.set(pid, entry);
      }
      entry.revenue = round(entry.revenue + lineRevenue(item));
      entry.cogs = round(entry.cogs + lineCogs(item));
      entry.units += item.quantity;
      entry.orderIds.add(String(order._id));
    }
  }

  const rows = [...stats.values()]
    .map((row) => ({
      id: row.id,
      label: row.label,
      sku: row.sku,
      category: row.category,
      selling_price: row.selling_price,
      cost_price: row.cost_price,
      revenue: row.revenue,
      cogs: row.cogs,
      units: row.units,
      orders: row.orderIds.size,
    }))
    .sort((a, b) => b.revenue - a.revenue || a.id.localeCompare(b.id));

  const total = rows.reduce((sum, row) => sum + row.revenue, 0);
  let cumulative = 0;
  return rows.map((row, index) => {
    const gross = round(row.revenue - row.cogs);
    cumulative = round(cumulative + row.revenue);
    return {
      ...row,
      rank: index + 1,
      gross,
      margin: ratio(gross, row.revenue),
      share: ratio(row.revenue, total),
      cumulative: ratio(cumulative, total),
    };
  });
}

export async function products(userId, params, range) {
  const { orders } = await loadScopedData(userId, params, range);
  return computeProducts(userId, orders, params);
}

function buildBreakdown(orders, params, dimension) {
  const groups = new Map();
  for (const order of orders) {
    for (const item of order.items || []) {
      if (!itemMatches(item, order, params)) continue;
      const key =
        dimension === "category"
          ? item.category_name
          : dimension === "channel"
            ? order.sales_channel
            : order.region;
      let group = groups.get(key);
      if (!group) {
        group = { label: key, revenue: 0, cogs: 0, units: 0, orderIds: new Set() };
        groups.set(key, group);
      }
      group.revenue = round(group.revenue + lineRevenue(item));
      group.cogs = round(group.cogs + lineCogs(item));
      group.units += item.quantity;
      group.orderIds.add(String(order._id));
    }
  }
  return [...groups.values()]
    .map((g) => ({
      label: g.label,
      revenue: g.revenue,
      cogs: g.cogs,
      units: g.units,
      orders: g.orderIds.size,
    }))
    .sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label));
}

export function previous(range, params) {
  const from = params.compareFrom || range.previousFrom;
  const to = params.compareTo || range.previousTo;
  if (
    !date(from) ||
    !date(to) ||
    from > to ||
    Date.parse(to) - Date.parse(from) > 3660 * 86400000
  )
    throw new HttpError(422, "Choose a valid comparison period.");
  return { from, to };
}

export async function analytics(type, userId, params = {}) {
  const range = await period(userId, params);

  if (type === "products") {
    return { range, products: await products(userId, params, range) };
  }

  if (type === "product-catalog") {
    const [activity, catalog] = await Promise.all([
      products(userId, params, range),
      Product.find({ user_id: userId })
        .sort({ category_name: 1, product_name: 1, _id: 1 })
        .lean(),
    ]);
    const sold = new Map(activity.map((row) => [row.id, row]));
    return {
      range,
      products: catalog
        .map((row) => ({
          id: String(row._id),
          label: row.product_name,
          sku: row.sku,
          category: row.category_name,
          selling_price: row.selling_price,
          cost_price: row.cost_price,
          archived: Boolean(row.archived),
        }))
        .filter(
          (row) =>
            !row.archived &&
            (!params.category || row.category === params.category) &&
            (!params.product || row.label === params.product),
        )
        .map((row) => sold.get(row.id) || row),
    };
  }

  if (type === "product-detail") {
    const productId = id(params.productId);
    const entry = await Product.findOne({ _id: productId, user_id: userId }).lean();
    if (!entry) throw new HttpError(404, "Product not found.");
    const scopedParams = { ...params, productId };
    const { orders, expenses } = await loadScopedData(userId, scopedParams, range);
    const [activity, trend] = await Promise.all([
      computeProducts(userId, orders, scopedParams),
      Promise.resolve(buildSeries(orders, expenses, scopedParams, range)),
    ]);
    return {
      range,
      productId,
      label: entry.product_name,
      category: entry.category_name,
      selling_price: entry.selling_price,
      cost_price: entry.cost_price,
      totals: activity[0] ?? null,
      trend: trend.map((row) => ({
        label: row.label,
        revenue: row.revenue,
        gross: round(row.revenue - row.cogs),
        units: row.units,
      })),
    };
  }

  if (type === "categories" || type === "regions") {
    const { orders } = await loadScopedData(userId, params, range);
    return {
      range,
      rows: buildBreakdown(
        orders,
        params,
        type === "categories" ? "category" : "region",
      ),
    };
  }

  const compare = previous(range, params);
  const [{ orders, expenses }, { orders: priorOrders, expenses: priorExpenses }] =
    await Promise.all([
      loadScopedData(userId, params, range),
      loadScopedData(userId, params, compare),
    ]);

  const currentSummary = summarize(orders, expenses, params);
  const priorSummary = summarize(priorOrders, priorExpenses, params);
  const grain = params.grain || "month";
  const trend = buildSeries(orders, expenses, params, range, grain);

  const base = {
    range,
    compare,
    current: {
      ...currentSummary,
      growth: growth(currentSummary.revenue, priorSummary.revenue),
    },
    prior: priorSummary,
    trend,
    expenseScope:
      "All business operating expenses for the date range. Sales filters only affect sales and COGS.",
  };

  if (type === "profitability") {
    const expGroups = new Map();
    for (const exp of expenses) {
      const cur = expGroups.get(exp.expense_category) || {
        label: exp.expense_category,
        amount: 0,
        fixed: 0,
      };
      cur.amount = round(cur.amount + exp.amount);
      if (exp.expense_type === "fixed") cur.fixed = round(cur.fixed + exp.amount);
      expGroups.set(exp.expense_category, cur);
    }
    return {
      ...base,
      expenses: [...expGroups.values()].sort((a, b) => b.amount - a.amount),
      breakEvenAssumption:
        "Historical unit mix and net selling prices stay constant. Variable operating expenses and product costs are spread across units sold.",
    };
  }

  const productRows = await computeProducts(userId, orders, params);
  const categories = buildBreakdown(orders, params, "category");
  const channels = buildBreakdown(orders, params, "channel");
  const regions = buildBreakdown(orders, params, "region");

  if (type === "sales") {
    return {
      ...base,
      products: productRows,
      categories,
      channels,
      regions,
      comparison: buildSeries(priorOrders, priorExpenses, params, compare, grain),
    };
  }

  const recent = [];
  for (const order of orders) {
    let matchedRev = 0;
    let matched = false;
    for (const item of order.items || []) {
      if (!itemMatches(item, order, params)) continue;
      matchedRev = round(matchedRev + lineRevenue(item));
      matched = true;
    }
    if (matched) {
      recent.push({
        id: String(order._id),
        order_ref: order.order_ref,
        order_date: order.order_date,
        sales_channel: order.sales_channel,
        region: order.region,
        revenue: matchedRev,
      });
    }
    if (recent.length >= 6) break;
  }

  return {
    ...base,
    products: productRows,
    categories,
    channels,
    regions,
    recent,
    options: await filterOptions(userId),
  };
}

export async function filterOptions(userId) {
  const [cats, prods, channels, regions] = await Promise.all([
    Category.distinct("category_name", { user_id: userId }),
    Product.distinct("product_name", { user_id: userId }),
    Order.distinct("sales_channel", { user_id: userId }),
    Order.distinct("region", { user_id: userId }),
  ]);
  const mapSorted = (arr) =>
    arr.filter(Boolean).sort().map((label) => ({ label }));
  return {
    category: mapSorted(cats),
    product: mapSorted(prods),
    channel: mapSorted(channels),
    region: mapSorted(regions),
  };
}

export async function forecastHistory(userId, params) {
  const range = await period(userId, params);
  const orders = await Order.find({
    user_id: userId,
    order_date: { $gte: range.from, $lte: range.to },
  })
    .sort({ order_date: 1 })
    .lean();
  if (!orders.length) return [];
  const earliest = orders[0].order_date;
  const latest = orders.at(-1).order_date;
  const { expenses } = await loadScopedData(userId, params, {
    from: earliest,
    to: latest,
  });
  return buildSeries(orders, expenses, params, { from: earliest, to: latest }, "month");
}
