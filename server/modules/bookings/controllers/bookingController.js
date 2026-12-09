/**
 * Bookings & Amenities controller managing amenity catalogs, split visibility controls
 * (audienceVisibility + listingVisibility), slot generation, weekly flat quotas,
 * atomic double-booking prevention (11000 -> 409), and cancellations.
 */
import Amenity, {
  AMENITY_AUDIENCE_VISIBILITIES,
  AMENITY_LISTING_VISIBILITIES,
} from "../models/Amenity.js";
import Booking from "../models/Booking.js";

function formatHourMinutes(totalMinutes) {
  const hrs = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mins = String(totalMinutes % 60).padStart(2, "0");
  return `${hrs}:${mins}`;
}

function parseHhMmToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
}

/**
 * Computes Monday..Sunday ISO date bounds (YYYY-MM-DD) for the week containing `dateStr`,
 * so per-flat weekly booking quotas are enforced consistently.
 */
function getWeekBounds(dateStr) {
  const target = new Date(`${dateStr}T00:00:00Z`);
  const utcDay = target.getUTCDay(); // 0 = Sun .. 6 = Sat
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;

  const monday = new Date(target);
  monday.setUTCDate(target.getUTCDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    weekStart: monday.toISOString().slice(0, 10),
    weekEnd: sunday.toISOString().slice(0, 10),
  };
}

/**
 * Validates independent amenity visibility fields when supplied in request payloads.
 */
function validateAmenityVisibilityFields({ audienceVisibility, listingVisibility }) {
  if (
    audienceVisibility !== undefined &&
    !AMENITY_AUDIENCE_VISIBILITIES.includes(audienceVisibility)
  ) {
    return `Invalid audienceVisibility. Allowed: ${AMENITY_AUDIENCE_VISIBILITIES.join(", ")}.`;
  }
  if (
    listingVisibility !== undefined &&
    !AMENITY_LISTING_VISIBILITIES.includes(listingVisibility)
  ) {
    return `Invalid listingVisibility. Allowed: ${AMENITY_LISTING_VISIBILITIES.join(", ")}.`;
  }
  return null;
}

/**
 * GET /api/bookings/amenities (and /api/amenities)
 * Admins see all amenities (optionally filtered by audienceVisibility / listingVisibility).
 * Residents and non-admins only see amenities with audienceVisibility="all_residents"
 * AND listingVisibility="active".
 */
export async function listAmenities(req, res, next) {
  try {
    const filter = {};

    if (req.user.role === "admin") {
      const { audienceVisibility, listingVisibility } = req.query;
      const validationError = validateAmenityVisibilityFields({
        audienceVisibility,
        listingVisibility,
      });
      if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
      }
      if (audienceVisibility) filter.audienceVisibility = audienceVisibility;
      if (listingVisibility) filter.listingVisibility = listingVisibility;
    } else {
      // Treat legacy records missing visibility fields as default "all_residents" + "active".
      filter.$and = [
        {
          $or: [
            { audienceVisibility: "all_residents" },
            { audienceVisibility: { $exists: false } },
          ],
        },
        {
          $or: [
            { listingVisibility: "active" },
            { listingVisibility: { $exists: false } },
          ],
        },
      ];
    }

    const amenities = await Amenity.find(filter).sort({ name: 1 });
    return res.status(200).json({ success: true, amenities });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/bookings/amenities (admin only)
 * Creates an amenity with independent audienceVisibility and listingVisibility settings.
 */
export async function createAmenity(req, res, next) {
  try {
    const {
      name,
      description,
      openHour,
      closeHour,
      slotDurationMins,
      maxBookingsPerFlatPerWeek,
      audienceVisibility,
      listingVisibility,
    } = req.body;

    if (!name || openHour === undefined || closeHour === undefined) {
      return res.status(400).json({
        success: false,
        message: "Amenity name, openHour, and closeHour are required.",
      });
    }

    if (Number(closeHour) <= Number(openHour)) {
      return res.status(400).json({
        success: false,
        message: "closeHour must be greater than openHour.",
      });
    }

    const visibilityError = validateAmenityVisibilityFields({
      audienceVisibility,
      listingVisibility,
    });
    if (visibilityError) {
      return res.status(400).json({ success: false, message: visibilityError });
    }

    const amenity = await Amenity.create({
      name: String(name).trim(),
      description: description ? String(description).trim() : "",
      openHour: Number(openHour),
      closeHour: Number(closeHour),
      slotDurationMins: slotDurationMins ? Number(slotDurationMins) : undefined,
      maxBookingsPerFlatPerWeek: maxBookingsPerFlatPerWeek
        ? Number(maxBookingsPerFlatPerWeek)
        : undefined,
      audienceVisibility: audienceVisibility || undefined,
      listingVisibility: listingVisibility || undefined,
    });

    return res.status(201).json({ success: true, amenity });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/bookings/amenities/:id/visibility (admin only)
 * Updates audienceVisibility and/or listingVisibility independently without altering schedules.
 */
export async function updateAmenityVisibility(req, res, next) {
  try {
    const { audienceVisibility, listingVisibility } = req.body;

    if (audienceVisibility === undefined && listingVisibility === undefined) {
      return res.status(400).json({
        success: false,
        message: "Provide audienceVisibility and/or listingVisibility to update.",
      });
    }

    const visibilityError = validateAmenityVisibilityFields({
      audienceVisibility,
      listingVisibility,
    });
    if (visibilityError) {
      return res.status(400).json({ success: false, message: visibilityError });
    }

    const amenity = await Amenity.findById(req.params.id);
    if (!amenity) {
      return res.status(404).json({
        success: false,
        message: "Amenity not found.",
      });
    }

    if (audienceVisibility !== undefined) {
      amenity.audienceVisibility = audienceVisibility;
    }
    if (listingVisibility !== undefined) {
      amenity.listingVisibility = listingVisibility;
    }

    await amenity.save();
    return res.status(200).json({ success: true, amenity });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/bookings/slots?amenityId=...&date=YYYY-MM-DD
 * Generates time slots between openHour and closeHour and marks booked ones.
 * Blocks residents from inspecting slots of committee-only or archived amenities.
 */
export async function getSlots(req, res, next) {
  try {
    const { amenityId, date } = req.query;
    if (!amenityId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      return res.status(400).json({
        success: false,
        message: "Valid amenityId and date (YYYY-MM-DD) query parameters are required.",
      });
    }

    const amenity = await Amenity.findById(amenityId);
    if (!amenity) {
      return res.status(404).json({
        success: false,
        message: "Amenity not found.",
      });
    }

    if (req.user.role !== "admin") {
      if (amenity.audienceVisibility !== "all_residents") {
        return res.status(403).json({
          success: false,
          message: "Forbidden: this amenity is restricted to committee visibility.",
        });
      }
      if (amenity.listingVisibility !== "active") {
        return res.status(400).json({
          success: false,
          message: "This amenity is currently archived and unavailable for booking.",
        });
      }
    }

    const activeBookings = await Booking.find({
      amenityId,
      date: String(date),
      status: "confirmed",
    }).select("startTime");

    const bookedStartTimes = new Set(activeBookings.map((b) => b.startTime));

    const slots = [];
    const startMin = amenity.openHour * 60;
    const endMin = amenity.closeHour * 60;
    const step = amenity.slotDurationMins;

    for (let cursor = startMin; cursor + step <= endMin; cursor += step) {
      const startTime = formatHourMinutes(cursor);
      const endTime = formatHourMinutes(cursor + step);
      slots.push({
        startTime,
        endTime,
        status: bookedStartTimes.has(startTime) ? "booked" : "available",
      });
    }

    return res.status(200).json({
      success: true,
      amenity,
      date: String(date),
      slots,
      bookedStartTimes: Array.from(bookedStartTimes),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/bookings
 * Residents see their own flat's bookings; admins see all bookings.
 */
export async function listBookings(req, res, next) {
  try {
    const filter = req.user.role === "admin" ? {} : { flatId: req.user.flatId };
    const bookings = await Booking.find(filter)
      .populate("amenityId", "name audienceVisibility listingVisibility")
      .populate("flatId", "block flatNumber")
      .sort({ date: -1, startTime: -1 });

    return res.status(200).json({ success: true, bookings });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/bookings (resident only)
 * Enforces flat ownership, active+resident-visible amenity checks, slot alignment,
 * weekly quota, and unique active slot invariant.
 */
export async function createBooking(req, res, next) {
  try {
    if (!req.user.flatId) {
      return res.status(400).json({
        success: false,
        message: "Resident account must be linked to a flat to book amenities.",
      });
    }

    const { amenityId, date, startTime, endTime } = req.body;
    if (!amenityId || !date || !startTime) {
      return res.status(400).json({
        success: false,
        message: "amenityId, date, and startTime are required.",
      });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !/^\d{2}:\d{2}$/.test(String(startTime))) {
      return res.status(400).json({
        success: false,
        message: "Invalid date (YYYY-MM-DD) or startTime (HH:mm) format.",
      });
    }

    const amenity = await Amenity.findById(amenityId);
    if (!amenity) {
      return res.status(404).json({
        success: false,
        message: "Amenity not found.",
      });
    }

    if (amenity.audienceVisibility !== "all_residents") {
      return res.status(403).json({
        success: false,
        message: "Forbidden: this amenity is restricted to committee visibility.",
      });
    }

    if (amenity.listingVisibility !== "active") {
      return res.status(400).json({
        success: false,
        message: "This amenity is archived and cannot accept new bookings.",
      });
    }

    const startMins = parseHhMmToMinutes(startTime);
    const openMins = amenity.openHour * 60;
    const closeMins = amenity.closeHour * 60;
    const derivedEndMins = startMins + amenity.slotDurationMins;

    if (
      startMins < openMins ||
      derivedEndMins > closeMins ||
      (startMins - openMins) % amenity.slotDurationMins !== 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Selected time does not align with amenity operating hours/slot duration.",
      });
    }

    const resolvedEndTime = endTime || formatHourMinutes(derivedEndMins);

    // Enforce weekly quota for this flat + amenity across confirmed bookings.
    const { weekStart, weekEnd } = getWeekBounds(String(date));
    const weeklyCount = await Booking.countDocuments({
      amenityId: amenity._id,
      flatId: req.user.flatId,
      status: "confirmed",
      date: { $gte: weekStart, $lte: weekEnd },
    });

    if (weeklyCount >= amenity.maxBookingsPerFlatPerWeek) {
      return res.status(400).json({
        success: false,
        message: `Weekly booking limit (${amenity.maxBookingsPerFlatPerWeek}) reached for ${amenity.name}.`,
      });
    }

    const booking = await Booking.create({
      amenityId: amenity._id,
      flatId: req.user.flatId,
      bookedBy: req.user.id,
      date: String(date),
      startTime: String(startTime),
      endTime: resolvedEndTime,
      status: "confirmed",
    });

    return res.status(201).json({ success: true, booking });
  } catch (err) {
    // Partial unique index violation means another active booking already holds this slot.
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This amenity slot is already booked.",
      });
    }
    return next(err);
  }
}

/**
 * PATCH /api/bookings/:id/cancel
 * Residents can cancel their own flat's booking; admins can cancel any booking.
 */
export async function cancelBooking(req, res, next) {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    if (
      req.user.role === "resident" &&
      String(booking.flatId) !== String(req.user.flatId)
    ) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: you can only cancel bookings for your own flat.",
      });
    }

    if (booking.status === "cancelled") {
      return res.status(400).json({
        success: false,
        message: "Booking is already cancelled.",
      });
    }

    booking.status = "cancelled";
    await booking.save();

    return res.status(200).json({ success: true, booking });
  } catch (err) {
    return next(err);
  }
}
