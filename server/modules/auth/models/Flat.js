/**
 * Mongoose model for residential flats in the Nivas community.
 * Enforces uniqueness per (block, flatNumber) pair so duplicate unit entries are prevented.
 */
import mongoose from "mongoose";

export const FLAT_OCCUPANCY_STATUSES = Object.freeze([
  "Vacant",
  "Owner Occupied",
  "Tenant Occupied",
]);

const flatSchema = new mongoose.Schema(
  {
    block: {
      type: String,
      required: [true, "Block is required"],
      trim: true,
    },
    flatNumber: {
      type: String,
      required: [true, "Flat number is required"],
      trim: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    ownerName: {
      type: String,
      trim: true,
      default: "",
    },
    occupancyStatus: {
      type: String,
      enum: FLAT_OCCUPANCY_STATUSES,
      default: "Vacant",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Compound unique index prevents two flats with the same number inside the same block.
flatSchema.index({ block: 1, flatNumber: 1 }, { unique: true });

const Flat = mongoose.model("Flat", flatSchema);
export default Flat;
