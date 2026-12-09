/**
 * Shared Multer configuration for image uploads saved under server/uploads/.
 * Enforces an image-only MIME allowlist (JPEG, PNG, WebP) and a 5 MB file-size cap.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB upload cap

// Only allow safe web-renderable raster image formats.
const ALLOWED_MIME_TYPES = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(currentDir, "../uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const rawExt = path.extname(file.originalname).toLowerCase();
    const ext = rawExt || ALLOWED_MIME_TYPES.get(file.mimetype) || "";
    const random = crypto.randomBytes(6).toString("hex");
    cb(null, `${Date.now()}-${random}${ext}`);
  },
});

function fileFilter(_req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    const err = new Error(
      "Unsupported file type. Only JPEG, PNG, and WebP images are allowed."
    );
    err.statusCode = 400;
    err.isUploadFilterError = true;
    return cb(err, false);
  }
  return cb(null, true);
}

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
});

export default upload;
