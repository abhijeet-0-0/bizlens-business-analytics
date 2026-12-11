import { test } from "node:test";
import assert from "node:assert/strict";
import { forecast, projection } from "../services/decisions.js";
import { growth, ratio, previous } from "../services/analytics.js";
import { expenseInput, saleInput } from "../models/records.js";
import { marketStatus } from "../services/research.js";

const parameters = {
  price: 100,
  discount: 10,
  volume: 100,
  cost: 50,
  fixed: 600,
  variable: 5,
  marketing: 100,
  demand: 0,
};

test("scenario computes revenue, gross and net profit, and break-even without double-counting", () => {
  const result = projection(parameters);
  assert.equal(result.revenue, 9000);
  assert.equal(result.cogs, 5000);
  assert.equal(result.gross, 4000);
  assert.equal(result.profit, 2800);
  assert.equal(result.breakEven, 20);
});

test("scenario demand is independent of price and unavailable break-even returns null", () => {
  assert.equal(projection({ ...parameters, price: 30 }).units, 100);
  assert.equal(projection({ ...parameters, price: 30 }).breakEven, null);
  assert.equal(projection({ ...parameters, demand: 20 }).units, 120);
  assert.equal(projection({ ...parameters, volume: 0 }).margin, null);
  assert.throws(
    () => projection({ ...parameters, volume: -1 }),
    /Sales volume/,
  );
});

test("comparison and ratios handle zero baselines", () => {
  assert.equal(ratio(1, 0), null);
  assert.equal(growth(105, 100), 5);
  assert.equal(growth(105, 0), null);
  assert.throws(
    () =>
      previous(
        { previousFrom: "2024-10-10", previousTo: "2024-11-10" },
        { compareTo: "2023-10-11" },
      ),
    /comparison/,
  );
});

test("moving average, linear regression and historical growth use monthly history", () => {
  const history = [10, 20, 40, 80].map((revenue, index) => ({
    label: "2025-0" + (index + 1),
    revenue,
  }));
  assert.equal(forecast(history, "growth", 1).estimated[0].forecast, 160);
  assert.equal(forecast(history, "linear", 1).estimated[0].forecast, 95);
  assert.equal(forecast(history, "moving", 1).estimated[0].forecast, 46.67);
  assert.equal(forecast(history, "growth", 2).mae, 0);
  assert.equal(forecast(history.slice(0, 2), "moving", 4).estimated.length, 0);
});

test("sales and expense validation reject invalid dates and financial values", () => {
  const validSale = {
    order_ref: "ORD-101",
    order_date: "2026-02-15",
    customer_name: "Walk-in",
    region: "Local",
    sales_channel: "Retail",
    sku: "HW-001",
    product_name: "Cordless drill",
    category: "Power tools",
    quantity: 2,
    unit_selling_price: 120,
    unit_cost_price: 75,
    discount_percentage: 5,
  };
  assert.equal(saleInput(validSale).quantity, 2);
  assert.throws(
    () => saleInput({ ...validSale, order_date: "2026-02-30" }),
    /Order date/,
  );
  assert.throws(() => saleInput({ ...validSale, quantity: -1 }), /Quantity/);
  assert.throws(
    () => saleInput({ ...validSale, discount_percentage: 101 }),
    /Discount/,
  );
  assert.throws(
    () =>
      expenseInput({
        expense_date: "2026-05-01",
        expense_category: "Rent",
        expense_type: "fixed",
        amount: -1,
      }),
    /Amount/,
  );
});

test("market status exposes starting year and real-time feed descriptors", () => {
  const status = marketStatus();
  assert.ok(status.dataFromYear >= 2024);
  assert.ok(status.feeds.some((f) => f.id === "fred" && f.active));
  assert.ok(status.feeds.some((f) => f.id === "wikimedia" && f.active));
});
