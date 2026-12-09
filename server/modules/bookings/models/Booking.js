/**
 * Mongoose model for amenity slot reservations.
 * Uses a partial unique index to guarantee atomic double-booking protection for active slots.
 */
import mongoose from "mongoose";

export const BOOKING_STATUSES = Object.freeze(["confirmed", "cancelled"]);

const bookingSchema = new mongoose.Schema(
  {
    amenityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Amenity",
      required: [true, "Amenity reference is required"],
    },
    flatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Flat",
      required: [true, "Flat reference is required"],
    },
    bookedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Booking user reference is required"],
    },
    // Stored as ISO calendar date (YYYY-MM-DD) and 24h slot bounds (HH:mm).
    date: {
      type: String,
      required: [true, "Booking date is required"],
    },
    startTime: {
      type: String,
      required: [true, "Slot startTime is required"],
    },
    endTime: {
      type: String,
      required: [true, "Slot endTime is required"],
    },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: "confirmed",
    },
  },
  { timestamps: true }
);

// Partial unique index prevents concurrent double-booking for the same active slot
// while allowing cancelled slots to be booked again without conflict.
bookingSchema.index(
  { amenityId: 1, date: 1, startTime: 1 },
  { unique: true, partialFilterExpression: { status: "confirmed" } }
);

const Booking = mongoose.model("Booking", bookingSchema);
export default Booking;
