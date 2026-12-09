/**
 * Centralized Express error-handling middleware returning uniform `{ success: false, message }` JSON.
 * Maps Mongoose validation/cast/duplicate errors, JWT errors, and Multer upload errors to HTTP status codes.
 */
import multer from "multer";

export function errorHandler(err, _req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // Mongoose schema validation failure -> 400 Bad Request
  if (err.name === "ValidationError") {
    const details = Object.values(err.errors || {})
      .map((item) => item.message)
      .join("; ");
    return res.status(400).json({
      success: false,
      message: details || "Validation failed.",
    });
  }

  // MongoDB duplicate unique index violation (code 11000) -> 409 Conflict
  if (err.code === 11000) {
    const fields = Object.keys(err.keyValue || {});
    const fieldLabel = fields.length > 0 ? fields.join(", ") : "field";
    return res.status(409).json({
      success: false,
      message: `Duplicate value for ${fieldLabel}.`,
    });
  }

  // Mongoose invalid ObjectId / type cast failure -> 400 Bad Request
  if (err.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: `Invalid ${err.path}: ${err.value}`,
    });
  }

  // JWT verification/expiration errors -> 401 Unauthorized
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    return res.status(401).json({
      success: false,
      message:
        err.name === "TokenExpiredError"
          ? "Session expired. Please sign in again."
          : "Invalid authentication token.",
    });
  }

  // Multer size/field errors and fileFilter MIME rejections -> 400 Bad Request
  if (err instanceof multer.MulterError || err.isUploadFilterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Uploaded file exceeds the 5 MB size limit."
        : err.message || "File upload failed.";
    return res.status(400).json({
      success: false,
      message,
    });
  }

  const statusCode =
    Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : Number.isInteger(err.status) && err.status >= 400 && err.status < 600
        ? err.status
        : 500;

  return res.status(statusCode).json({
    success: false,
    message: err.message || "Internal server error.",
  });
}

export default errorHandler;
