/**
 * Express router for monthly maintenance dues (/api/dues/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  deleteDue,
  generateMonthlyDues,
  listDues,
  payDue,
  remindDue,
  updateDue,
  updateDueSettings,
} from "../controllers/dueController.js";

const router = Router();

router.get("/", authenticate, authorizeRoles("resident", "admin"), listDues);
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
