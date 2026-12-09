/**
 * Mongoose model for bookable community amenities (e.g., Badminton Court, Clubhouse).
 * Stores operating hours, slot duration, and weekly per-flat booking quota invariants.
 */
import mongoose from "mongoose";

const amenitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Amenity name is required"],
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    openHour: {
      type: Number,
      required: [true, "Opening hour is required"],
      min: 0,
      max: 23,
    },
    closeHour: {
      type: Number,
      required: [true, "Closing hour is required"],
      min: 1,
      max: 24,
    },
    slotDurationMins: {
      type: Number,
      default: 60,
      min: 15,
    },
    maxBookingsPerFlatPerWeek: {
      type: Number,
      default: 2,
      min: 1,
    },
  },
  { timestamps: true }
);

const Amenity = mongoose.model("Amenity", amenitySchema);
export default Amenity;
