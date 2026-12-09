/**
 * Mongoose model for bookable community amenities (e.g., Badminton Court, Clubhouse).
 * Keeps amenity rules separate from notices and splits visibility into two independent
 * dimensions: audienceVisibility (who can access) and listingVisibility (active vs archived).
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
