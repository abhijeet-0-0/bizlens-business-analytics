import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { createApp } from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import {
  Category,
  Expense,
  Order,
  Product,
  Report,
  Session,
  Simulation,
  UploadHistory,
  User,
} from "../models/schemas.js";

const integration = process.env.RUN_DB_TESTS === "1";
const suffix = randomUUID().slice(0, 12);
const password = "example-test-passphrase";
const missing = (tag) => tag + "-" + suffix + "@example.com";
let app, a, b, productId, orderId, scenarioId, fixtureUserIds = [];

before(async () => {
  if (!integration) return;
  const testUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/bizlens_test";
  if (!testUri.includes("_test"))
    throw new Error("Use a dedicated MongoDB database with a _test suffix.");
  await connectDB(testUri);
  app = createApp();
  a = request.agent(app);
  b = request.agent(app);
});

after(async () => {
  if (integration && fixtureUserIds.length) {
    await Promise.all([
      Order.deleteMany({ user_id: { $in: fixtureUserIds } }),
      Product.deleteMany({ user_id: { $in: fixtureUserIds } }),
      Category.deleteMany({ user_id: { $in: fixtureUserIds } }),
      Expense.deleteMany({ user_id: { $in: fixtureUserIds } }),
      Simulation.deleteMany({ user_id: { $in: fixtureUserIds } }),
      Report.deleteMany({ user_id: { $in: fixtureUserIds } }),
      UploadHistory.deleteMany({ user_id: { $in: fixtureUserIds } }),
      Session.deleteMany({ user_id: { $in: fixtureUserIds } }),
      User.deleteMany({ _id: { $in: fixtureUserIds } }),
    ]);
  }
  await disconnectDB();
});

const headers =
  "order_ref,order_date,customer_name,region,sales_channel,sku,product_name,category,quantity,unit_selling_price,unit_cost_price,discount_percentage";
const csv = [
  headers,
  "imports-1,2025-02-01,Example,Local,Retail,X2,Desk mat,Home,3,50,25,0",
  "imports-1,2025-02-01,Example,Local,Retail,X2,Desk mat,Home,3,50,25,0",
  "imports-2,2025-02-02,Example,Local,Retail,X3,Notebook,Stationery,-1,50,25,0",
  "imports-3,2025-02-02,,Local,Retail,X4,Pen,Stationery,2,50,25,0",
].join("\n");

test("MongoDB-backed MERN API workflow", { skip: !integration }, async (t) => {
  await t.test(
    "health, registration, signed cookies, tenant creation and login errors",
    async () => {
      await request(app).get("/api/health").expect(200);
      await request(app).get("/api/products").expect(401);
      await request(app).get("/docs/").expect(200);
      const spec = (await request(app).get("/openapi.json").expect(200)).body;
      assert.ok(spec.paths["/simulations/calculate"].post);

      const account = {
        email: missing("a"),
        password,
        full_name: "Test analyst",
        business_name: "Tenant A",
      };
      const registered = await a
        .post("/api/auth/register")
        .send(account)
        .expect(201);
      fixtureUserIds.push(registered.body.data.id);
      assert.match(registered.headers["set-cookie"][0], /HttpOnly/i);
      assert.ok(!("password_hash" in registered.body.data));

      await request(app).post("/api/auth/register").send(account).expect(409);
      const regB = await b
        .post("/api/auth/register")
        .send({ ...account, email: missing("b"), business_name: "Tenant B" })
        .expect(201);
      fixtureUserIds.push(regB.body.data.id);

      await request(app)
        .post("/api/auth/login")
        .send({ email: missing("a"), password: "incorrect" })
        .expect(401);
      await a.get("/api/auth/me").expect(200);
      await a.get("/api/market/status").expect(200);
      await a
        .post("/api/products")
        .set("Origin", "https://untrusted.example")
        .send({})
        .expect(403);
    },
  );

  await t.test(
    "product CRUD, historical line costs, ownership, analytics and expense calculations",
    async () => {
      const product = {
        sku: "X1",
        product_name: "Steel cup",
        category: "Home",
        selling_price: 100,
        cost_price: 40,
      };
      productId = (await a.post("/api/products").send(product).expect(201)).body
        .data.id;
      await a
        .get("/api/products")
        .query({ q: "steel", limit: 1 })
        .expect(200)
        .expect((res) => assert.equal(res.body.data.total, 1));
      await b.get("/api/products/" + productId).expect(404);
      await b
        .put("/api/products/" + productId)
        .send(product)
        .expect(404);

      const order = {
        order_ref: "manual-1",
        order_date: "2025-01-12",
        customer_name: "Test customer",
        sales_channel: "Retail",
        region: "Local",
        items: [
          {
            product_id: productId,
            quantity: 2,
            unit_selling_price: 100,
            unit_cost_price: 40,
            discount_percentage: 10,
          },
        ],
      };
      await b.post("/api/orders").send(order).expect(422);
      orderId = (await a.post("/api/orders").send(order).expect(201)).body.data
        .id;
      await b.delete("/api/orders/" + orderId).expect(404);
      await a
        .put("/api/orders/" + orderId)
        .send({ ...order, items: [{ ...order.items[0], quantity: 3 }] })
        .expect(200);
      await a
        .put("/api/orders/" + orderId)
        .send(order)
        .expect(200);
      await a
        .put("/api/products/" + productId)
        .send({ ...product, selling_price: 250, cost_price: 220 })
        .expect(200);

      const expense = (
        await a
          .post("/api/expenses")
          .send({
            expense_date: "2025-01-12",
            expense_category: "Rent",
            expense_type: "fixed",
            amount: 25,
          })
          .expect(201)
      ).body.data;
      await b.delete("/api/expenses/" + expense.id).expect(404);
      await a
        .put("/api/expenses/" + expense.id)
        .send({ ...expense, amount: 20 })
        .expect(200);

      const filters = { from: "2025-01-01", to: "2025-01-31" };
      const overview = (
        await a.get("/api/analytics/overview").query(filters).expect(200)
      ).body.data.current;
      assert.deepEqual(
        [
          overview.revenue,
          overview.cogs,
          overview.gross,
          overview.profit,
          overview.breakEven,
        ],
        [180, 80, 100, 80, 1],
      );

      await a.delete("/api/products/" + productId).expect(204);
      await a
        .get("/api/orders/" + orderId)
        .expect(200)
        .expect((res) => assert.equal(res.body.data.revenue, 180));
    },
  );

  await t.test(
    "file previews, partial import, duplicate prevention and exports",
    async () => {
      await a
        .post("/api/upload/preview")
        .attach("file", Buffer.from("abc"), "test.exe")
        .expect(422);
      await a
        .post("/api/upload/preview")
        .attach("file", Buffer.from(csv), "sales.csv")
        .expect(200)
        .expect((res) => {
          assert.equal(res.body.data.accepted, 1);
          assert.equal(res.body.data.rejected.length, 3);
        });
      await a
        .post("/api/upload/import")
        .attach("file", Buffer.from(csv), "sales.csv")
        .expect(201)
        .expect((res) => assert.equal(res.body.data.status, "partial"));
      await a
        .post("/api/upload/import")
        .attach("file", Buffer.from(csv), "sales.csv")
        .expect(201)
        .expect((res) => assert.equal(res.body.data.accepted, 0));
      await a
        .get("/api/upload/history")
        .expect(200)
        .expect((res) => assert.equal(res.body.data.length, 2));
      await a
        .get("/api/export")
        .query({ format: "csv", type: "sales" })
        .expect("Content-Type", /text\/csv/)
        .expect(200)
        .expect((res) => assert.match(res.text, /imports-1/));
    },
  );

  await t.test(
    "settings, simulation ownership, report exports and demo reset",
    async () => {
      const settings = (await a.get("/api/settings").expect(200)).body.data;
      await a
        .put("/api/settings")
        .send({ ...settings, theme: "dark" })
        .expect(200);
      const options = { from: "2025-01-01", to: "2025-01-31" };
      const baseline = (
        await a.get("/api/simulations/baseline").query(options).expect(200)
      ).body.data;
      const scenario = {
        name: "Test scenario",
        filters: options,
        parameters: { ...baseline.defaults, price: 125 },
      };
      await a
        .post("/api/simulations/calculate")
        .send(scenario)
        .expect(200)
        .expect((res) => assert.equal(res.body.data.base.revenue, 250));
      scenarioId = (await a.post("/api/simulations").send(scenario).expect(201))
        .body.data.id;
      await b.get("/api/simulations/" + scenarioId).expect(404);
      await a
        .get("/api/simulations/" + scenarioId + "/export")
        .query({ format: "pdf" })
        .expect("Content-Type", /application\/pdf/)
        .expect(200);
      const report = (
        await a
          .post("/api/reports/generate")
          .send({ type: "scenario", simulationId: scenarioId, save: true })
          .expect(200)
      ).body.data;
      await b.get("/api/reports/" + report.id).expect(404);
      await a.delete("/api/simulations/" + scenarioId).expect(204);
      await a.delete("/api/orders/" + orderId).expect(204);

      const demo = request.agent(app);
      const demoProfile = (await demo.post("/api/auth/demo").expect(200)).body
        .data;
      fixtureUserIds.push(demoProfile.id);
      const prod = (
        await demo
          .post("/api/products")
          .send({
            product_name: "Demo drill",
            sku: "DRILL-1",
            category: "Power tools",
            unit_selling_price: 50,
            unit_cost_price: 30,
          })
          .expect(201)
      ).body.data;
      await demo
        .get("/api/analytics/product-catalog")
        .expect(200)
        .expect((res) => assert.equal(res.body.data.products.length, 1));
      await demo.post("/api/auth/demo/reset").expect(200);
      await demo
        .get("/api/analytics/product-catalog")
        .expect(200)
        .expect((res) => assert.equal(res.body.data.products.length, 0));
      assert.ok(prod.id);
    },
  );
});
