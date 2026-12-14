import { Router } from "express";
import { Booking } from "../models.js";
import { asyncHandler, safeEqualHex, verifyWebhookSignature } from "../lib.js";
import { config } from "../config.js";
import { confirmBooking } from "./bookings.js";

const router = Router();

router.post("/webhook", asyncHandler(async (req, res) => {
  const signature = req.get("x-razorpay-signature") ?? "";
  if (!config.RAZORPAY_WEBHOOK_SECRET || !verifyWebhookSignature(req.body, signature, config.RAZORPAY_WEBHOOK_SECRET)) {
    return res.status(400).json({ error: "Invalid payment webhook signature." });
  }
  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).json({ error: "Invalid payment webhook payload." });
  }
  const payment = event.payload?.payment?.entity;
  if (event.event === "payment.captured" && payment?.order_id && payment.status === "captured") {
    const booking = await Booking.findOne({ razorpayOrderId: payment.order_id }).select("amountInPaise");
    if (!booking || booking.amountInPaise !== payment.amount || payment.currency !== "INR") {
      return res.status(400).json({ error: "Payment does not match an active order." });
    }
    await confirmBooking(payment.order_id, payment.id);
  }
  return res.json({ received: true });
}));

export default router;
