import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../models.js";
import {
  asyncHandler,
  avatarDataUrlSchema,
  formatIndiaDate,
  verificationDetailsSchema,
} from "../lib.js";
import { authCookie, authLimiter, optionalUser, requireUser } from "../middleware.js";
import { config } from "../config.js";

const router = Router();
const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(72)
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password is too long."),
});
const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(2).max(100),
  role: z.enum(["renter", "owner"]).default("renter"),
});
function setSessionCookie(res, userId) {
  const token = jwt.sign({}, config.JWT_SECRET, { subject: userId, expiresIn: "7d" });
  res.cookie(authCookie, token, {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function getVerificationPayload(verification) {
  return {
    legalName: verification?.legalName || "",
    phone: verification?.phone || "",
    licenseNumber: verification?.licenseNumber || "",
    licenseExpiry: verification?.licenseExpiry || "",
    status: verification?.status || "not_submitted",
    submittedAt: verification?.submittedAt || null,
    reviewedAt: verification?.reviewedAt || null,
    reviewNote: verification?.reviewNote || "",
  };
}

router.post("/register", authLimiter, asyncHandler(async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a name, valid email, and password (10–72 characters)." });
  const { name, email, password, role } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);
  let user;
  try {
    user = await User.create({ name, email: email.toLowerCase(), passwordHash, role });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: "An account with that email already exists." });
    throw error;
  }
  setSessionCookie(res, user.id);
  return res.status(201).json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatarUrl,
      verificationStatus: user.verification.status,
    },
  });
}));

router.post("/login", authLimiter, asyncHandler(async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a valid email and password." });
  const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select("+passwordHash");
  const valid = user && await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: "Email or password is incorrect." });
  setSessionCookie(res, user.id);
  return res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatarUrl,
      verificationStatus: user.verification?.status || "not_submitted",
    },
  });
}));

router.get("/me", optionalUser, (req, res) => {
  const user = req.user
    ? {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      avatarUrl: req.user.avatarUrl,
      verificationStatus: req.user.verification?.status || "not_submitted",
    }
    : null;
  res.json({ user });
});

router.patch("/profile", requireUser, asyncHandler(async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(100),
    avatarUrl: z.union([
      z.literal(""),
      z.string().url().max(2048).refine((value) => value.startsWith("https://"), "Avatar URLs must use HTTPS."),
      avatarDataUrlSchema,
    ]),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a valid name and a valid image." });
  const user = await User.findByIdAndUpdate(req.user._id, { $set: parsed.data }, { new: true });
  return res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatarUrl,
      verificationStatus: user.verification?.status || "not_submitted",
    },
  });
}));

router.get("/verification", requireUser, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("verification");
  return res.json({ verification: getVerificationPayload(user.verification) });
}));

router.patch("/verification", requireUser, asyncHandler(async (req, res) => {
  const parsed = verificationDetailsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Enter your legal name, a valid mobile number, licence number, and expiry date." });
  }
  if (parsed.data.licenseExpiry <= formatIndiaDate(new Date())) {
    return res.status(400).json({ error: "Your driving licence must not be expired." });
  }

  const user = await User.findById(req.user._id);
  if (user.verification?.status === "pending") {
    return res.status(409).json({ error: "Your verification is already waiting for review." });
  }
  user.verification = {
    ...parsed.data,
    status: "pending",
    submittedAt: new Date(),
    reviewedAt: undefined,
    reviewNote: "",
  };
  await user.save();
  return res.json({ verification: getVerificationPayload(user.verification) });
}));

router.delete("/verification", requireUser, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  user.verification = {};
  await user.save();
  return res.json({ verification: getVerificationPayload(user.verification) });
}));

router.get("/verification/review-queue", requireUser, asyncHandler(async (req, res) => {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Administrator access is required." });
  const users = await User.find({ "verification.status": "pending" })
    .select("name email verification.legalName verification.phone verification.licenseNumber verification.licenseExpiry verification.submittedAt")
    .sort({ "verification.submittedAt": 1 })
    .lean();
  return res.json({
    requests: users.map((user) => ({
      userId: String(user._id),
      name: user.name,
      email: user.email,
      legalName: user.verification.legalName,
      phone: user.verification.phone,
      licenseNumber: user.verification.licenseNumber,
      licenseExpiry: user.verification.licenseExpiry,
      submittedAt: user.verification.submittedAt,
    })),
  });
}));

router.post("/verification/:userId/review", requireUser, asyncHandler(async (req, res) => {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Administrator access is required." });
  if (!/^[a-f\d]{24}$/i.test(req.params.userId)) {
    return res.status(400).json({ error: "Invalid user ID." });
  }
  const parsed = z.object({
    decision: z.enum(["approved", "rejected"]),
    note: z.string().trim().max(500).optional().default(""),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose an approval decision and a note of 500 characters or fewer." });

  const user = await User.findOneAndUpdate(
    { _id: req.params.userId, "verification.status": "pending" },
    {
      $set: {
        "verification.status": parsed.data.decision,
        "verification.reviewedAt": new Date(),
        "verification.reviewNote": parsed.data.note,
      },
    },
    { new: true, runValidators: true }
  ).select("_id");
  if (!user) return res.status(409).json({ error: "This verification request is no longer pending." });
  return res.json({ message: "Verification review saved." });
}));

router.post("/password", requireUser, asyncHandler(async (req, res) => {
  const parsed = z.object({
    currentPassword: z.string().min(1).max(72),
    newPassword: z.string().min(10).max(72)
      .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password is too long."),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter your current password and a new password of 10–72 characters." });
  const user = await User.findById(req.user._id).select("+passwordHash");
  if (!await bcrypt.compare(parsed.data.currentPassword, user.passwordHash)) {
    return res.status(400).json({ error: "Your current password is incorrect." });
  }
  user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await user.save();
  return res.json({ message: "Password updated." });
}));

router.post("/logout", (req, res) => {
  res.clearCookie(authCookie, {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
  });
  res.status(204).end();
});

export default router;
