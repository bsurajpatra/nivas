/**
 * JWT Bearer authentication middleware for protected Nivas routes.
 * Verifies tokens strictly against env.jwtSecret (zero fallback secrets).
 */
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

/**
 * Extracts and verifies the Authorization Bearer token, attaching
 * `{ id, role, flatId }` onto `req.user`, or returning 401 on failure.
 */
export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Provide a Bearer token.",
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication token is empty.",
    });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    req.user = {
      id: payload.id,
      role: payload.role,
      flatId: payload.flatId || null,
    };
    return next();
  } catch (err) {
    const message =
      err.name === "TokenExpiredError"
        ? "Session expired. Please sign in again."
        : "Invalid authentication token.";
    return res.status(401).json({
      success: false,
      message,
    });
  }
}

export default authenticate;
