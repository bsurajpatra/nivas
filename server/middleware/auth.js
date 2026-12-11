/**
 * JWT Bearer authentication middleware for protected Nivas routes.
 * Verifies tokens strictly against env.jwtSecret (zero fallback secrets).
 */
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import User from "../modules/auth/models/User.js";

/**
 * Extracts and verifies the Authorization Bearer token, validates that the user
 * account is still active in MongoDB, and attaches live `{ id, role, flatId }`
 * onto `req.user`, returning 401/403 on failure.
 */
export async function authenticate(req, res, next) {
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
    const liveUser = await User.findById(payload.id).select(
      "role flatId isActive createdAt"
    );
    if (!liveUser) {
      return res.status(401).json({
        success: false,
        message: "Account no longer exists. Please sign in again.",
      });
    }
    if (liveUser.isActive === false) {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_DEACTIVATED",
        message: "Your account has been deactivated. Contact the society admin.",
      });
    }

    req.user = {
      id: liveUser._id.toString(),
      role: liveUser.role,
      flatId: liveUser.flatId ? liveUser.flatId.toString() : null,
      createdAt: liveUser.createdAt || null,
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
