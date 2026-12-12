/**
 * Express router for monthly maintenance dues (/api/dues/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  completeDuePayment,
  createDueCheckout,
  deleteDue,
  generateMonthlyDues,
  getPaymentSession,
  listDues,
  listDueTransactions,
  payDue,
  remindDue,
  updateDue,
  updateDueSettings,
} from "../controllers/dueController.js";

const router = Router();

router.get("/", authenticate, authorizeRoles("resident", "admin"), listDues);
router.get(
  "/transactions",
  authenticate,
  authorizeRoles("resident", "admin"),
  listDueTransactions
);
router.get(
  "/transactions/:sessionId",
  authenticate,
  authorizeRoles("resident", "admin"),
  getPaymentSession
);
router.post(
  "/transactions/:sessionId/complete",
  authenticate,
  authorizeRoles("resident", "admin"),
  completeDuePayment
);
router.patch(
  "/settings",
  authenticate,
  authorizeRoles("admin"),
  updateDueSettings
);
router.post(
  "/generate",
  authenticate,
  authorizeRoles("admin"),
  generateMonthlyDues
);
router.post(
  "/:id/checkout",
  authenticate,
  authorizeRoles("resident", "admin"),
  createDueCheckout
);
router.patch("/:id", authenticate, authorizeRoles("admin"), updateDue);
router.delete("/:id", authenticate, authorizeRoles("admin"), deleteDue);
router.post("/:id/remind", authenticate, authorizeRoles("admin"), remindDue);
router.patch(
  "/:id/pay",
  authenticate,
  authorizeRoles("resident", "admin"),
  payDue
);

export default router;
