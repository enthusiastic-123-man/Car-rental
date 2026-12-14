import { Router } from "express";
import { z } from "zod";
import { Booking, Car, Reservation, Review } from "../models.js";
import { asyncHandler, formatIndiaDate, getRentalWindow } from "../lib.js";
import { optionalUser, requireRole, requireUser } from "../middleware.js";

const router = Router();
const carSchema = z.object({
  brand: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(80),
  image: z.string().url().refine((value) => value.startsWith("https://"), "Image URLs must use HTTPS."),
  category: z.string().trim().min(1).max(40),
  seating_capacity: z.coerce.number().int().min(2).max(12),
  fuel_type: z.string().trim().min(1).max(30),
  transmission: z.string().trim().min(1).max(30),
  pricePerDay: z.coerce.number().int().min(1).max(1000000),
  location: z.string().trim().min(1).max(100),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  description: z.string().trim().min(10).max(2000),
});

router.get("/", asyncHandler(async (req, res) => {
  const query = { isAvailable: true };
  if (req.query.category) query.category = String(req.query.category).slice(0, 40);
  if (req.query.maxPrice && Number.isFinite(Number(req.query.maxPrice))) {
    query.pricePerDay = { $lte: Math.max(0, Number(req.query.maxPrice)) };
  }
  if (req.query.q) {
    const term = String(req.query.q).trim().slice(0, 60);
    if (term) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { brand: { $regex: escaped, $options: "i" } },
        { model: { $regex: escaped, $options: "i" } },
        { category: { $regex: escaped, $options: "i" } },
      ];
    }
  }

  const cars = await Car.find(query).sort({ createdAt: -1 }).limit(100).lean();
  if (req.query.location) {
    const preferredLocation = String(req.query.location).slice(0, 100).toLowerCase();
    cars.sort((first, second) =>
      Number(String(second.location || "").toLowerCase() === preferredLocation)
      - Number(String(first.location || "").toLowerCase() === preferredLocation)
    );
  }
  const { pickup, return: returned } = req.query;
  const rentalType = req.query.rentalType === "hourly" ? "hourly" : "daily";
  let unavailable = new Set();
  if (pickup || returned || req.query.pickupAt || req.query.returnAt) {
    let window;
    if (rentalType === "hourly") {
      if (!req.query.pickupAt || !req.query.returnAt) {
        return res.status(400).json({ error: "Select both pick-up and return times." });
      }
      window = getRentalWindow({
        rentalType,
        pickupAt: String(req.query.pickupAt),
        returnAt: String(req.query.returnAt),
      });
    } else {
      if (!pickup || !returned) return res.status(400).json({ error: "Select both rental dates." });
      window = getRentalWindow({
        rentalType,
        pickupDate: String(pickup),
        returnDate: String(returned),
      });
    }
    const holds = await Reservation.find({
      car: { $in: cars.map((car) => car._id) },
      startsAt: { $lt: window.endsAt },
      endsAt: { $gt: window.startsAt },
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
    }).select("car");
    unavailable = new Set(holds.map((hold) => String(hold.car)));
  }
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
  if (req.query.maxPrice && (!Number.isFinite(maxPrice) || maxPrice < 0)) {
    return res.status(400).json({ error: "Maximum price must be a positive number." });
  }
  const ratingSummaries = await Review.aggregate([
    { $match: { car: { $in: cars.map((car) => car._id) } } },
    { $group: { _id: "$car", averageRating: { $avg: "$rating" }, reviewCount: { $sum: 1 } } },
  ]);
  const ratings = new Map(ratingSummaries.map((summary) => [String(summary._id), summary]));
  res.json({
    cars: cars
      .filter((car) => !unavailable.has(String(car._id)))
      .filter((car) => maxPrice === undefined || car.pricePerDay <= maxPrice)
      .map((car) => {
        const rating = ratings.get(String(car._id));
        return {
          ...car,
          averageRating: rating?.averageRating ?? null,
          reviewCount: rating?.reviewCount ?? 0,
        };
      }),
  });
}));

router.get("/mine", requireUser, requireRole("owner", "admin"), asyncHandler(async (req, res) => {
  const filter = req.user.role === "admin" ? {} : { owner: req.user._id };
  const cars = await Car.find(filter).sort({ createdAt: -1 }).lean();
  res.json({ cars });
}));

router.get("/:id", asyncHandler(async (req, res) => {
  const car = await Car.findById(req.params.id).lean();
  if (!car || !car.isAvailable) return res.status(404).json({ error: "That car is not available." });
  const [rating] = await Review.aggregate([
    { $match: { car: car._id } },
    { $group: { _id: "$car", averageRating: { $avg: "$rating" }, reviewCount: { $sum: 1 } } },
  ]);
  res.json({ car: { ...car, averageRating: rating?.averageRating ?? null, reviewCount: rating?.reviewCount ?? 0 } });
}));

router.get("/:id/reviews", optionalUser, asyncHandler(async (req, res) => {
  const car = await Car.findById(req.params.id).select("_id");
  if (!car) return res.status(404).json({ error: "Car not found." });
  const reviews = await Review.find({ car: car._id })
    .populate("user", "name avatarUrl")
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  let canReview = false;
  if (req.user) {
    const now = new Date();
    const indiaToday = formatIndiaDate(now);
    const reviewedBookings = await Review.find({ user: req.user._id, car: car._id }).select("booking");
    const eligibleBooking = await Booking.findOne({
      user: req.user._id,
      car: car._id,
      status: "confirmed",
      _id: { $nin: reviewedBookings.map((review) => review.booking) },
      $or: [
        { returnAt: { $lt: now } },
        { returnAt: { $exists: false }, returnDate: { $lte: indiaToday } },
      ],
    }).select("_id");
    canReview = Boolean(eligibleBooking);
  }
  res.json({ reviews, canReview });
}));

router.post("/:id/reviews", requireUser, asyncHandler(async (req, res) => {
  const parsed = z.object({
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().min(5).max(1000),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose a rating and write a review of at least 5 characters." });
  const car = await Car.findById(req.params.id).select("_id");
  if (!car) return res.status(404).json({ error: "Car not found." });
  const now = new Date();
  const reviewedBookings = await Review.find({ user: req.user._id, car: car._id }).select("booking");
  const eligibleBooking = await Booking.findOne({
    user: req.user._id,
    car: car._id,
    status: "confirmed",
    _id: { $nin: reviewedBookings.map((review) => review.booking) },
    $or: [
      { returnAt: { $lt: now } },
      { returnAt: { $exists: false }, returnDate: { $lte: formatIndiaDate(now) } },
    ],
  }).sort({ returnAt: -1, returnDate: -1 });
  if (!eligibleBooking) {
    return res.status(403).json({ error: "Only customers with a completed, paid rental can review this car." });
  }
  try {
    const review = await Review.create({
      user: req.user._id,
      car: car._id,
      booking: eligibleBooking._id,
      ...parsed.data,
    });
    await review.populate("user", "name avatarUrl");
    return res.status(201).json({ review });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: "You have already reviewed this completed rental." });
    throw error;
  }
}));

router.post("/", requireUser, requireRole("owner", "admin"), asyncHandler(async (req, res) => {
  const parsed = carSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Check the car details and try again." });
  const car = await Car.create({ ...parsed.data, owner: req.user.role === "admin" ? null : req.user._id });
  res.status(201).json({ car });
}));

router.patch("/:id", requireUser, requireRole("owner", "admin"), asyncHandler(async (req, res) => {
  const parsed = carSchema.partial().safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    return res.status(400).json({ error: "Provide valid car details to update." });
  }
  const car = await Car.findById(req.params.id);
  if (!car) return res.status(404).json({ error: "Car not found." });
  if (req.user.role !== "admin" && String(car.owner) !== String(req.user._id)) {
    return res.status(403).json({ error: "You can only update your own listings." });
  }
  Object.assign(car, parsed.data);
  await car.save();
  res.json({ car });
}));

router.delete("/:id", requireUser, requireRole("owner", "admin"), asyncHandler(async (req, res) => {
  const car = await Car.findById(req.params.id);
  if (!car) return res.status(404).json({ error: "Car not found." });
  if (req.user.role !== "admin" && String(car.owner) !== String(req.user._id)) {
    return res.status(403).json({ error: "You can only remove your own listings." });
  }
  car.isAvailable = false;
  await car.save();
  res.status(204).end();
}));

export default router;
