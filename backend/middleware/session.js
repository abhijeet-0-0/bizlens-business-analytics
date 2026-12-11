import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { Session, User } from "../models/schemas.js";
import { HttpError } from "./http.js";

const duration = 8 * 60 * 60;

export const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api",
});

export async function issue(res, user) {
  const sessionId = crypto.randomUUID();
  const userId = user._id ?? user.id;
  await Session.deleteMany({ expires_at: { $lte: new Date() } });
  await Session.create({
    _id: sessionId,
    user_id: userId,
    expires_at: new Date(Date.now() + duration * 1000),
  });
  const token = jwt.sign(
    { sid: sessionId, version: user.token_version },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      subject: String(userId),
      issuer: "bizlens",
      expiresIn: duration,
    },
  );
  res.cookie("bizlens_session", token, {
    ...cookieOptions(),
    maxAge: duration * 1000,
  });
}

export async function session(req, res, next) {
  let claims;
  try {
    claims = jwt.verify(req.cookies.bizlens_session, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "bizlens",
    });
  } catch {
    throw new HttpError(401, "Sign in to continue.");
  }
  const active = await Session.findOne({
    _id: claims.sid,
    user_id: claims.sub,
    expires_at: { $gt: new Date() },
  }).lean();
  if (!active) throw new HttpError(401, "Your session expired. Sign in again.");
  const user = await User.findById(claims.sub).lean();
  if (
    !user ||
    user.token_version !== claims.version ||
    (user.is_demo && user.email === "demo@bizlens.invalid")
  ) {
    throw new HttpError(401, "Your session expired. Sign in again.");
  }
  user.id = String(user._id);
  req.user = user;
  req.sessionId = claims.sid;
  next();
}

export const profile = (user) => ({
  id: String(user.id ?? user._id),
  full_name: user.full_name,
  email: user.email,
  business_name: user.business_name,
  business_category: user.business_category || "",
  currency: user.currency || "INR",
  is_demo: Boolean(user.is_demo),
});
