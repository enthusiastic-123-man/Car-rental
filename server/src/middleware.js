import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { User } from "./models.js";
import { config } from "./config.js";
import { asyncHandler } from "./lib.js";

export const authCookie = "ew_session";

function isAllowedOrigin(origin) {
  if (origin === config.FRONTEND_ORIGIN) return true;
  if (config.NODE_ENV !== "development") return false;
  try {
    const requestOrigin = new URL(origin);
    const configuredOrigin = new URL(config.FRONTEND_ORIGIN);
    const loopbackHosts = new Set(["localhost", "127.0.0.1"]);
    return requestOrigin.protocol === configuredOrigin.protocol
      && requestOrigin.port === configuredOrigin.port
      && loopbackHosts.has(requestOrigin.hostname)
      && loopbackHosts.has(configuredOrigin.hostname);
  } catch {
    return false;
  }
}

export function requireSameOrigin(req, res, next) {
  const origin = req.get("origin");
  if (!origin || !isAllowedOrigin(origin)) {
    return res.status(403).json({ error: "Request origin is not allowed." });
  }
  return next();
}

export const requireUser = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[authCookie];
  if (!token) return res.status(401).json({ error: "Sign in to continue." });
  try {
    const { sub } = jwt.verify(token, config.JWT_SECRET);
    const user = await User.findById(sub).select("name email role avatarUrl verification.status");
    if (!user) return res.status(401).json({ error: "Your session is no longer valid." });
    req.user = user;
    return next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Your session has expired. Please sign in again." });
    }
    throw error;
  }
});

export const optionalUser = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[authCookie];
  if (!token) return next();
  try {
    const { sub } = jwt.verify(token, config.JWT_SECRET);
    req.user = await User.findById(sub).select("name email role avatarUrl verification.status");
  } catch (error) {
    if (error.name !== "JsonWebTokenError" && error.name !== "TokenExpiredError") throw error;
    res.clearCookie(authCookie, {
      httpOnly: true,
      secure: config.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
    });
  }
  return next();
});

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to do that." });
    }
    return next();
  };
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Try again in 15 minutes." },
});
