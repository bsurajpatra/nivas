/**
 * Express router for maintenance tickets (/api/tickets/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  uploadIssueImage,
  uploadResolvedImage,
} from "../middleware/ticketUpload.js";
import {
  assignTicket,
  createTicket,
  listTickets,
  updateTicketStatus,
} from "../controllers/ticketController.js";

const router = Router();

router.get(
  "/",
  authenticate,
  authorizeRoles("resident", "technician", "admin"),
  listTickets
);
router.post(
  "/",
  authenticate,
  authorizeRoles("resident", "admin"),
  uploadIssueImage,
  createTicket
);
router.patch(
  "/:id/assign",
  authenticate,
  authorizeRoles("admin"),
  assignTicket
);
router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("resident", "technician", "admin"),
  uploadResolvedImage,
  updateTicketStatus
);

export default router;
