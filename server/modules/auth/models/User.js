/**
 * Mongoose model for Nivas user accounts across all four RBAC roles.
 * Links residents to a Flat while staff roles keep flatId null, and stores
 * profile avatarUrl plus SHA-256 hashed password reset tokens with expiry.
 */
import mongoose from "mongoose";

export const USER_ROLES = Object.freeze([
  "resident",
  "admin",
  "technician",
  "guard",
]);

export const RESIDENCY_TYPES = Object.freeze([
  "Owner",
  "Tenant",
  "Family",
]);

export const STAFF_DEPARTMENTS = Object.freeze([
  "General Maintenance",
  "Plumbing",
  "Electrical",
  "Carpentry",
  "Housekeeping",
  "Main Gate",
  "Patrol & CCTV",
  "Visitor Desk",
  "Society Administration",
  "Finance & Dues",
  "Facility Management",
  "Operations",
]);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    avatarUrl: {
      type: String,
      trim: true,
      default: "",
    },
    passwordHash: {
      type: String,
      required: [true, "Password hash is required"],
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: [true, "Role is required"],
    },
    flatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Flat",
      default: null,
    },
    residencyType: {
      type: String,
      enum: [...RESIDENCY_TYPES, ""],
      default: "",
    },
    department: {
      type: String,
      enum: [...STAFF_DEPARTMENTS, ""],
      default: "",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    invitePending: {
      type: Boolean,
      default: false,
    },
    // Store only the SHA-256 digest of the reset token so DB leaks cannot hijack resets.
    resetPasswordTokenHash: {
      type: String,
      default: null,
    },
    resetPasswordExpiresAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
export default User;
