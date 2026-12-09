/**
 * Mongoose model for residential flats in the Nivas community.
 * Enforces uniqueness per (block, flatNumber) pair so duplicate unit entries are prevented.
 */
import mongoose from "mongoose";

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
    ownerName: {
      type: String,
      required: [true, "Owner name is required"],
      trim: true,
    },
    sqFt: {
      type: Number,
      required: [true, "Square footage is required"],
      min: [100, "Square footage must be at least 100"],
    },
  },
  { timestamps: true }
);

// Compound unique index prevents two flats with the same number inside the same block.
flatSchema.index({ block: 1, flatNumber: 1 }, { unique: true });

const Flat = mongoose.model("Flat", flatSchema);
export default Flat;
