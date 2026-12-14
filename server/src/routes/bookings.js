import { Router } from "express";
import Razorpay from "razorpay";
import { z } from "zod";
import { Booking, Car, Reservation } from "../models.js";
import {
  asyncHandler,
  formatIndiaDate,
  getRentalAmountInPaise,
  getRentalWindow,
  verifyRazorpaySignature,
} from "../lib.js";
import { requireRole, requireUser } from "../middleware.js";
import { config } from "../config.js";

const router = Router();
const orderSchema = z.object({
  carId: z.string().regex(/^[\da-f]{24}$/i),
  rentalType: z.enum(["daily", "hourly"]).default("daily"),
  paymentMethod: z.enum(["razorpay", "upi_qr"]).default("razorpay"),
  pickupDate: z.string().optional(),
  returnDate: z.string().optional(),
  pickupAt: z.string().optional(),
  returnAt: z.string().optional(),
});
const upiReferenceSchema = z.object({
  reference: z.string().trim().regex(/^[\da-z]{6,30}$/i, "Enter a valid UPI transaction reference."),
});
const upiReviewSchema = z.object({
  decision: z.enum(["confirm", "reject"]),
});

function getRazorpay() {
  if (!config.RAZORPAY_KEY_ID || !config.RAZORPAY_KEY_SECRET) {
    throw Object.assign(new Error("Online payments are not configured yet."), { status: 503 });
  }
  return new Razorpay({ key_id: config.RAZORPAY_KEY_ID, key_secret: config.RAZORPAY_KEY_SECRET });
}

router.get("/host", requireUser, requireRole("owner", "admin"), asyncHandler(async (req, res) => {
  const carFilter = req.user.role === "admin" ? {} : { owner: req.user._id };
  const cars = await Car.find(carFilter).select("_id");
  const bookingQuery = Booking.find({ car: { $in: cars.map((car) => car._id) } })
    .populate("car")
    .populate("user", "name email")
    .sort({ createdAt: -1 })
    .limit(100);
  if (req.user.role !== "admin") {
    bookingQuery.select("-upiPaymentReference -upiReviewedBy -upiReviewedAt");
  }
  const bookings = cars.length ? await bookingQuery.lean() : [];
  res.json({ bookings });
}));

router.get("/", requireUser, asyncHandler(async (req, res) => {
  const bookings = await Booking.find({
    user: req.user._id,
    hiddenFromUserAt: { $exists: false },
  })
    .populate("car")
    .sort({ createdAt: -1 })
    .lean();
  res.json({
    bookings: bookings.map((booking) => ({
      ...booking,
      price: booking.amountInPaise / 100,
      priceCurrency: "INR",
    })),
  });
}));

router.post("/", requireUser, asyncHandler(async (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Select a car and valid rental dates." });
  const window = getRentalWindow(parsed.data);
  const car = await Car.findOne({ _id: parsed.data.carId, isAvailable: true }).lean();
  if (!car) return res.status(404).json({ error: "That car is not available." });
  if (car.owner && String(car.owner) === String(req.user._id)) {
    return res.status(400).json({ error: "You cannot book your own listing." });
  }

  const amountInPaise = getRentalAmountInPaise(car, window);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  const session = await Booking.startSession();
  let booking;
  try {
    await session.withTransaction(async () => {
      const lockedCar = await Car.findOneAndUpdate(
        { _id: car._id, isAvailable: true },
        { $inc: { availabilityRevision: 1 } },
        { new: true, session }
      );
      if (!lockedCar) {
        throw Object.assign(new Error("That car is no longer available."), { status: 409 });
      }

      const overlappingReservation = await Reservation.findOne({
        car: car._id,
        startsAt: { $lt: window.endsAt },
        endsAt: { $gt: window.startsAt },
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
      }).session(session);
      if (overlappingReservation) {
        throw Object.assign(new Error("That car is already booked for some of those times."), { status: 409 });
      }

      [booking] = await Booking.create([{
        user: req.user._id,
        car: car._id,
        rentalType: window.rentalType,
        paymentMethod: parsed.data.paymentMethod,
        pickupDate: window.pickupDate,
        returnDate: window.returnDate,
        pickupAt: window.startsAt,
        returnAt: window.endsAt,
        days: window.days,
        hours: window.hours,
        amountInPaise,
        paymentExpiresAt: expiresAt,
      }], { session });
      await Reservation.create([{
        car: car._id,
        startsAt: window.startsAt,
        endsAt: window.endsAt,
        booking: booking._id,
        expiresAt,
      }], { session });
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "That car has just been booked for some of those times." });
    }
    throw error;
  } finally {
    await session.endSession();
  }

  if (parsed.data.paymentMethod === "upi_qr") {
    return res.status(201).json({
      bookingId: booking.id,
      amount: amountInPaise,
      currency: "INR",
      paymentMethod: "upi_qr",
      rentalType: window.rentalType,
      days: window.days,
      hours: window.hours,
      pickupAt: window.startsAt,
      returnAt: window.endsAt,
      car: { brand: car.brand, model: car.model },
    });
  }

  try {
    const order = await getRazorpay().orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `ew_${booking.id}`,
      notes: { bookingId: booking.id, userId: req.user.id },
    });
    booking.razorpayOrderId = order.id;
    await booking.save();
    return res.status(201).json({
      bookingId: booking.id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: config.RAZORPAY_KEY_ID,
      rentalType: window.rentalType,
      days: window.days,
      hours: window.hours,
      pickupAt: window.startsAt,
      returnAt: window.endsAt,
      car: { brand: car.brand, model: car.model },
    });
  } catch (error) {
    await Booking.updateOne({ _id: booking._id }, { $set: { status: "payment_failed" } });
    await Reservation.deleteMany({ booking: booking._id });
    throw error;
  }
}));

router.post("/:id/verify-payment", requireUser, asyncHandler(async (req, res) => {
  const parsed = z.object({
    orderId: z.string().min(1).max(100),
    paymentId: z.string().min(1).max(100),
    signature: z.string().regex(/^[\da-f]{64}$/i),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Payment verification details are invalid." });
  const booking = await Booking.findOne({ _id: req.params.id, user: req.user._id });
  if (!booking || booking.razorpayOrderId !== parsed.data.orderId) {
    return res.status(404).json({ error: "Payment order not found." });
  }
  if (booking.status === "confirmed") return res.json({ status: "confirmed" });
  if (booking.status !== "pending_payment" || booking.paymentExpiresAt <= new Date()) {
    return res.status(409).json({ error: "This payment session has expired. Please start a new booking." });
  }
  if (!verifyRazorpaySignature(
    parsed.data.orderId,
    parsed.data.paymentId,
    parsed.data.signature,
    config.RAZORPAY_KEY_SECRET
  )) {
    return res.status(400).json({ error: "Payment signature could not be verified." });
  }

  const payment = await getRazorpay().payments.fetch(parsed.data.paymentId);
  if (
    payment.order_id !== booking.razorpayOrderId
    || payment.amount !== booking.amountInPaise
    || payment.currency !== "INR"
    || payment.status !== "captured"
  ) {
    return res.status(409).json({ error: "Payment has not been captured. If you were charged, contact support." });
  }
  await confirmBooking(booking.razorpayOrderId, payment.id);
  return res.json({ status: "confirmed" });
}));

router.post("/:id/submit-upi-reference", requireUser, asyncHandler(async (req, res) => {
  const parsed = upiReferenceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a valid UPI transaction reference." });

  const session = await Booking.startSession();
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ _id: req.params.id, user: req.user._id }).session(session);
      if (!booking) throw Object.assign(new Error("Booking not found."), { status: 404 });
      if (booking.paymentMethod !== "upi_qr") {
        throw Object.assign(new Error("This booking does not use UPI QR payment."), { status: 409 });
      }
      if (booking.status !== "pending_payment" || !booking.paymentExpiresAt || booking.paymentExpiresAt <= new Date()) {
        throw Object.assign(new Error("This payment session has expired. Please start a new booking."), { status: 409 });
      }
      booking.status = "payment_review";
      booking.upiPaymentReference = parsed.data.reference.toUpperCase();
      const reviewExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
      booking.paymentExpiresAt = reviewExpiresAt;
      await booking.save({ session });
      await Reservation.updateMany(
        { booking: booking._id },
        { $set: { expiresAt: reviewExpiresAt } },
        { session }
      );
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "That UPI transaction reference has already been submitted." });
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return res.json({ status: "payment_review" });
}));

router.post("/:id/review-upi-payment", requireUser, requireRole("admin"), asyncHandler(async (req, res) => {
  const parsed = upiReviewSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose whether to confirm or reject this payment." });

  const session = await Booking.startSession();
  let finalStatus;
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(req.params.id).session(session);
      if (!booking) throw Object.assign(new Error("Booking not found."), { status: 404 });
      if (booking.paymentMethod !== "upi_qr" || booking.status !== "payment_review" || !booking.upiPaymentReference) {
        throw Object.assign(new Error("This booking is not awaiting UPI payment review."), { status: 409 });
      }
      if (parsed.data.decision === "confirm" && (!booking.paymentExpiresAt || booking.paymentExpiresAt <= new Date())) {
        throw Object.assign(new Error("The payment review hold has expired. Do not confirm this booking; arrange a refund if payment was received."), { status: 409 });
      }
      finalStatus = parsed.data.decision === "confirm" ? "confirmed" : "payment_failed";
      booking.status = finalStatus;
      booking.paymentExpiresAt = undefined;
      booking.upiReviewedAt = new Date();
      booking.upiReviewedBy = req.user._id;
      await booking.save({ session });
      if (finalStatus === "confirmed") {
        await Reservation.updateMany(
          { booking: booking._id },
          { $unset: { expiresAt: 1 } },
          { session }
        );
      } else {
        await Reservation.deleteMany({ booking: booking._id }).session(session);
      }
    });
  } finally {
    await session.endSession();
  }
  return res.json({ status: finalStatus });
}));

router.post("/:id/cancel", requireUser, asyncHandler(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, user: req.user._id });
  if (!booking) return res.status(404).json({ error: "Booking not found." });
  if (booking.status === "pending_payment") {
    const session = await Booking.startSession();
    try {
      await session.withTransaction(async () => {
        booking.status = "cancelled";
        await booking.save({ session });
        await Reservation.deleteMany({ booking: booking._id }).session(session);
      });
    } finally {
      await session.endSession();
    }
    return res.json({ status: booking.status });
  }
  if (booking.status !== "confirmed") {
    return res.status(409).json({ error: "This booking cannot be cancelled in its current state." });
  }
  if (booking.pickupAt ? booking.pickupAt <= new Date() : booking.pickupDate <= formatIndiaDate(new Date())) {
    return res.status(409).json({ error: "Cancellation requests must be made before the rental starts." });
  }
  booking.status = "cancellation_requested";
  booking.cancellationRequestedAt = new Date();
  await booking.save();
  return res.json({
    status: booking.status,
    message: "Cancellation requested. The host will contact you about the refund.",
  });
}));

router.delete("/:id", requireUser, asyncHandler(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, user: req.user._id });
  if (!booking) return res.status(404).json({ error: "Booking not found." });
  if (!["cancelled", "payment_failed"].includes(booking.status)) {
    return res.status(409).json({ error: "Only cancelled or failed bookings can be removed from your history." });
  }
  if (!booking.hiddenFromUserAt) {
    booking.hiddenFromUserAt = new Date();
    await booking.save();
  }
  return res.json({ status: "deleted" });
}));

router.post(
  "/:id/resolve-cancellation",
  requireUser,
  requireRole("owner", "admin"),
  asyncHandler(async (req, res) => {
    const parsed = z.object({ decision: z.enum(["refund-issued", "decline"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose whether to mark the refund issued or decline the request." });
    const booking = await Booking.findById(req.params.id).populate("car");
    if (!booking || booking.status !== "cancellation_requested") {
      return res.status(404).json({ error: "Cancellation request not found." });
    }
    if (
      req.user.role !== "admin"
      && String(booking.car.owner) !== String(req.user._id)
    ) {
      return res.status(403).json({ error: "You can only manage cancellation requests for your own listings." });
    }

    if (parsed.data.decision === "decline") {
      booking.status = "confirmed";
      booking.cancellationRequestedAt = undefined;
      await booking.save();
      return res.json({ status: booking.status });
    }

    const session = await Booking.startSession();
    try {
      await session.withTransaction(async () => {
        booking.status = "cancelled";
        booking.cancellationRequestedAt = undefined;
        await booking.save({ session });
        await Reservation.deleteMany({ booking: booking._id }).session(session);
      });
    } finally {
      await session.endSession();
    }
    return res.json({ status: booking.status });
  })
);

export async function confirmBooking(orderId, paymentId) {
  const session = await Booking.startSession();
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ razorpayOrderId: orderId }).session(session);
      if (!booking) throw Object.assign(new Error("Booking for this payment was not found."), { status: 404 });
      if (booking.status === "confirmed") return;
      if (booking.status !== "pending_payment") {
        throw Object.assign(new Error("This booking is no longer awaiting payment."), { status: 409 });
      }
      booking.status = "confirmed";
      booking.razorpayPaymentId = paymentId;
      booking.paymentExpiresAt = undefined;
      await booking.save({ session });
      await Reservation.updateMany(
        { booking: booking._id },
        { $unset: { expiresAt: 1 } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }
}

export default router;
