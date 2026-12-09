/**
 * Express router for authentication and profile endpoints (/api/auth/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  getMe,
  listTechnicians,
  login,
  register,
} from "../controllers/authController.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", authenticate, getMe);
router.get("/technicians", authenticate, authorizeRoles("admin"), listTechnicians);

export default router;
