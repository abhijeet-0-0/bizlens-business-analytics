import { readFileSync } from "node:fs";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import swagger from "swagger-ui-express";
import api from "./routes/api.js";
import { fail, HttpError } from "./middleware/http.js";

export function createApp() {
  if ((process.env.JWT_SECRET || "").length < 32)
    throw new Error("Provide a JWT_SECRET of at least 32 characters.");
  const app = express();
  const origins = (process.env.APP_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((value) => value.trim());
  if (process.env.TRUST_PROXY)
    app.set("trust proxy", Number(process.env.TRUST_PROXY));
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(null, !origin || origins.includes(origin)),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "150kb" }), cookieParser());
  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    const origin = req.get("origin");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      origin &&
      !origins.includes(origin)
    )
      throw new HttpError(403, "Request origin is not allowed.");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      !req.body &&
      !req.is("multipart/form-data")
    )
      req.body = {};
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60 * 1000,
      limit: 330,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      skip: (req) => req.path === "/health",
      message: {
        error: { message: "Request limit reached. Try again in a minute." },
      },
    }),
  );
  const spec = JSON.parse(
    readFileSync(new URL("../docs/openapi.json", import.meta.url), "utf8"),
  );
  app.get("/openapi.json", (req, res) => res.json(spec));
  app.use(
    "/docs",
    helmet.contentSecurityPolicy({
      directives: {
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https://validator.swagger.io"],
      },
    }),
    swagger.serve,
    swagger.setup(spec, { swaggerOptions: { validatorUrl: null } }),
  );
  app.use("/api", api);
  app.use((req, res, next) => next(new HttpError(404, "Endpoint not found.")));
  app.use(fail);
  return app;
}
