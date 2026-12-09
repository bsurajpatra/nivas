/**
 * Auth controller handling user registration, JWT login, current profile lookup,
 * profile updates (name/phone), password changes, and admin technician listing.
 * Signs tokens strictly with env.jwtSecret.
 */
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../../config/env.js";
import Flat from "../models/Flat.js";
import User, { USER_ROLES } from "../models/User.js";

const BCRYPT_SALT_ROUNDS = 10;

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
    role: userDoc.role,
    flatId: userDoc.flatId || null,
  };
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
 * Updates the authenticated user's display name and/or phone number.
 */
export async function updateProfile(req, res, next) {
  try {
    const { name, phone } = req.body;
    if (name === undefined && phone === undefined) {
      return res.status(400).json({
        success: false,
        message: "Provide name and/or phone to update.",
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
    const technicians = await User.find({ role: "technician" })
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
