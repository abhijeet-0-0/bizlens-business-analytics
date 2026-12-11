import { randomUUID } from "node:crypto";
import { Category, Expense, Order, Product } from "./schemas.js";
import {
  date,
  HttpError,
  id,
  lookupKey,
  money,
  number,
  page,
  text,
} from "../middleware/http.js";

export const salesColumns = [
  "order_ref",
  "order_date",
  "customer_name",
  "region",
  "sales_channel",
  "sku",
  "product_name",
  "category",
  "quantity",
  "unit_selling_price",
  "unit_cost_price",
  "discount_percentage",
];

export const expenseColumns = [
  "expense_date",
  "expense_category",
  "expense_type",
  "amount",
  "description",
];

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export function productInput(body) {
  return {
    sku: text(body.sku, 70, "SKU"),
    product_name: text(body.product_name, 150, "Product"),
    category: text(body.category, 100, "Category"),
    unit_selling_price: money(
      body.unit_selling_price ?? body.selling_price,
      "Selling price",
    ),
    unit_cost_price: money(
      body.unit_cost_price ?? body.cost_price,
      "Cost price",
    ),
  };
}

export function saleInput(row) {
  if (!date(row.order_date))
    throw new HttpError(422, "Order date must use YYYY-MM-DD.");
  return {
    ...productInput(row),
    order_ref: text(row.order_ref, 80, "Order reference"),
    order_date: row.order_date,
    sales_channel: text(row.sales_channel, 100, "Sales channel"),
    region: text(row.region, 100, "Region"),
    customer_name: text(row.customer_name, 140, "Customer"),
    quantity: number(row.quantity, 1, 1e7, "Quantity", true),
    discount_percentage:
      Math.round(
        number(
          row.discount_percentage === "" || row.discount_percentage == null
            ? 0
            : row.discount_percentage,
          0,
          100,
          "Discount",
        ) * 100,
      ) / 100,
  };
}

export function expenseInput(row) {
  if (!date(row.expense_date))
    throw new HttpError(422, "Expense date must use YYYY-MM-DD.");
  if (!["fixed", "variable"].includes(row.expense_type))
    throw new HttpError(422, "Expense type must be fixed or variable.");
  return {
    expense_date: row.expense_date,
    expense_category: text(row.expense_category, 100, "Expense category"),
    expense_type: row.expense_type,
    amount: money(row.amount, "Amount"),
    description: text(row.description, 500, "Description", true),
  };
}

async function ensureCategory(userId, category_name) {
  const existing = await Category.findOne({ user_id: userId, category_name });
  if (existing) return existing;
  return Category.findOneAndUpdate(
    { user_id: userId, category_name },
    { $setOnInsert: { user_id: userId, category_name } },
    { upsert: true, new: true },
  );
}

const formatProduct = (doc) => ({
  id: String(doc._id),
  product_name: doc.product_name,
  sku: doc.sku,
  selling_price: doc.selling_price,
  cost_price: doc.cost_price,
  category: doc.category_name,
});

const orderRevenue = (items = []) =>
  round2(
    items.reduce(
      (sum, item) =>
        sum +
        round2(
          item.quantity *
            item.unit_selling_price *
            (1 - (item.discount_percentage || 0) / 100),
        ),
      0,
    ),
  );

const formatOrder = (doc) => ({
  id: String(doc._id),
  order_ref: doc.order_ref,
  order_date: doc.order_date,
  sales_channel: doc.sales_channel,
  region: doc.region,
  customer_name: doc.customer_name,
  line_count: doc.items?.length || 0,
  revenue: orderRevenue(doc.items),
});

const formatExpense = (doc) => ({
  id: String(doc._id),
  expense_date: doc.expense_date,
  expense_category: doc.expense_category,
  expense_type: doc.expense_type,
  amount: doc.amount,
  description: doc.description || "",
});

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function importSales(userId, rows) {
  const categoryCache = new Map();
  const productCache = new Map();
  const orderMap = new Map();

  for (const row of rows) {
    const catKey = lookupKey(row.category);
    if (!categoryCache.has(catKey)) {
      categoryCache.set(catKey, await ensureCategory(userId, row.category));
    }
    const cat = categoryCache.get(catKey);
    const skuKey = lookupKey(row.sku);
    if (!productCache.has(skuKey)) {
      let prod = await Product.findOne({ user_id: userId, sku: row.sku });
      if (!prod) {
        prod = await Product.create({
          user_id: userId,
          category_id: cat._id,
          category_name: cat.category_name,
          product_name: row.product_name,
          sku: row.sku,
          cost_price: row.unit_cost_price,
          selling_price: row.unit_selling_price,
        });
      }
      productCache.set(skuKey, prod);
    }
    const prod = productCache.get(skuKey);
    const orderKey = lookupKey(row.order_ref);
    if (!orderMap.has(orderKey)) {
      orderMap.set(orderKey, {
        user_id: userId,
        order_ref: row.order_ref,
        order_date: row.order_date,
        customer_name: row.customer_name,
        sales_channel: row.sales_channel,
        region: row.region,
        items: [],
      });
    }
    orderMap.get(orderKey).items.push({
      product_id: prod._id,
      product_name: prod.product_name,
      sku: prod.sku,
      category_name: prod.category_name,
      quantity: row.quantity,
      unit_selling_price: row.unit_selling_price,
      unit_cost_price: row.unit_cost_price,
      discount_percentage: row.discount_percentage,
    });
  }

  const docs = [...orderMap.values()];
  for (let start = 0; start < docs.length; start += 250) {
    await Order.insertMany(docs.slice(start, start + 250));
  }
}

export async function list(type, userId, params) {
  const { number: current, limit, offset } = page(params);
  const search = String(params.q || "").trim().slice(0, 120);
  const pattern = search ? new RegExp(escapeRegex(search), "i") : null;

  if (type === "products") {
    const filter = { user_id: userId, archived: false };
    if (pattern) {
      filter.$or = [
        { product_name: pattern },
        { sku: pattern },
        { category_name: pattern },
      ];
    }
    const [docs, total] = await Promise.all([
      Product.find(filter)
        .sort({ product_name: 1, _id: 1 })
        .skip(offset)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);
    return { rows: docs.map(formatProduct), total, page: current, limit };
  }

  if (type === "orders") {
    const filter = { user_id: userId };
    if (pattern) {
      filter.$or = [
        { order_ref: pattern },
        { customer_name: pattern },
        { region: pattern },
        { sales_channel: pattern },
      ];
    }
    const [docs, total] = await Promise.all([
      Order.find(filter)
        .sort({ order_date: -1, _id: -1 })
        .skip(offset)
        .limit(limit)
        .lean(),
      Order.countDocuments(filter),
    ]);
    return { rows: docs.map(formatOrder), total, page: current, limit };
  }

  if (type === "expenses") {
    const filter = { user_id: userId };
    if (pattern) {
      filter.$or = [
        { expense_category: pattern },
        { description: pattern },
        { expense_type: pattern },
      ];
    }
    const [docs, total] = await Promise.all([
      Expense.find(filter)
        .sort({ expense_date: -1, _id: -1 })
        .skip(offset)
        .limit(limit)
        .lean(),
      Expense.countDocuments(filter),
    ]);
    return { rows: docs.map(formatExpense), total, page: current, limit };
  }

  throw new HttpError(404, "Record type not found.");
}

export async function get(type, userId, key) {
  if (type === "products") {
    const doc = await Product.findOne({
      _id: key,
      user_id: userId,
      archived: false,
    }).lean();
    if (!doc) throw new HttpError(404, "Record not found.");
    return formatProduct(doc);
  }
  if (type === "orders") {
    const doc = await Order.findOne({ _id: key, user_id: userId }).lean();
    if (!doc) throw new HttpError(404, "Record not found.");
    return {
      ...formatOrder(doc),
      items: (doc.items || []).map((item) => ({
        product_id: String(item.product_id),
        quantity: item.quantity,
        unit_selling_price: item.unit_selling_price,
        unit_cost_price: item.unit_cost_price,
        discount_percentage: item.discount_percentage,
        product_name: item.product_name,
        sku: item.sku,
      })),
    };
  }
  if (type === "expenses") {
    const doc = await Expense.findOne({ _id: key, user_id: userId }).lean();
    if (!doc) throw new HttpError(404, "Record not found.");
    return formatExpense(doc);
  }
  throw new HttpError(404, "Record type not found.");
}

async function writeProduct(userId, row, key) {
  const categoryDoc = await ensureCategory(userId, row.category);
  const fields = {
    category_id: categoryDoc._id,
    category_name: categoryDoc.category_name,
    product_name: row.product_name,
    sku: row.sku,
    selling_price: row.unit_selling_price,
    cost_price: row.unit_cost_price,
    user_id: userId,
  };
  if (!key) {
    const created = await Product.create(fields);
    return String(created._id);
  }
  const updated = await Product.findOneAndUpdate(
    { _id: key, user_id: userId, archived: false },
    { $set: fields },
    { new: true },
  );
  if (!updated) throw new HttpError(404, "Product not found.");
  return String(updated._id);
}

export async function saveProduct(userId, body, key) {
  const row = productInput(body);
  const recordId = await writeProduct(userId, row, key);
  return get("products", userId, recordId);
}

export async function saveExpense(userId, body, key) {
  const row = expenseInput(body);
  if (!key) {
    const created = await Expense.create({ ...row, user_id: userId });
    return formatExpense(created);
  }
  const updated = await Expense.findOneAndUpdate(
    { _id: key, user_id: userId },
    { $set: row },
    { new: true },
  );
  if (!updated) throw new HttpError(404, "Expense not found.");
  return formatExpense(updated);
}

async function writeOrder(userId, body, key, newProduct) {
  const order = {
    order_ref: text(body.order_ref, 80, "Order reference"),
    order_date: body.order_date,
    sales_channel: text(body.sales_channel, 100, "Sales channel"),
    region: text(body.region, 100, "Region"),
    customer_name: text(body.customer_name, 140, "Customer"),
  };
  if (!date(order.order_date))
    throw new HttpError(422, "Order date must use YYYY-MM-DD.");
  if (
    !Array.isArray(body.items) ||
    !body.items.length ||
    body.items.length > 100
  )
    throw new HttpError(422, "Provide 1–100 order items.");

  const items = body.items.map((row) => ({
    product_id: newProduct ? null : id(row?.product_id),
    quantity: number(row.quantity, 1, 1e7, "Quantity", true),
    unit_selling_price: money(row.unit_selling_price, "Selling price"),
    unit_cost_price: money(row.unit_cost_price, "Cost price"),
    discount_percentage:
      Math.round(
        number(row.discount_percentage ?? 0, 0, 100, "Discount") * 100,
      ) / 100,
  }));
  if (new Set(items.map((row) => row.product_id)).size !== items.length)
    throw new HttpError(422, "Use each product once per order.");

  if (newProduct) {
    items[0].product_id = await writeProduct(userId, newProduct);
  }
  const ids = items.map((row) => row.product_id);
  const products = await Product.find({
    user_id: userId,
    _id: { $in: ids },
  }).lean();
  const previousOrder = key
    ? await Order.findOne({ _id: key, user_id: userId }).lean()
    : null;
  if (key && !previousOrder) throw new HttpError(404, "Order not found.");
  const previousIds = new Set(
    (previousOrder?.items || []).map((item) => String(item.product_id)),
  );
  if (
    products.length !== ids.length ||
    products.some(
      (product) => product.archived && !previousIds.has(String(product._id)),
    )
  ) {
    throw new HttpError(422, "An order product is unavailable.");
  }

  const byId = new Map(products.map((p) => [String(p._id), p]));
  const embedded = items.map((item) => {
    const p = byId.get(item.product_id);
    return {
      product_id: p._id,
      product_name: p.product_name,
      sku: p.sku,
      category_name: p.category_name,
      quantity: item.quantity,
      unit_selling_price: item.unit_selling_price,
      unit_cost_price: item.unit_cost_price,
      discount_percentage: item.discount_percentage,
    };
  });

  if (key) {
    const updated = await Order.findOneAndUpdate(
      { _id: key, user_id: userId },
      { $set: { ...order, items: embedded } },
      { new: true },
    );
    if (!updated) throw new HttpError(404, "Order not found.");
    return get("orders", userId, String(updated._id));
  }

  const created = await Order.create({
    user_id: userId,
    ...order,
    items: embedded,
  });
  return get("orders", userId, String(created._id));
}

export function saveOrder(userId, body, key) {
  return writeOrder(userId, body, key);
}

export function saveManualSale(userId, body) {
  const item = {
    product_id: body.product_id,
    quantity: body.quantity,
    unit_selling_price: body.unit_selling_price,
    unit_cost_price: body.unit_cost_price,
    discount_percentage: body.discount_percentage,
  };
  const newProduct =
    item.product_id == null
      ? productInput({
          ...item,
          product_name: body.product_name,
          category:
            text(body.category, 100, "Category", true) || "General",
          sku: "MAN-" + randomUUID().slice(0, 8).toUpperCase(),
        })
      : null;
  return writeOrder(
    userId,
    {
      order_ref: "MAN-" + randomUUID().slice(0, 8).toUpperCase(),
      order_date: body.order_date,
      customer_name:
        text(body.customer_name, 140, "Customer", true) || "Walk-in",
      region: text(body.region, 100, "Region", true) || "Local",
      sales_channel:
        text(body.sales_channel, 100, "Sales channel", true) || "Direct",
      items: [item],
    },
    undefined,
    newProduct,
  );
}

export async function remove(type, userId, key) {
  if (type === "products") {
    const referenced = await Order.exists({
      user_id: userId,
      "items.product_id": key,
    });
    if (referenced) {
      const res = await Product.updateOne(
        { _id: key, user_id: userId, archived: false },
        { $set: { archived: true } },
      );
      if (!res.matchedCount) throw new HttpError(404, "Record not found.");
      return;
    }
    const res = await Product.deleteOne({ _id: key, user_id: userId });
    if (!res.deletedCount) throw new HttpError(404, "Record not found.");
    return;
  }
  if (type === "orders") {
    const res = await Order.deleteOne({ _id: key, user_id: userId });
    if (!res.deletedCount) throw new HttpError(404, "Record not found.");
    return;
  }
  if (type === "expenses") {
    const res = await Expense.deleteOne({ _id: key, user_id: userId });
    if (!res.deletedCount) throw new HttpError(404, "Record not found.");
    return;
  }
  throw new HttpError(404, "Record type not found.");
}

export async function exportRows(type, userId, range) {
  const dateFilter = {};
  for (const [field, op] of [
    ["from", "$gte"],
    ["to", "$lte"],
  ]) {
    if (range[field]) {
      if (!date(range[field])) throw new HttpError(422, "Invalid export date.");
      dateFilter[op] = range[field];
    }
  }
  if (type === "expenses") {
    const filter = { user_id: userId };
    if (Object.keys(dateFilter).length) filter.expense_date = dateFilter;
    const docs = await Expense.find(filter)
      .sort({ expense_date: 1, _id: 1 })
      .lean();
    return docs.map((d) => ({
      expense_date: d.expense_date,
      expense_category: d.expense_category,
      expense_type: d.expense_type,
      amount: d.amount,
      description: d.description || "",
    }));
  }
  if (type === "products") {
    const docs = await Product.find({ user_id: userId, archived: false })
      .sort({ product_name: 1 })
      .lean();
    return docs.map(formatProduct);
  }
  const filter = { user_id: userId };
  if (Object.keys(dateFilter).length) filter.order_date = dateFilter;
  const orders = await Order.find(filter)
    .sort({ order_date: 1, _id: 1 })
    .lean();
  return orders.flatMap((order) =>
    (order.items || []).map((item) => ({
      order_ref: order.order_ref,
      order_date: order.order_date,
      customer_name: order.customer_name,
      region: order.region,
      sales_channel: order.sales_channel,
      sku: item.sku,
      product_name: item.product_name,
      category: item.category_name,
      quantity: item.quantity,
      unit_selling_price: item.unit_selling_price,
      unit_cost_price: item.unit_cost_price,
      discount_percentage: item.discount_percentage,
    })),
  );
}
