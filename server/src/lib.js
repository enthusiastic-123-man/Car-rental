import crypto from "node:crypto";
import { z } from "zod";

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date.");

export const avatarDataUrlSchema = z.string()
  .max(16_500)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)
  .refine((value) => {
    const base64 = value.slice("data:image/jpeg;base64,".length);
    const image = Buffer.from(base64, "base64");
    return base64.length % 4 === 0
      && image.byteLength <= 12 * 1024
      && image.toString("base64") === base64
      && image[0] === 0xff
      && image[1] === 0xd8
      && image[2] === 0xff;
  }, "Choose a valid JPEG image.");

export const verificationDetailsSchema = z.object({
  legalName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^(?:\+91[\s-]?)?[6-9]\d{9}$/, "Enter a valid Indian mobile number."),
  licenseNumber: z.string().trim().min(5).max(30).regex(/^[A-Z0-9-]+$/i, "Enter a valid driving licence number.")
    .transform((value) => value.toUpperCase()),
  licenseExpiry: dateSchema,
});

const indiaDateTimeSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .refine((value) => {
    const [date, time] = value.split("T");
    const [hour, minute] = time.split(":").map(Number);
    return dateSchema.safeParse(date).success && hour < 24 && minute < 60;
  }, "Enter a valid pick-up and return time.");

export function parseIndiaDateTime(value) {
  if (!indiaDateTimeSchema.safeParse(value).success) {
    throw Object.assign(new Error("Enter a valid pick-up and return time."), { status: 400 });
  }
  return new Date(`${value}:00+05:30`);
}

export function formatIndiaDate(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getRentalDates(pickupDate, returnDate, today = new Date()) {
  const pickup = dateSchema.safeParse(pickupDate);
  const returned = dateSchema.safeParse(returnDate);
  if (!pickup.success || !returned.success) {
    throw Object.assign(new Error("Enter valid pick-up and return dates."), { status: 400 });
  }
  const start = new Date(`${pickupDate}T00:00:00.000Z`);
  const end = new Date(`${returnDate}T00:00:00.000Z`);
  const indiaDate = formatIndiaDate(today);
  const startOfToday = new Date(`${indiaDate}T00:00:00.000Z`);
  const days = (end.getTime() - start.getTime()) / 86400000;
  if (start < startOfToday) {
    throw Object.assign(new Error("Pick-up date cannot be in the past."), { status: 400 });
  }
  if (!Number.isInteger(days) || days < 1 || days > 30) {
    throw Object.assign(new Error("Choose a rental period between 1 and 30 days."), { status: 400 });
  }
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

export function getRentalWindow({
  rentalType = "daily",
  pickupDate,
  returnDate,
  pickupAt,
  returnAt,
}, today = new Date()) {
  if (rentalType === "daily") {
    const dates = getRentalDates(pickupDate, returnDate, today);
    return {
      rentalType,
      dates,
      days: dates.length,
      hours: undefined,
      pickupDate,
      returnDate,
      startsAt: parseIndiaDateTime(`${pickupDate}T00:00`),
      endsAt: parseIndiaDateTime(`${returnDate}T00:00`),
    };
  }

  if (rentalType !== "hourly") {
    throw Object.assign(new Error("Choose an hourly or daily rental."), { status: 400 });
  }
  const startsAt = parseIndiaDateTime(pickupAt);
  const endsAt = parseIndiaDateTime(returnAt);
  if (startsAt < today) {
    throw Object.assign(new Error("Pick-up time cannot be in the past."), { status: 400 });
  }
  const elapsedMilliseconds = endsAt.getTime() - startsAt.getTime();
  if (elapsedMilliseconds <= 0) {
    throw Object.assign(new Error("Return time must be after pick-up time."), { status: 400 });
  }
  const hours = Math.ceil(elapsedMilliseconds / 3600000);
  if (hours > 23) {
    throw Object.assign(new Error("Hourly rentals are 1–23 hours. Choose a daily rental for 24 hours or more."), { status: 400 });
  }
  return {
    rentalType,
    dates: [],
    days: 1,
    hours,
    pickupDate: formatIndiaDate(startsAt),
    returnDate: formatIndiaDate(endsAt),
    startsAt,
    endsAt,
  };
}

export function getRentalAmountInPaise(car, rentalWindow) {
  if (rentalWindow.rentalType === "hourly") {
    return Math.ceil((car.pricePerDay * 100 * rentalWindow.hours) / 24);
  }
  return car.pricePerDay * rentalWindow.days * 100;
}

export function getIndiaStartOfToday(today = new Date()) {
  return new Date(`${formatIndiaDate(today)}T00:00:00+05:30`);
}

export function safeEqualHex(actual, expected) {
  if (!/^[\da-f]+$/i.test(actual) || !/^[\da-f]+$/i.test(expected)) return false;
  const actualBuffer = Buffer.from(actual, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  return actualBuffer.length === expectedBuffer.length
    && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

export function verifyRazorpaySignature(orderId, paymentId, signature, secret) {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return safeEqualHex(signature, expected);
}

export function verifyWebhookSignature(rawBody, signature, secret) {
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(signature, expected);
}

export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}
