/**
 * Mongoose model for Nivas user accounts across all four RBAC roles.
 * Links residents to a Flat while staff roles (admin, technician, guard) keep flatId null.
 */
import mongoose from "mongoose";

export const USER_ROLES = Object.freeze([
  "resident",
  "admin",
  "technician",
  "guard",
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
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
export default User;
