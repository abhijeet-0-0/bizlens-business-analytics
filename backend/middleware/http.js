import { validationResult } from "express-validator";
import { mongoose } from "../config/db.js";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const send = (res, data, status = 200) =>
  res.status(status).json({ data });

export function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty())
    return res.status(422).json({
      error: { message: errors.array()[0].msg, details: errors.array() },
    });
  next();
}

export function fail(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error?.code === 11000) {
    return res
      .status(409)
      .json({ error: { message: "That record already exists." } });
  }
  if (error?.name === "CastError") {
    return res
      .status(404)
      .json({ error: { message: "Record not found." } });
  }
  if (error?.name === "ValidationError") {
    const first = Object.values(error.errors || {})[0];
    return res.status(422).json({
      error: { message: first?.message || "Invalid input values." },
    });
  }
  const codes = { LIMIT_FILE_SIZE: 413 };
  const status =
    codes[error.code] ||
    error.status ||
    (error.name === "MulterError" ? 422 : 500);
  if (status >= 500) console.error(error);
  const messages = {
    LIMIT_FILE_SIZE: "Upload must be 5 MB or smaller.",
  };
  res.status(status).json({
    error: {
      message:
        messages[error.code] ||
        (status >= 500
          ? "The server could not complete this request."
          : error.message),
    },
  });
}

export function page(params) {
  const number = Math.max(1, Math.min(100000, parseInt(params.page, 10) || 1));
  const limit = Math.max(1, Math.min(100, parseInt(params.limit, 10) || 15));
  return { number, limit, offset: (number - 1) * limit };
}

export function date(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value >= "1900-01-01" &&
    value <= "9999-12-31" &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

export function text(value, max, field, optional = false) {
  if (optional && (value == null || value === "")) return "";
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new HttpError(
      422,
      `${field} must be text between 1 and ${max} characters.`,
    );
  return value.trim();
}

export function number(value, min, max, field, integer = false) {
  if (
    !["number", "string"].includes(typeof value) ||
    String(value).trim() === "" ||
    !Number.isFinite(Number(value)) ||
    Number(value) < min ||
    Number(value) > max ||
    (integer && !Number.isInteger(Number(value)))
  ) {
    throw new HttpError(
      422,
      `${field} must be ${integer ? "a whole number" : "a number"} from ${min} to ${max}.`,
    );
  }
  return Number(value);
}

export const money = (value, field) =>
  Math.round(number(value, 0, 1e10, field) * 100) / 100;

export function id(value) {
  const key = String(value ?? "").trim();
  if (!mongoose.isValidObjectId(key)) {
    throw new HttpError(422, "Invalid record ID.");
  }
  return key;
}

export const decode = (value, fallback = {}) =>
  typeof value === "string" ? JSON.parse(value) : (value ?? fallback);

export function lookupKey(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase();
}
