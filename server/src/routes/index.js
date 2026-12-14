import { Router } from "express";
import authRoutes from "./auth.js";
import bookingRoutes from "./bookings.js";
import carRoutes from "./cars.js";

const router = Router();
router.use("/auth", authRoutes);
router.use("/cars", carRoutes);
router.use("/bookings", bookingRoutes);

export default router;
