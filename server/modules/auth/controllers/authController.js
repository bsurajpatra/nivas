/**
 * Auth controller handling registration, JWT login, current profile lookup,
 * profile/avatar updates, password changes, and Nodemailer-backed forgot/reset password.
 * Signs tokens and reads reset expiry strictly from config/env.js (zero fallbacks).
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../../config/env.js";
import { emitMailEvent, MAIL_EVENTS } from "../../../config/mailBus.js";
import Flat from "../models/Flat.js";
import User, { USER_ROLES } from "../models/User.js";

const BCRYPT_SALT_ROUNDS = 10;
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(currentDir, "../../../uploads");

async function removeUploadedFileIfLocal(fileUrl) {
  if (!fileUrl || !fileUrl.startsWith("/uploads/")) return;
  const safeName = path.basename(fileUrl);
  const fullPath = path.join(uploadsDir, safeName);
  try {
    await fs.unlink(fullPath);
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
}

function signAuthToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      flatId: user.flatId ? user.flatId.toString() : null,
    },
    env.jwtSecret,
    { expiresIn: "7d" }
  );
}

function sanitizeUser(userDoc) {
  return {
    id: userDoc._id,
    name: userDoc.name,
    email: userDoc.email,
    phone: userDoc.phone || "",
    avatarUrl: userDoc.avatarUrl || "",
    role: userDoc.role,
    flatId: userDoc.flatId || null,
  };
}

function hashResetToken(rawToken) {
  return crypto
    .createHash("sha256")
    .update(String(rawToken).trim())
    .digest("hex");
}

/**
 * POST /api/auth/register
 * Registers a user (defaulting to "resident") and enforces flatId for residents.
 */
export async function register(req, res, next) {
  try {
    const { name, email, password, role = "resident", flatId = null } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email, and password are required.",
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters.",
      });
    }

    if (!USER_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: `Invalid role. Allowed roles: ${USER_ROLES.join(", ")}.`,
      });
    }

    if (role === "resident") {
      if (!flatId) {
        return res.status(400).json({
          success: false,
          message: "flatId is required when registering a resident.",
        });
      }
      const flatExists = await Flat.exists({ _id: flatId });
      if (!flatExists) {
        return res.status(404).json({
          success: false,
          message: "Referenced flat does not exist.",
        });
      }
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(String(password), BCRYPT_SALT_ROUNDS);
    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      flatId: role === "resident" ? flatId : null,
    });

    const token = signAuthToken(user);
    return res.status(201).json({
      success: true,
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/login
 * Authenticates credentials against passwordHash and returns a 7-day JWT + user profile.
 */
export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).populate("flatId");
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }
    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_DEACTIVATED",
        message: "Your account has been deactivated. Contact the society admin.",
      });
    }

    const passwordMatches = await bcrypt.compare(String(password), user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    // Re-issue token using raw flat ObjectId even when flatId is populated.
    const token = jwt.sign(
      {
        id: user._id.toString(),
        role: user.role,
        flatId: user.flatId?._id ? user.flatId._id.toString() : null,
      },
      env.jwtSecret,
      { expiresIn: "7d" }
    );

    return res.status(200).json({
      success: true,
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/forgot-password
 * Generates a random 32-byte hex reset token, saves its SHA-256 hash + expiry on the user,
 * emails the reset link via Nodemailer, and returns a uniform 200 response to avoid user enumeration.
 */
export async function forgotPassword(req, res, next) {
  try {
    const rawEmail = req.body?.email;
    if (!rawEmail || typeof rawEmail !== "string" || !rawEmail.trim()) {
      return res.status(400).json({
        success: false,
        message: "Email address is required.",
      });
    }

    const normalizedEmail = rawEmail.trim().toLowerCase();
    const user = await User.findOne({
      email: normalizedEmail,
      isActive: { $ne: false },
    });

    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      user.resetPasswordTokenHash = hashResetToken(rawToken);
      user.resetPasswordExpiresAt = new Date(
        Date.now() + env.resetTokenExpiryMins * 60 * 1000
      );
      await user.save();

      // Dispatch forgot-password email via the central event-driven mail bus.
      emitMailEvent(MAIL_EVENTS.FORGOT_PASSWORD, {
        to: user.email,
        name: user.name,
        rawToken,
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "If an account with that email exists, a password reset link has been sent.",
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/reset-password
 * Validates the raw token's SHA-256 hash and unexpired timestamp, hashes the new password,
 * and clears resetPasswordTokenHash / resetPasswordExpiresAt so tokens are single-use.
 */
export async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Reset token and newPassword are required.",
      });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters.",
      });
    }

    const tokenHash = hashResetToken(token);
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Reset token is invalid or has expired.",
      });
    }
    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_DEACTIVATED",
        message: "Your account has been deactivated. Contact the society admin.",
      });
    }

    const wasInviteSetup = user.invitePending === true;

    user.passwordHash = await bcrypt.hash(String(newPassword), BCRYPT_SALT_ROUNDS);
    user.invitePending = false;
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    await user.save();

    if (user.email) {
      emitMailEvent(
        wasInviteSetup
          ? MAIL_EVENTS.PASSWORD_SETUP_SUCCESS
          : MAIL_EVENTS.PASSWORD_RESET_SUCCESS,
        {
          to: user.email,
          name: user.name,
          role: user.role,
        }
      );
    }

    return res.status(200).json({
      success: true,
      message: wasInviteSetup
        ? "Account activated and password set successfully. You can now sign in."
        : "Password has been reset successfully. You can now sign in.",
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/auth/me
 * Returns the authenticated user's profile with populated flat details.
 */
export async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user.id)
      .select("-passwordHash")
      .populate("flatId");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/auth/profile
 * Updates the authenticated user's display name, phone number, and optional avatar upload.
 */
export async function updateProfile(req, res, next) {
  try {
    const { name, phone } = req.body;
    if (name === undefined && phone === undefined && !req.file) {
      return res.status(400).json({
        success: false,
        message: "Provide name, phone, or an avatar image to update.",
      });
    }

    const user = await User.findById(req.user.id).populate("flatId");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (!trimmedName) {
        return res.status(400).json({
          success: false,
          message: "Name cannot be empty.",
        });
      }
      user.name = trimmedName;
    }

    if (phone !== undefined) {
      const trimmedPhone = String(phone).trim();
      if (trimmedPhone.length > 20) {
        return res.status(400).json({
          success: false,
          message: "Phone number must be 20 characters or fewer.",
        });
      }
      user.phone = trimmedPhone;
    }

    if (req.file) {
      await removeUploadedFileIfLocal(user.avatarUrl);
      user.avatarUrl = `/uploads/${req.file.filename}`;
    }

    await user.save();
    return res.status(200).json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/auth/avatar
 * Dedicated profile photo upload endpoint backed by shared 5 MB image-only Multer config.
 */
export async function updateAvatar(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select an image file (JPEG, PNG, or WebP) to upload.",
      });
    }

    const user = await User.findById(req.user.id).populate("flatId");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    await removeUploadedFileIfLocal(user.avatarUrl);
    user.avatarUrl = `/uploads/${req.file.filename}`;
    await user.save();

    return res.status(200).json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/auth/avatar
 * Removes the authenticated user's uploaded profile photo and restores default avatar state.
 */
export async function removeAvatar(req, res, next) {
  try {
    const user = await User.findById(req.user.id).populate("flatId");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    await removeUploadedFileIfLocal(user.avatarUrl);
    user.avatarUrl = "";
    await user.save();

    return res.status(200).json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/auth/change-password
 * Verifies currentPassword via bcryptjs and replaces passwordHash with the new password.
 * Returns 400 (rather than 401) on wrong currentPassword so active sessions stay intact.
 */
export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "currentPassword and newPassword are required.",
      });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters.",
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const matches = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!matches) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    user.passwordHash = await bcrypt.hash(String(newPassword), BCRYPT_SALT_ROUNDS);
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password updated successfully.",
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/auth/technicians
 * Lists technician accounts for admin ticket assignment dropdowns.
 */
export async function listTechnicians(_req, res, next) {
  try {
    const technicians = await User.find({
      role: "technician",
      isActive: { $ne: false },
    })
      .select("_id name email role")
      .sort({ name: 1 });

    return res.status(200).json({
      success: true,
      technicians,
    });
  } catch (err) {
    return next(err);
  }
}
