/**
 * Mongoose model for society-wide announcements and pinned alerts.
 * Includes automatic createdAt/updatedAt timestamps for chronological feed sorting.
 */
import mongoose from "mongoose";

export const NOTICE_CATEGORIES = Object.freeze([
  "General",
  "Maintenance",
  "Emergency",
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
