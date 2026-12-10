/**
 * Notice-specific Multer field middleware wrapping the shared 5 MB image/PDF uploader.
 */
import { uploadMedia } from "../../../config/multer.js";

export const uploadNoticeAttachment = uploadMedia.single("attachment");
