/**
 * Express router for society announcements and pinned notices (/api/notices/*).
 * GET / is open to all authenticated roles; mutations require admin authorization.
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import { uploadNoticeAttachment } from "../middleware/noticeUpload.js";
import {
  createNotice,
  deleteNotice,
  listNotices,
  markNoticeAsRead,
  updateNotice,
  updateNoticeVisibility,
} from "../controllers/noticeController.js";

const router = Router();

router.get(
  "/",
  authenticate,
  authorizeRoles("resident", "admin", "technician", "guard"),
  listNotices
);
router.post(
  "/",
  authenticate,
  authorizeRoles("admin"),
  uploadNoticeAttachment,
  createNotice
);
router.patch(
  "/:id/read",
  authenticate,
  authorizeRoles("resident", "admin", "technician", "guard"),
  markNoticeAsRead
);
router.patch("/:id", authenticate, authorizeRoles("admin"), updateNotice);
router.patch(
  "/:id/visibility",
  authenticate,
  authorizeRoles("admin"),
  updateNoticeVisibility
);
router.delete("/:id", authenticate, authorizeRoles("admin"), deleteNotice);

export default router;
