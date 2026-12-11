/**
 * Mongoose model for society-wide announcements and pinned alerts.
 * Kept strictly separate from amenities and splits visibility into two independent
 * options:
 *   1) audienceVisibility: target role scope (defaults to "all_society" across all roles)
 *   2) listingVisibility: publication lifecycle ("published" | "draft" | "hidden")
 */
import mongoose from "mongoose";

export const NOTICE_CATEGORIES = Object.freeze([
  "General",
  "Maintenance",
  "Emergency",
]);

export const NOTICE_AUDIENCE_VISIBILITIES = Object.freeze([
  "all_society",
  "all_residents",
  "residents_and_staff",
  "admins_only",
]);

export const NOTICE_LISTING_VISIBILITIES = Object.freeze([
  "published",
  "draft",
  "hidden",
]);

const noticeSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Notice title is required"],
      trim: true,
    },
    body: {
      type: String,
      required: [true, "Notice body is required"],
      trim: true,
    },
    category: {
      type: String,
      enum: NOTICE_CATEGORIES,
      default: "General",
    },
    pinned: {
      type: Boolean,
      default: false,
    },
    // Audience / scope visibility: defaults to society-wide across resident, admin, technician, and guard.
    audienceVisibility: {
      type: String,
      enum: NOTICE_AUDIENCE_VISIBILITIES,
      default: "all_society",
    },
    // Listing / publication visibility: controls draft, published, or hidden feed status.
    listingVisibility: {
      type: String,
      enum: NOTICE_LISTING_VISIBILITIES,
      default: "published",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Author reference is required"],
    },
    attachmentUrl: {
      type: String,
      default: "",
    },
    attachmentName: {
      type: String,
      default: "",
    },
    attachmentMimeType: {
      type: String,
      default: "",
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    // Guards against duplicate email broadcasts when editing/pinning already-published notices.
    publishedNotificationSent: {
      type: Boolean,
      default: false,
    },
    // Tracks user IDs who have explicitly marked this notice as read.
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  { timestamps: true }
);

const Notice = mongoose.model("Notice", noticeSchema);
export default Notice;
