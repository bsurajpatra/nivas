/**
 * Express router for authentication and profile endpoints (/api/auth/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  changePassword,
  getMe,
  listTechnicians,
  login,
  register,
  updateProfile,
} from "../controllers/authController.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", authenticate, getMe);
router.patch("/profile", authenticate, updateProfile);
router.patch("/change-password", authenticate, changePassword);
router.get("/technicians", authenticate, authorizeRoles("admin"), listTechnicians);

export default router;
