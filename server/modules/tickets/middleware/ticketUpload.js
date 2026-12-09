/**
 * Ticket-specific Multer field middlewares wrapping the shared 5 MB image uploader.
 * Keeps issueImage (resident creation) and resolvedImage (technician completion) separate.
 */
import upload from "../../../config/multer.js";

export const uploadIssueImage = upload.single("issueImage");
export const uploadResolvedImage = upload.single("resolvedImage");
