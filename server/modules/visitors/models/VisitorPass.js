/**
 * Mongoose model for resident-issued gate visitor passes.
 *
 * Allowed state transitions & permitted roles:
 *   Expected (resident) -> Checked In (guard) -> Checked Out (guard)
 *   Expected -> Expired (when validUntil elapses before check-in)
 */
import mongoose from "mongoose";

export const VISITOR_TYPES = Object.freeze([
  "Guest",
  "Delivery",
  "Cab",
  "Service",
  "Other",
]);

export const VISITOR_PASS_STATUSES = Object.freeze([
  "Expected",
  "Checked In",
  "Checked Out",
  "Expired",
]);

const visitorPassSchema = new mongoose.Schema(
  {
    flatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Flat",
      required: [true, "Flat reference is required"],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Creator reference is required"],
    },
    visitorName: {
      type: String,
      required: [true, "Visitor name is required"],
      trim: true,
    },
    visitorType: {
      type: String,
      enum: VISITOR_TYPES,
      required: [true, "Visitor type is required"],
    },
    passCode: {
      type: String,
      required: [true, "Pass code is required"],
      unique: true,
    },
    validFrom: {
      type: Date,
      required: [true, "validFrom timestamp is required"],
    },
    validUntil: {
      type: Date,
      required: [true, "validUntil timestamp is required"],
    },
    checkInAt: {
      type: Date,
      default: null,
    },
    checkOutAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: VISITOR_PASS_STATUSES,
      default: "Expected",
    },
  },
  { timestamps: true }
);

const VisitorPass = mongoose.model("VisitorPass", visitorPassSchema);
export default VisitorPass;
