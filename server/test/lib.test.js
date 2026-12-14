import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  avatarDataUrlSchema,
  getRentalDates,
  getRentalAmountInPaise,
  getRentalWindow,
  verifyRazorpaySignature,
  verifyWebhookSignature,
  verificationDetailsSchema,
} from "../src/lib.js";

const today = new Date("2026-07-24T06:00:00.000Z");

test("avatar data URLs accept JPEG images within the profile size limit", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  assert.equal(avatarDataUrlSchema.safeParse(`data:image/jpeg;base64,${jpeg}`).success, true);

  const invalidImage = Buffer.from([0, 0, 0, 0]).toString("base64");
  assert.equal(avatarDataUrlSchema.safeParse(`data:image/jpeg;base64,${invalidImage}`).success, false);

  const oversizedImage = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff]),
    Buffer.alloc(12 * 1024),
  ]).toString("base64");
  assert.equal(avatarDataUrlSchema.safeParse(`data:image/jpeg;base64,${oversizedImage}`).success, false);
});

test("verification details validate contact and licence fields and normalize licence numbers", () => {
  const valid = verificationDetailsSchema.safeParse({
    legalName: "  Alex Rider ",
    phone: "+91 9876543210",
    licenseNumber: "mh-12-2024-1234567",
    licenseExpiry: "2030-07-24",
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.legalName, "Alex Rider");
  assert.equal(valid.data.licenseNumber, "MH-12-2024-1234567");

  assert.equal(verificationDetailsSchema.safeParse({
    legalName: "Alex Rider",
    phone: "12345",
    licenseNumber: "MH-12-2024-1234567",
    licenseExpiry: "2030-07-24",
  }).success, false);
  assert.equal(verificationDetailsSchema.safeParse({
    legalName: "Alex Rider",
    phone: "9876543210",
    licenseNumber: "MH-12-2024-1234567",
    licenseExpiry: "2030-02-30",
  }).success, false);
});

test("rental dates are India-local, inclusive at pickup and exclusive at return", () => {
  assert.deepEqual(
    getRentalDates("2026-07-24", "2026-07-26", today),
    ["2026-07-24", "2026-07-25"]
  );
});

test("rental dates reject past, impossible, same-day, and over-30-day ranges", () => {
  assert.throws(() => getRentalDates("2026-07-23", "2026-07-24", today), /past/);
  assert.throws(() => getRentalDates("2026-02-30", "2026-03-02", today), /valid/);
  assert.throws(() => getRentalDates("2026-07-24", "2026-07-24", today), /1 and 30/);
  assert.throws(() => getRentalDates("2026-07-24", "2026-08-24", today), /1 and 30/);
});

test("rental date validation follows India midnight rather than the server's UTC date", () => {
  const afterIndiaMidnight = new Date("2026-07-24T20:00:00.000Z");
  assert.throws(
    () => getRentalDates("2026-07-24", "2026-07-25", afterIndiaMidnight),
    /past/
  );
  assert.deepEqual(
    getRentalDates("2026-07-25", "2026-07-26", afterIndiaMidnight),
    ["2026-07-25"]
  );
});

test("hourly rentals use India time, bill started hours, and scale daily pricing", () => {
  const window = getRentalWindow({
    rentalType: "hourly",
    pickupAt: "2026-07-24T12:15",
    returnAt: "2026-07-24T13:16",
  }, today);
  assert.equal(window.hours, 2);
  assert.equal(window.startsAt.toISOString(), "2026-07-24T06:45:00.000Z");
  assert.equal(getRentalAmountInPaise({ pricePerDay: 2500 }, window), 20834);
});

test("hourly rentals reject past times, invalid intervals, and stays of 24 billed hours", () => {
  assert.throws(() => getRentalWindow({
    rentalType: "hourly",
    pickupAt: "2026-07-24T10:00",
    returnAt: "2026-07-24T11:00",
  }, today), /past/);
  assert.throws(() => getRentalWindow({
    rentalType: "hourly",
    pickupAt: "2026-07-25T10:00",
    returnAt: "2026-07-25T10:00",
  }, today), /after/);
  assert.throws(() => getRentalWindow({
    rentalType: "hourly",
    pickupAt: "2026-07-25T10:00",
    returnAt: "2026-07-26T10:00",
  }, today), /1–23 hours/);
});

test("Razorpay payment signatures are verified using constant-time hex comparison", () => {
  const secret = "test-payment-secret";
  const signature = createHmac("sha256", secret)
    .update("order_test|payment_test")
    .digest("hex");
  assert.equal(verifyRazorpaySignature("order_test", "payment_test", signature, secret), true);
  const invalidSignature = `${signature[0] === "0" ? "1" : "0"}${signature.slice(1)}`;
  assert.equal(verifyRazorpaySignature("order_test", "payment_test", invalidSignature, secret), false);
  assert.equal(verifyRazorpaySignature("order_test", "payment_test", "not-a-signature", secret), false);
});

test("Razorpay webhooks are verified against the exact raw payload", () => {
  const secret = "test-webhook-secret";
  const body = Buffer.from('{"event":"payment.captured"}');
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  assert.equal(verifyWebhookSignature(body, signature, secret), true);
  assert.equal(verifyWebhookSignature(Buffer.from("{}"), signature, secret), false);
});
