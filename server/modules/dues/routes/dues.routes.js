/**
 * Express router for monthly maintenance dues (/api/dues/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  generateMonthlyDues,
  listDues,
  payDue,
} from "../controllers/dueController.js";

const router = Router();

router.get("/", authenticate, authorizeRoles("resident", "admin"), listDues);
router.post(
  "/generate",
  authenticate,
  authorizeRoles("admin"),
  generateMonthlyDues
);
router.patch(
  "/:id/pay",
  authenticate,
  authorizeRoles("resident", "admin"),
  payDue
);

export default router;
