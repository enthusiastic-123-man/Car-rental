import mongoose from "mongoose";

const { Schema, model } = mongoose;

const verificationSchema = new Schema(
  {
    legalName: { type: String, default: "", trim: true, maxlength: 100 },
    phone: { type: String, default: "", trim: true, maxlength: 16 },
    licenseNumber: { type: String, default: "", trim: true, maxlength: 30 },
    licenseExpiry: { type: String, default: "" },
    status: {
      type: String,
      enum: ["not_submitted", "pending", "approved", "rejected"],
      default: "not_submitted",
    },
    submittedAt: { type: Date },
    reviewedAt: { type: Date },
    reviewNote: { type: String, default: "", maxlength: 500 },
  },
  { _id: false }
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["renter", "owner", "admin"], default: "renter" },
    avatarUrl: { type: String, default: "" },
    verification: { type: verificationSchema, default: () => ({}) },
  },
  { timestamps: true }
);

const carSchema = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", default: null },
    brand: { type: String, required: true, trim: true, maxlength: 60 },
    model: { type: String, required: true, trim: true, maxlength: 80 },
    image: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, maxlength: 40 },
    seating_capacity: { type: Number, required: true, min: 2, max: 12 },
    fuel_type: { type: String, required: true, trim: true, maxlength: 30 },
    transmission: { type: String, required: true, trim: true, maxlength: 30 },
    pricePerDay: { type: Number, required: true, min: 1, max: 1000000 },
    location: { type: String, required: true, trim: true, maxlength: 100 },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    isAvailable: { type: Boolean, default: true },
    availabilityRevision: { type: Number, default: 0 },
  },
  { timestamps: true }
);
carSchema.index({ brand: "text", model: "text", category: "text" });

const bookingSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    car: { type: Schema.Types.ObjectId, ref: "Car", required: true },
    rentalType: { type: String, enum: ["daily", "hourly"], default: "daily" },
    pickupDate: { type: String, required: true },
    returnDate: { type: String, required: true },
    pickupAt: { type: Date },
    returnAt: { type: Date },
    days: { type: Number, required: true, min: 1, max: 30 },
    hours: { type: Number, min: 1, max: 23 },
    amountInPaise: { type: Number, required: true, min: 100 },
    paymentMethod: { type: String, enum: ["razorpay", "upi_qr"], default: "razorpay" },
    upiPaymentReference: { type: String, unique: true, sparse: true },
    upiReviewedAt: { type: Date },
    upiReviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    hiddenFromUserAt: { type: Date },
    status: {
      type: String,
      enum: ["pending_payment", "payment_review", "confirmed", "cancellation_requested", "cancelled", "payment_failed"],
      default: "pending_payment",
      index: true,
    },
    razorpayOrderId: { type: String, unique: true, sparse: true },
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    paymentExpiresAt: { type: Date },
    cancellationRequestedAt: { type: Date },
  },
  { timestamps: true }
);

const reservationSchema = new Schema(
  {
    car: { type: Schema.Types.ObjectId, ref: "Car", required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    booking: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    expiresAt: { type: Date },
  },
  { timestamps: true }
);
reservationSchema.index({ car: 1, startsAt: 1, endsAt: 1 });
reservationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const reviewSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    car: { type: Schema.Types.ObjectId, ref: "Car", required: true },
    booking: { type: Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, minlength: 5, maxlength: 1000 },
  },
  { timestamps: true }
);
reviewSchema.index({ car: 1, createdAt: -1 });

export const User = model("User", userSchema);
export const Car = model("Car", carSchema);
export const Booking = model("Booking", bookingSchema);
export const Reservation = model("Reservation", reservationSchema);
export const Review = model("Review", reviewSchema);
