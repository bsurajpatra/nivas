/**
 * Express router for gate visitor passes (/api/visitors/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  createVisitorPass,
  listVisitorPasses,
  verifyVisitorPass,
} from "../controllers/visitorController.js";

const router = Router();

router.get(
  "/",
  authenticate,
  authorizeRoles("resident", "guard", "admin"),
  listVisitorPasses
);
router.post(
  "/",
  authenticate,
  authorizeRoles("resident"),
  createVisitorPass
);
router.post(
  "/verify",
  authenticate,
  authorizeRoles("guard", "admin"),
  verifyVisitorPass
);

export default router;
