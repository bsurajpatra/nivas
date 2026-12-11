/**
 * Mongoose model for flat maintenance tickets and their audit timeline.
 *
 * Allowed state transitions & permitted roles:
 *   Open (resident) -> Assigned (admin) -> In Progress (technician)
 *     -> Resolved (technician) -> Verified (resident)
 */
import mongoose from "mongoose";

export const TICKET_CATEGORIES = Object.freeze([
  "Plumbing",
  "Electrical",
  "Carpentry",
  "Common Area",
  "Other",
]);

export const TICKET_STATUSES = Object.freeze([
  "Open",
  "Assigned",
  "In Progress",
  "Resolved",
  "Verified",
]);

const timelineEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: TICKET_STATUSES,
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    note: {
      type: String,
      default: "",
      trim: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const ticketSchema = new mongoose.Schema(
  {
    // Null for society-wide / common-area maintenance tickets raised by Admin.
    flatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Flat",
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Creator reference is required"],
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    // Tracks which admin assigned the technician so subsequent status updates
    // notify that responsible admin rather than broadcasting to every admin.
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    category: {
      type: String,
      enum: TICKET_CATEGORIES,
      required: [true, "Ticket category is required"],
    },
    title: {
      type: String,
      required: [true, "Ticket title is required"],
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Ticket description is required"],
      trim: true,
    },
    issueImageUrl: {
      type: String,
      default: "",
    },
    resolvedImageUrl: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: TICKET_STATUSES,
      default: "Open",
    },
    timeline: {
      type: [timelineEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

const Ticket = mongoose.model("Ticket", ticketSchema);
export default Ticket;
