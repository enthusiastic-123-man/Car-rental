import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { connectDatabase, migrateLegacyReservations } from "./db.js";
import { config } from "./config.js";
import { requireSameOrigin } from "./middleware.js";
import apiRoutes from "./routes/index.js";
import paymentRoutes from "./routes/payments.js";
import { User, Car, Booking, Reservation, Review } from "./models.js";

const app = express();
app.disable("x-powered-by");
const cspDirectives = helmet.contentSecurityPolicy.getDefaultDirectives();
cspDirectives["script-src"] = ["'self'", "https://checkout.razorpay.com"];
cspDirectives["connect-src"] = ["'self'", "https://*.razorpay.com"];
cspDirectives["frame-src"] = ["'self'", "https://*.razorpay.com"];
cspDirectives["img-src"] = ["'self'", "data:", "https:"];
cspDirectives["font-src"] = ["'self'", "https://fonts.gstatic.com", "data:"];
cspDirectives["style-src"] = ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"];
app.use(helmet({
  contentSecurityPolicy: { directives: cspDirectives },
}));
app.use(cors({
  origin: config.FRONTEND_ORIGIN,
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type"],
}));
app.use("/api/v1/payments", express.raw({ type: "application/json", limit: "64kb" }), paymentRoutes);
app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());
app.use("/api/v1", (req, res, next) => {
  if (["POST", "PATCH", "DELETE"].includes(req.method)) return requireSameOrigin(req, res, next);
  return next();
});
app.get("/api/v1/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/v1", apiRoutes);
app.use((req, res) => res.status(404).json({ error: "API route not found." }));
app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) ? error.status : 500;
  return res.status(status).json({
    error: status >= 500 && config.NODE_ENV === "production"
      ? "Something went wrong. Please try again."
      : error.message,
  });
});

await connectDatabase();
await migrateLegacyReservations();
await Promise.all([User.init(), Car.init(), Booking.init(), Reservation.init(), Review.init()]);
app.listen(config.PORT, () => console.info(`ExpressWheels API listening on port ${config.PORT}`));
