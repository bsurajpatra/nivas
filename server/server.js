/**
 * Nivas backend entry point: wires validated env config, MongoDB Atlas connection,
 * CORS, JSON parsing, static upload serving, domain module routers, and centralized error handler.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";

import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { registerMailListeners } from "./config/mailBus.js";
import authenticate from "./middleware/auth.js";
import authorizeRoles from "./middleware/rbac.js";
import errorHandler from "./middleware/errorHandler.js";

import authRoutes from "./modules/auth/routes/auth.routes.js";
import bookingRoutes from "./modules/bookings/routes/bookings.routes.js";
import {
  createAmenity,
  listAmenities,
  updateAmenityVisibility,
} from "./modules/bookings/controllers/bookingController.js";
import ticketRoutes from "./modules/tickets/routes/tickets.routes.js";
import visitorRoutes from "./modules/visitors/routes/visitors.routes.js";
import dueRoutes from "./modules/dues/routes/dues.routes.js";
import noticeRoutes from "./modules/notices/routes/notices.routes.js";

const app = express();

// Resolve server/uploads/ absolutely so static asset serving works from any CWD.
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(currentDir, "uploads");

// Core middleware configured strictly from validated env values (zero fallbacks).
app.use(cors({ origin: env.clientUrl }));
app.use(express.json());
app.use("/uploads", express.static(uploadsDir));

// Liveness health probe.
app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", service: "nivas-server" });
});

// Domain API routes.
app.use("/api/auth", authRoutes);
app.use("/api/bookings", bookingRoutes);

// Top-level /api/amenities convenience aliases backed by the bookings controller.
app.get("/api/amenities", authenticate, listAmenities);
app.post("/api/amenities", authenticate, authorizeRoles("admin"), createAmenity);
app.patch(
  "/api/amenities/:id/visibility",
  authenticate,
  authorizeRoles("admin"),
  updateAmenityVisibility
);

app.use("/api/tickets", ticketRoutes);
app.use("/api/visitors", visitorRoutes);
app.use("/api/dues", dueRoutes);
app.use("/api/notices", noticeRoutes);

// Uniform JSON 404 for unmatched /api routes before centralized error handling.
app.use("/api", (_req, res) => {
  res.status(404).json({ success: false, message: "API route not found." });
});

// Centralized error handler must be registered last.
app.use(errorHandler);

/**
 * Connect to MongoDB Atlas before opening the HTTP port so requests never hit an unready DB.
 */
async function startServer() {
  registerMailListeners();
  await connectDB();
  app.listen(env.port, () => {
    console.log(`Nivas server running on port ${env.port}`);
  });
}

startServer();
