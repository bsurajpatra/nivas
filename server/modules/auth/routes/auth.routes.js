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
  listTechnicians,
  login,
  register,
  removeAvatar,
  resetPassword,
  updateAvatar,
  updateProfile,
} from "../controllers/authController.js";
import {
  bulkCreateFlats,
  createFlat,
  inviteMember,
  listFlats,
  listMembers,
  resendMemberInvite,
  updateFlat,
  updateMember,
} from "../controllers/flatMemberController.js";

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
router.post("/flats", authenticate, authorizeRoles("admin"), createFlat);
router.post("/flats/bulk", authenticate, authorizeRoles("admin"), bulkCreateFlats);
router.patch("/flats/:id", authenticate, authorizeRoles("admin"), updateFlat);

router.get("/members", authenticate, authorizeRoles("admin"), listMembers);
router.post("/members/invite", authenticate, authorizeRoles("admin"), inviteMember);
router.post(
  "/members/:id/resend-invite",
  authenticate,
  authorizeRoles("admin"),
  resendMemberInvite
);
router.patch("/members/:id", authenticate, authorizeRoles("admin"), updateMember);

export default router;
