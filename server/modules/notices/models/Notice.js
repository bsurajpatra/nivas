/**
 * Mongoose model for society-wide announcements and pinned alerts.
 * Kept strictly separate from amenities and splits visibility into two independent
 * options: audienceVisibility (target audience) and listingVisibility (publication state).
 */
import mongoose from "mongoose";

export const NOTICE_CATEGORIES = Object.freeze([
  "General",
  "Maintenance",
  "Emergency",
]);

export const NOTICE_AUDIENCE_VISIBILITIES = Object.freeze([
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
    // Audience / scope visibility: determines which roles can read the notice when published.
    audienceVisibility: {
      type: String,
      enum: NOTICE_AUDIENCE_VISIBILITIES,
      default: "all_residents",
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
  },
  { timestamps: true }
);

const Notice = mongoose.model("Notice", noticeSchema);
export default Notice;
