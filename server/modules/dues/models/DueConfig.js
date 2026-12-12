/**
 * Singleton configuration model storing the society's default monthly maintenance amount.
 */
import mongoose from "mongoose";

export const DEFAULT_MONTHLY_DUE_KEY = "default_monthly_due";
export const DEFAULT_MONTHLY_DUE_AMOUNT = 3500;

const dueConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: DEFAULT_MONTHLY_DUE_KEY,
    },
    monthlyAmount: {
      type: Number,
      required: true,
      min: [0, "Monthly amount cannot be negative"],
      default: DEFAULT_MONTHLY_DUE_AMOUNT,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

const DueConfig = mongoose.model("DueConfig", dueConfigSchema);
export default DueConfig;
