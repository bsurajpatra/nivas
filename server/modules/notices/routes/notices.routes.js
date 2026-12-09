/**
 * Express router for society announcements and pinned notices (/api/notices/*).
 */
import { Router } from "express";
import authenticate from "../../../middleware/auth.js";
import authorizeRoles from "../../../middleware/rbac.js";
import {
  createNotice,
  deleteNotice,
  listNotices,
  updateNoticeVisibility,
} from "../controllers/noticeController.js";

const router = Router();

router.get("/", authenticate, listNotices);
router.post("/", authenticate, authorizeRoles("admin"), createNotice);
router.patch(
  "/:id/visibility",
  authenticate,
  authorizeRoles("admin"),
  updateNoticeVisibility
);
router.delete("/:id", authenticate, authorizeRoles("admin"), deleteNotice);

export default router;
