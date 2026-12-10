/**
 * Shared Multer configurations for uploads saved under server/uploads/.
 * Exports:
 *   - upload: image-only uploader (JPEG, PNG, WebP) capped at 5 MB
 *   - uploadMedia: image + PDF uploader (JPEG, PNG, WebP, PDF) capped at 5 MB
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB upload cap

// Only allow safe web-renderable raster image formats.
const ALLOWED_IMAGE_MIME_TYPES = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

// Extended allowlist for notice attachments (images + PDF circulars).
const ALLOWED_MEDIA_MIME_TYPES = new Map([
  ...ALLOWED_IMAGE_MIME_TYPES,
  ["application/pdf", ".pdf"],
]);

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(currentDir, "../uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

function createStorage(mimeMap) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadsDir);
    },
    filename: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname).toLowerCase();
      const ext = rawExt || mimeMap.get(file.mimetype) || "";
      const random = crypto.randomBytes(6).toString("hex");
      cb(null, `${Date.now()}-${random}${ext}`);
    },
  });
}

function createUploader(mimeMap, errorMessage) {
  return multer({
    storage: createStorage(mimeMap),
    fileFilter: (_req, file, cb) => {
      if (!mimeMap.has(file.mimetype)) {
        const err = new Error(errorMessage);
        err.statusCode = 400;
        err.isUploadFilterError = true;
        return cb(err, false);
      }
      return cb(null, true);
    },
    limits: {
      fileSize: MAX_FILE_SIZE_BYTES,
    },
  });
}

export const upload = createUploader(
  ALLOWED_IMAGE_MIME_TYPES,
  "Unsupported file type. Only JPEG, PNG, and WebP images are allowed."
);

export const uploadMedia = createUploader(
  ALLOWED_MEDIA_MIME_TYPES,
  "Unsupported file type. Only JPEG, PNG, WebP images and PDF documents are allowed."
);

export default upload;
