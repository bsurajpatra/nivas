/**
 * Express router for community amenities and slot booking endpoints (/api/bookings/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import { uploadAmenityImage } from "../middleware/amenityUpload.js";
import {
  cancelBooking,
  createAmenity,
  createBooking,
  getAmenityMonthSummary,
  getSlots,
  listAmenities,
  listBookings,
  rescheduleBooking,
  updateAmenity,
  updateAmenityVisibility,
} from "../controllers/bookingController.js";

const router = Router();

router.get("/amenities", authenticate, listAmenities);
router.post(
  "/amenities",
  authenticate,
  authorizeRoles("admin"),
  uploadAmenityImage,
  createAmenity
);
router.patch(
  "/amenities/:id",
  authenticate,
  authorizeRoles("admin"),
  uploadAmenityImage,
  updateAmenity
);
router.patch(
  "/amenities/:id/visibility",
  authenticate,
  authorizeRoles("admin"),
  updateAmenityVisibility
);
router.get("/month-summary", authenticate, getAmenityMonthSummary);
router.get("/slots", authenticate, getSlots);
router.get("/", authenticate, authorizeRoles("resident", "admin"), listBookings);
router.post("/", authenticate, authorizeRoles("resident"), createBooking);
router.patch("/:id/reschedule", authenticate, authorizeRoles("resident", "admin"), rescheduleBooking);
router.patch("/:id/cancel", authenticate, authorizeRoles("resident", "admin"), cancelBooking);

export default router;
