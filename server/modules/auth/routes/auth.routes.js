/**
 * Express router for authentication, password reset, and profile/avatar endpoints (/api/auth/*).
 */
import { Router } from "express";
import upload from "../../../config/multer.js";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  changePassword,
  forgotPassword,
  getMe,
  listFlats,
  listTechnicians,
  login,
  register,
  removeAvatar,
  resetPassword,
  updateAvatar,
  updateProfile,
} from "../controllers/authController.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);

router.get("/me", authenticate, getMe);
router.patch("/profile", authenticate, upload.single("avatar"), updateProfile);
router.patch("/avatar", authenticate, upload.single("avatar"), updateAvatar);
router.delete("/avatar", authenticate, removeAvatar);
router.patch("/change-password", authenticate, changePassword);
router.get("/technicians", authenticate, authorizeRoles("admin"), listTechnicians);
router.get("/flats", authenticate, authorizeRoles("admin", "guard"), listFlats);

export default router;
