import { Router } from "express";
import { body } from "express-validator";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { isConnected } from "../config/db.js";
import { Report, Simulation, UploadHistory } from "../models/schemas.js";
import * as accounts from "../controllers/accounts.js";
import * as records from "../models/records.js";
import {
  HttpError,
  id,
  number,
  page,
  send,
  text,
  validate,
} from "../middleware/http.js";
import { profile, session } from "../middleware/session.js";
import {
  analytics,
  filterOptions,
  forecastHistory,
} from "../services/analytics.js";
import {
  forecast,
  insights,
  scenarioBaseline,
  simulate,
} from "../services/decisions.js";
import { commitImport, previewImport } from "../services/imports.js";
import {
  evaluateProduct,
  findTopics,
  industryMarket,
  industrySignals,
  marketStatus,
  productInterest,
} from "../services/research.js";
import {
  buildReport,
  download,
  reportTypes,
  simulationReport,
} from "../services/reports.js";

const api = Router();

const credentials = [
  body("email")
    .isString()
    .bail()
    .trim()
    .isLength({ max: 254 })
    .isEmail()
    .withMessage("Enter a valid email address."),
  body("password")
    .isString()
    .bail()
    .isLength({ min: 1, max: 72 })
    .withMessage("Enter a valid password."),
  validate,
];

const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 35,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: { message: "Too many sign-in attempts. Try again later." },
  },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 1,
    fileSize: 5 * 1024 * 1024,
    fields: 5,
    fieldSize: 12000,
    parts: 8,
  },
}).single("file");

api.get("/health", async (req, res) => {
  if (isConnected()) {
    return send(res, { status: "ok", database: "mongodb" });
  }
  res.status(503).json({ error: { message: "Database is unavailable." } });
});

api.post("/auth/register", authLimit, ...credentials, accounts.register);
api.post("/auth/login", authLimit, ...credentials, accounts.login);
api.post("/auth/demo", authLimit, accounts.demo);

api.use(session);

api.get("/auth/me", (req, res) => send(res, profile(req.user)));
api.post("/auth/logout", accounts.logout);
api.post("/auth/demo/reset", accounts.resetDemo);
api.get("/settings", async (req, res) =>
  send(res, await accounts.settings(req.user)),
);
api.put("/settings", accounts.saveSettings);
api.put("/settings/password", accounts.changePassword);

api.post("/orders/manual", async (req, res) =>
  send(res, await records.saveManualSale(req.user.id, req.body), 201),
);

const recordWriters = {
  products: records.saveProduct,
  orders: records.saveOrder,
  expenses: records.saveExpense,
};

for (const [type, save] of Object.entries(recordWriters)) {
  api.get("/" + type, async (req, res) =>
    send(res, await records.list(type, req.user.id, req.query)),
  );
  api.get("/" + type + "/:id", async (req, res) =>
    send(res, await records.get(type, req.user.id, id(req.params.id))),
  );
  api.post("/" + type, async (req, res) =>
    send(res, await save(req.user.id, req.body), 201),
  );
  api.put("/" + type + "/:id", async (req, res) =>
    send(res, await save(req.user.id, req.body, id(req.params.id))),
  );
  api.delete("/" + type + "/:id", async (req, res) => {
    await records.remove(type, req.user.id, id(req.params.id));
    res.sendStatus(204);
  });
}

api.get("/analytics/options", async (req, res) =>
  send(res, await filterOptions(req.user.id)),
);

for (const type of [
  "overview",
  "sales",
  "products",
  "product-catalog",
  "product-detail",
  "profitability",
  "categories",
  "regions",
]) {
  api.get("/analytics/" + type, async (req, res) =>
    send(res, await analytics(type, req.user.id, req.query)),
  );
}

api.get("/analytics/forecast", async (req, res) => {
  const horizon = number(
    req.query.horizon ?? 6,
    1,
    18,
    "Forecast months",
    true,
  );
  const method = req.query.method || "moving";
  if (!["moving", "linear", "growth"].includes(method))
    throw new HttpError(422, "Choose a forecasting method.");
  send(
    res,
    forecast(await forecastHistory(req.user.id, req.query), method, horizon),
  );
});

api.get("/upload/history", async (req, res) => {
  const { limit, offset } = page(req.query);
  const rows = await UploadHistory.find({ user_id: req.user.id })
    .sort({ uploaded_at: -1, _id: -1 })
    .skip(offset)
    .limit(limit)
    .lean();
  send(
    res,
    rows.map((r) => ({ ...r, id: String(r._id) })),
  );
});

api.post("/upload/preview", upload, async (req, res) =>
  send(res, await previewImport(req.user.id, req.file, req.body)),
);
api.post("/upload/import", upload, async (req, res) =>
  send(res, await commitImport(req.user.id, req.file, req.body), 201),
);

api.get("/export", async (req, res) => {
  const type = req.query.type || "sales";
  if (!["sales", "expenses", "products"].includes(type))
    throw new HttpError(422, "Choose sales, expenses or products.");
  const rows = await records.exportRows(type, req.user.id, req.query);
  return download(
    res,
    { rows, title: "BizLens " + type },
    req.query.format || "csv",
    "bizlens-" + type,
    type === "sales"
      ? records.salesColumns
      : type === "expenses"
        ? records.expenseColumns
        : undefined,
  );
});

api.get("/market/status", (req, res) => send(res, marketStatus()));
api.get("/market/industry", async (req, res) =>
  send(res, await industryMarket(req.query.industry)),
);
api.get("/market/signals", async (req, res) =>
  send(res, await industrySignals(req.query.industry)),
);
api.get("/market/topics", async (req, res) =>
  send(res, await findTopics(req.query.q)),
);
api.get("/market/interest", async (req, res) =>
  send(res, await productInterest(req.query.topic)),
);
api.get("/market/evaluate", async (req, res) =>
  send(
    res,
    await evaluateProduct(
      req.query.industry || "hardware",
      req.query.topic,
      req.query.title,
    ),
  ),
);

api.get("/simulations/baseline", async (req, res) =>
  send(res, await scenarioBaseline(req.user.id, req.query)),
);
api.post("/simulations/calculate", async (req, res) =>
  send(res, await simulate(req.user.id, req.body)),
);
api.post("/simulations/export", async (req, res) =>
  download(
    res,
    simulationReport(
      "Scenario projection",
      await simulate(req.user.id, req.body),
      req.user.currency,
    ),
    req.query.format || "pdf",
    "bizlens-scenario",
  ),
);
api.get("/simulations", async (req, res) => {
  const { limit, offset } = page(req.query);
  const rows = await Simulation.find(
    { user_id: req.user.id },
    { simulation_name: 1, created_at: 1 },
  )
    .sort({ _id: -1 })
    .skip(offset)
    .limit(limit)
    .lean();
  send(
    res,
    rows.map((r) => ({
      id: String(r._id),
      simulation_name: r.simulation_name,
      created_at: r.created_at,
    })),
  );
});
api.post("/simulations", async (req, res) => {
  const name = text(req.body.name, 120, "Simulation name");
  const result = await simulate(req.user.id, req.body);
  const saved = await Simulation.create({
    user_id: req.user.id,
    simulation_name: name,
    baseline_data: result.baseline,
    scenario_parameters: result.parameters,
    projected_results: result,
  });
  send(res, { id: String(saved._id), simulation_name: name, result }, 201);
});

async function ownSimulation(userId, key) {
  const row = await Simulation.findOne({ _id: key, user_id: userId }).lean();
  if (!row) throw new HttpError(404, "Simulation not found.");
  return { ...row, id: String(row._id) };
}

api.get("/simulations/:id", async (req, res) =>
  send(res, await ownSimulation(req.user.id, id(req.params.id))),
);
api.get("/simulations/:id/export", async (req, res) => {
  const row = await ownSimulation(req.user.id, id(req.params.id));
  download(
    res,
    simulationReport(
      row.simulation_name,
      row.projected_results,
      req.user.currency,
    ),
    req.query.format || "pdf",
    "bizlens-scenario",
  );
});
api.delete("/simulations/:id", async (req, res) => {
  const result = await Simulation.deleteOne({
    _id: id(req.params.id),
    user_id: req.user.id,
  });
  if (!result.deletedCount) throw new HttpError(404, "Simulation not found.");
  res.sendStatus(204);
});

api.get("/insights", async (req, res) => {
  const config = await accounts.settings(req.user);
  return send(res, await insights(req.user.id, req.query, config.thresholds));
});

api.get("/reports", async (req, res) => {
  const { limit, offset } = page(req.query);
  const history = await Report.find(
    { user_id: req.user.id },
    { report_type: 1, created_at: 1 },
  )
    .sort({ _id: -1 })
    .skip(offset)
    .limit(limit)
    .lean();
  send(res, {
    types: reportTypes,
    history: history.map((h) => ({
      id: String(h._id),
      report_type: h.report_type,
      created_at: h.created_at,
    })),
  });
});

api.get("/reports/:id", async (req, res) => {
  const row = await Report.findOne({
    _id: id(req.params.id),
    user_id: req.user.id,
  }).lean();
  if (!row) throw new HttpError(404, "Report not found.");
  if (req.query.format)
    return download(
      res,
      row.report_data,
      req.query.format,
      "bizlens-report",
    );
  send(res, row.report_data);
});

api.post("/reports/generate", async (req, res) => {
  const { type, filters, simulationId, format, save } = req.body;
  if (!Object.hasOwn(reportTypes, type))
    throw new HttpError(422, "Choose a report type.");
  let report;
  if (type === "scenario") {
    const stored = await ownSimulation(req.user.id, id(simulationId));
    report = simulationReport(
      stored.simulation_name,
      stored.projected_results,
      req.user.currency,
    );
  } else report = await buildReport(req.user, type, filters || {});
  if (format) return download(res, report, format, "bizlens-" + type);
  if (save) {
    const stored = await Report.create({
      user_id: req.user.id,
      report_type: type,
      report_data: report,
    });
    report.id = String(stored._id);
  }
  send(res, report);
});

export default api;
