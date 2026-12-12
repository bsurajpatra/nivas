/**
 * Mongoose model for monthly flat maintenance dues and payment status.
 * Enforces one billing record per (flatId, billingMonth) via a compound unique index.
 */
import mongoose from "mongoose";

export const DUE_STATUSES = Object.freeze(["Pending", "Paid", "Overdue"]);

const dueSchema = new mongoose.Schema(
  {
    flatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Flat",
      required: [true, "Flat reference is required"],
    },
    // Stored as YYYY-MM (e.g., "2026-12").
    billingMonth: {
      type: String,
      required: [true, "Billing month is required"],
    },
    amount: {
      type: Number,
      required: [true, "Due amount is required"],
      min: [0, "Due amount cannot be negative"],
    },
    status: {
      type: String,
      enum: DUE_STATUSES,
      default: "Pending",
    },
    paidAt: {
      type: Date,
      default: null,
    },
    transactionRef: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

// Compound unique index ensures at most one due record exists per flat per billing month.
dueSchema.index({ flatId: 1, billingMonth: 1 }, { unique: true });
dueSchema.index({ billingMonth: 1, status: 1 });
dueSchema.index({ status: 1 });

const Due = mongoose.model("Due", dueSchema);
export default Due;
