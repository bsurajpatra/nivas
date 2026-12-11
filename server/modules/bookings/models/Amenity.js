/**
 * Mongoose model for bookable community amenities (e.g., Badminton Court, Clubhouse).
 * Keeps amenity rules separate from notices and supports:
 *   - Hour + minute operating window (openHour/openMinute .. closeHour/closeMinute)
 *   - Selectable operating weekdays (availableDays)
 *   - Monthly per-flat/member booking quota (maxBookingsPerFlatPerMonth)
 *   - Operational Active / Paused state (operationalStatus + pauseReason)
 *   - Photo upload (imageUrl) and split visibility (audienceVisibility + listingVisibility)
 */
import mongoose from "mongoose";

export const AMENITY_AUDIENCE_VISIBILITIES = Object.freeze([
  "all_residents",
  "committee_only",
]);

export const AMENITY_LISTING_VISIBILITIES = Object.freeze([
  "active",
  "archived",
]);

export const AMENITY_OPERATIONAL_STATUSES = Object.freeze([
  "active",
  "paused",
]);

export const AMENITY_WEEKDAYS = Object.freeze([
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
]);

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
    imageUrl: {
      type: String,
      default: "",
    },
    openHour: {
      type: Number,
      required: [true, "Opening hour is required"],
      min: 0,
      max: 23,
    },
    openMinute: {
      type: Number,
      default: 0,
      min: 0,
      max: 59,
    },
    closeHour: {
      type: Number,
      required: [true, "Closing hour is required"],
      min: 0,
      max: 24,
    },
    closeMinute: {
      type: Number,
      default: 0,
      min: 0,
      max: 59,
    },
    slotDurationMins: {
      type: Number,
      default: 60,
      min: 15,
      max: 480,
    },
    availableDays: {
      type: [String],
      enum: AMENITY_WEEKDAYS,
      default: () => [...AMENITY_WEEKDAYS],
    },
    maxBookingsPerFlatPerMonth: {
      type: Number,
      default: 4,
      min: 1,
    },
    // Retained for backward compatibility with existing seeded records.
    maxBookingsPerFlatPerWeek: {
      type: Number,
      default: 2,
      min: 1,
    },
    // Operational state: allows pausing bookings during maintenance without archiving.
    operationalStatus: {
      type: String,
      enum: AMENITY_OPERATIONAL_STATUSES,
      default: "active",
    },
    pauseReason: {
      type: String,
      default: "",
      trim: true,
    },
    // Audience / scope visibility: controls which user groups may view and book this amenity.
    audienceVisibility: {
      type: String,
      enum: AMENITY_AUDIENCE_VISIBILITIES,
      default: "all_residents",
    },
    // Listing / publication visibility: controls whether the amenity is active or archived.
    listingVisibility: {
      type: String,
      enum: AMENITY_LISTING_VISIBILITIES,
      default: "active",
    },
  },
  { timestamps: true }
);

const Amenity = mongoose.model("Amenity", amenitySchema);
export default Amenity;
