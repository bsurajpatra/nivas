/**
 * Express router for gate visitor passes (/api/visitors/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  createVisitorPass,
  listVisitorPasses,
  lookupVisitorPass,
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
  authorizeRoles("resident", "admin"),
  createVisitorPass
);
router.get(
  "/lookup/:passCode",
  authenticate,
  authorizeRoles("guard", "admin"),
  lookupVisitorPass
);
router.post(
  "/verify",
  authenticate,
  authorizeRoles("guard", "admin"),
  verifyVisitorPass
);

export default router;
