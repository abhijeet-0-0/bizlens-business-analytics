import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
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
import { HttpError, number, send, text } from "../middleware/http.js";
import { profile, issue, cookieOptions } from "../middleware/session.js";
import { thresholds, thresholdLabels } from "../services/decisions.js";

export function checkPassword(value) {
  if (
    typeof value !== "string" ||
    value.length < 10 ||
    Buffer.byteLength(value) > 72
  )
    throw new HttpError(
      422,
      "Password must contain at least 10 characters and at most 72 bytes.",
    );
}

export async function register(req, res) {
  const { email, password, full_name, business_name } = req.body;
  checkPassword(password);
  const name = text(full_name, 120, "Full name");
  const business = text(business_name, 160, "Business name");
  if (email.toLowerCase().endsWith("@bizlens.invalid"))
    throw new HttpError(409, "This email is reserved.");
  const user = await User.create({
    full_name: name,
    email: email.toLowerCase(),
    password_hash: await bcrypt.hash(password, 12),
    business_name: business,
  });
  await issue(res, user);
  send(res, profile(user), 201);
}

const dummyHash = bcrypt.hash("unused-dummy-hash", 12);

export async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).lean();
  const valid = await bcrypt.compare(
    password,
    user && !user.is_demo ? user.password_hash : await dummyHash,
  );
  if (!user || user.is_demo || !valid)
    throw new HttpError(401, "Email or password is incorrect.");
  await issue(res, user);
  send(res, profile(user));
}

export async function demo(req, res) {
  const user = await User.create({
    full_name: "Evaluator",
    email: `demo-${randomUUID()}@bizlens.invalid`,
    password_hash: await dummyHash,
    business_name: "Demo workspace",
    is_demo: true,
  });
  await issue(res, user);
  send(res, profile(user));
}

export async function resetDemo(req, res) {
  if (!req.user.is_demo) {
    throw new HttpError(403, "Only demo workspaces can be reset here.");
  }
  const userId = req.user.id;
  await Promise.all([
    Order.deleteMany({ user_id: userId }),
    Product.deleteMany({ user_id: userId }),
    Category.deleteMany({ user_id: userId }),
    Expense.deleteMany({ user_id: userId }),
    Simulation.deleteMany({ user_id: userId }),
    UploadHistory.deleteMany({ user_id: userId }),
    Report.deleteMany({ user_id: userId }),
  ]);
  send(res, { reset: true });
}

export async function logout(req, res) {
  await Session.deleteOne({ _id: req.sessionId, user_id: req.user.id });
  res.clearCookie("bizlens_session", cookieOptions());
  send(res, { signedOut: true });
}

export async function settings(user) {
  const doc = await User.findById(user.id ?? user._id).lean();
  const source = doc || user;
  return {
    ...profile(source),
    theme: source.theme || "light",
    notifications: { insights: source.notifications?.insights !== false },
    thresholds: { ...thresholds, ...(source.thresholds || {}) },
  };
}

export async function saveSettings(req, res) {
  const user = req.user;
  const body = req.body;
  const fullName = text(body.full_name, 120, "Full name");
  const business = text(body.business_name, 160, "Business name");
  const category = text(body.business_category, 100, "Business category", true);
  if (!["INR", "USD", "EUR", "GBP", "AED"].includes(body.currency))
    throw new HttpError(422, "Choose a supported currency.");
  if (!["dark", "light"].includes(body.theme))
    throw new HttpError(422, "Choose a valid theme.");
  const rules = Object.fromEntries(
    Object.entries(thresholdLabels).map(([key, label]) => [
      key,
      number(
        body.thresholds?.[key] ?? thresholds[key],
        0,
        key === "productGrowth" ? 1000 : 100,
        label,
      ),
    ]),
  );
  const updated = await User.findByIdAndUpdate(
    user.id,
    {
      full_name: fullName,
      business_name: business,
      business_category: category,
      currency: body.currency,
      theme: body.theme,
      notifications: { insights: body.notifications?.insights !== false },
      thresholds: rules,
    },
    { new: true },
  ).lean();
  send(res, await settings(updated));
}

export async function changePassword(req, res) {
  if (req.user.is_demo)
    throw new HttpError(403, "Guest workspaces use a temporary session.");
  const { current_password, new_password } = req.body;
  checkPassword(new_password);
  const current = await User.findById(req.user.id).lean();
  if (
    typeof current_password !== "string" ||
    Buffer.byteLength(current_password) > 72 ||
    !(await bcrypt.compare(current_password, current.password_hash))
  )
    throw new HttpError(422, "Current password is incorrect.");
  const hash = await bcrypt.hash(new_password, 12);
  const updated = await User.findOneAndUpdate(
    { _id: req.user.id, token_version: req.user.token_version },
    { $set: { password_hash: hash }, $inc: { token_version: 1 } },
    { new: true },
  );
  if (!updated)
    throw new HttpError(409, "Password already changed. Sign in again.");
  await Session.deleteMany({ user_id: req.user.id });
  res.clearCookie("bizlens_session", cookieOptions());
  send(res, { signedOut: true });
}
