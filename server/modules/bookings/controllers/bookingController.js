/**
 * Bookings & Amenities controller managing amenity catalogs, schedules with
 * hour+minute precision, weekday availability, operational pause states, photos,
 * split visibility controls, monthly flat quotas, atomic double-booking prevention,
 * and cancellations.
 */
import mongoose from "mongoose";
import {
  buildPaginationMeta,
  parsePaginationQuery,
} from "../../../utils/pagination.js";
import Amenity, {
  AMENITY_AUDIENCE_VISIBILITIES,
  AMENITY_LISTING_VISIBILITIES,
  AMENITY_OPERATIONAL_STATUSES,
  AMENITY_WEEKDAYS,
} from "../models/Amenity.js";
import Booking from "../models/Booking.js";

const UTC_DAY_TO_CODE = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatHourMinutes(totalMinutes) {
  const hrs = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mins = String(totalMinutes % 60).padStart(2, "0");
  return `${hrs}:${mins}`;
}

function parseHhMmToMinutes(hhmm) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!match) return null;
  const h = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  if (h < 0 || h > 24 || m < 0 || m > 59 || (h === 24 && m !== 0)) {
    return null;
  }
  return { hour: h, minute: m, totalMinutes: h * 60 + m };
}

function getAmenityOpenMins(amenity) {
  return Number(amenity.openHour || 0) * 60 + Number(amenity.openMinute || 0);
}

function getAmenityCloseMins(amenity) {
  return Number(amenity.closeHour || 0) * 60 + Number(amenity.closeMinute || 0);
}

function getWeekdayCode(dateStr) {
  const target = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(target.getTime())) return null;
  return UTC_DAY_TO_CODE[target.getUTCDay()];
}

function getMonthBounds(dateStr) {
  const monthPrefix = String(dateStr).slice(0, 7);
  return {
    monthStart: `${monthPrefix}-01`,
    monthEnd: `${monthPrefix}-31`,
  };
}

function parseAvailableDays(rawDays) {
  if (rawDays === undefined) return undefined;
  let list = rawDays;
  if (typeof rawDays === "string") {
    const trimmed = rawDays.trim();
    if (trimmed.startsWith("[")) {
      try {
        list = JSON.parse(trimmed);
      } catch {
        return { error: "availableDays must be a valid JSON array of weekdays." };
      }
    } else {
      list = trimmed
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  if (!Array.isArray(list) || list.length === 0) {
    return { error: "Select at least one operating weekday." };
  }
  const deduped = [...new Set(list)];
  const invalid = deduped.filter((day) => !AMENITY_WEEKDAYS.includes(day));
  if (invalid.length > 0) {
    return {
      error: `Invalid weekday(s): ${invalid.join(", ")}. Allowed: ${AMENITY_WEEKDAYS.join(", ")}.`,
    };
  }
  return { days: deduped };
}

/**
 * Validates independent amenity visibility and operational fields.
 */
function validateAmenityStatusFields({
  audienceVisibility,
  listingVisibility,
  operationalStatus,
}) {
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
  if (
    operationalStatus !== undefined &&
    !AMENITY_OPERATIONAL_STATUSES.includes(operationalStatus)
  ) {
    return `Invalid operationalStatus. Allowed: ${AMENITY_OPERATIONAL_STATUSES.join(", ")}.`;
  }
  return null;
}

function resolveTimeFields(body, fallbackAmenity = null) {
  let openHour = fallbackAmenity ? Number(fallbackAmenity.openHour) : undefined;
  let openMinute = fallbackAmenity ? Number(fallbackAmenity.openMinute || 0) : 0;
  let closeHour = fallbackAmenity ? Number(fallbackAmenity.closeHour) : undefined;
  let closeMinute = fallbackAmenity ? Number(fallbackAmenity.closeMinute || 0) : 0;

  if (body.openTime !== undefined) {
    const parsedOpen = parseHhMmToMinutes(body.openTime);
    if (!parsedOpen || parsedOpen.hour > 23) {
      return { error: "openTime must be a valid HH:mm time (00:00 to 23:59)." };
    }
    openHour = parsedOpen.hour;
    openMinute = parsedOpen.minute;
  } else {
    if (body.openHour !== undefined) openHour = Number(body.openHour);
    if (body.openMinute !== undefined) openMinute = Number(body.openMinute);
  }

  if (body.closeTime !== undefined) {
    const parsedClose = parseHhMmToMinutes(body.closeTime);
    if (!parsedClose) {
      return { error: "closeTime must be a valid HH:mm time (up to 24:00)." };
    }
    closeHour = parsedClose.hour;
    closeMinute = parsedClose.minute;
  } else {
    if (body.closeHour !== undefined) closeHour = Number(body.closeHour);
    if (body.closeMinute !== undefined) closeMinute = Number(body.closeMinute);
  }

  if (
    !Number.isInteger(openHour) ||
    openHour < 0 ||
    openHour > 23 ||
    !Number.isInteger(openMinute) ||
    openMinute < 0 ||
    openMinute > 59
  ) {
    return { error: "Invalid opening hour or minute." };
  }

  if (
    !Number.isInteger(closeHour) ||
    closeHour < 0 ||
    closeHour > 24 ||
    !Number.isInteger(closeMinute) ||
    closeMinute < 0 ||
    closeMinute > 59 ||
    (closeHour === 24 && closeMinute !== 0)
  ) {
    return { error: "Invalid closing hour or minute." };
  }

  const openTotal = openHour * 60 + openMinute;
  const closeTotal = closeHour * 60 + closeMinute;
  if (closeTotal <= openTotal) {
    return { error: "Closing time must be later than opening time." };
  }

  return { openHour, openMinute, closeHour, closeMinute };
}

/**
 * GET /api/bookings/amenities (and /api/amenities)
 * Admins see all amenities (optionally filtered by visibility/status).
 * Residents and non-admins see amenities with audienceVisibility="all_residents"
 * AND listingVisibility="active" (including paused amenities so residents see the pause notice).
 */
export async function listAmenities(req, res, next) {
  try {
    const filter = {};

    if (req.user.role === "admin") {
      const { audienceVisibility, listingVisibility, operationalStatus } = req.query;
      const validationError = validateAmenityStatusFields({
        audienceVisibility,
        listingVisibility,
        operationalStatus,
      });
      if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
      }
      if (audienceVisibility) filter.audienceVisibility = audienceVisibility;
      if (listingVisibility) filter.listingVisibility = listingVisibility;
      if (operationalStatus) filter.operationalStatus = operationalStatus;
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
 * Creates an amenity with hour+minute schedule, weekdays, monthly quota,
 * operational status (active/paused), optional photo, and visibility settings.
 */
export async function createAmenity(req, res, next) {
  try {
    const {
      name,
      description,
      slotDurationMins,
      availableDays,
      maxBookingsPerFlatPerMonth,
      maxBookingsPerFlatPerWeek,
      operationalStatus,
      pauseReason,
      audienceVisibility,
      listingVisibility,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        success: false,
        message: "Amenity name is required.",
      });
    }

    const timeResult = resolveTimeFields(req.body);
    if (timeResult.error) {
      return res.status(400).json({ success: false, message: timeResult.error });
    }

    const daysResult = parseAvailableDays(availableDays);
    if (daysResult?.error) {
      return res.status(400).json({ success: false, message: daysResult.error });
    }

    const statusError = validateAmenityStatusFields({
      audienceVisibility,
      listingVisibility,
      operationalStatus,
    });
    if (statusError) {
      return res.status(400).json({ success: false, message: statusError });
    }

    const parsedDuration =
      slotDurationMins !== undefined ? Number(slotDurationMins) : 60;
    if (!Number.isInteger(parsedDuration) || parsedDuration < 15 || parsedDuration > 480) {
      return res.status(400).json({
        success: false,
        message: "slotDurationMins must be an integer between 15 and 480 minutes.",
      });
    }

    const parsedMonthlyCap =
      maxBookingsPerFlatPerMonth !== undefined
        ? Number(maxBookingsPerFlatPerMonth)
        : 4;
    if (!Number.isInteger(parsedMonthlyCap) || parsedMonthlyCap < 1) {
      return res.status(400).json({
        success: false,
        message: "maxBookingsPerFlatPerMonth must be at least 1.",
      });
    }

    const amenity = await Amenity.create({
      name: String(name).trim(),
      description: description ? String(description).trim() : "",
      imageUrl: req.file ? `/uploads/${req.file.filename}` : "",
      openHour: timeResult.openHour,
      openMinute: timeResult.openMinute,
      closeHour: timeResult.closeHour,
      closeMinute: timeResult.closeMinute,
      slotDurationMins: parsedDuration,
      availableDays: daysResult?.days || [...AMENITY_WEEKDAYS],
      maxBookingsPerFlatPerMonth: parsedMonthlyCap,
      ...(maxBookingsPerFlatPerWeek
        ? { maxBookingsPerFlatPerWeek: Number(maxBookingsPerFlatPerWeek) }
        : {}),
      operationalStatus: operationalStatus || "active",
      pauseReason: pauseReason ? String(pauseReason).trim() : "",
      audienceVisibility: audienceVisibility || "all_residents",
      listingVisibility: listingVisibility || "active",
    });

    return res.status(201).json({ success: true, amenity });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/bookings/amenities/:id (admin only)
 * Updates amenity configuration, schedule, weekdays, monthly quota,
 * operational pause state, photo, and visibility options.
 */
export async function updateAmenity(req, res, next) {
  try {
    const amenity = await Amenity.findById(req.params.id);
    if (!amenity) {
      return res.status(404).json({
        success: false,
        message: "Amenity not found.",
      });
    }

    const {
      name,
      description,
      slotDurationMins,
      availableDays,
      maxBookingsPerFlatPerMonth,
      operationalStatus,
      pauseReason,
      audienceVisibility,
      listingVisibility,
      removeImage,
    } = req.body;

    const statusError = validateAmenityStatusFields({
      audienceVisibility,
      listingVisibility,
      operationalStatus,
    });
    if (statusError) {
      return res.status(400).json({ success: false, message: statusError });
    }

    const timeResult = resolveTimeFields(req.body, amenity);
    if (timeResult.error) {
      return res.status(400).json({ success: false, message: timeResult.error });
    }

    const daysResult = parseAvailableDays(availableDays);
    if (daysResult?.error) {
      return res.status(400).json({ success: false, message: daysResult.error });
    }

    if (slotDurationMins !== undefined) {
      const parsedDuration = Number(slotDurationMins);
      if (!Number.isInteger(parsedDuration) || parsedDuration < 15 || parsedDuration > 480) {
        return res.status(400).json({
          success: false,
          message: "slotDurationMins must be an integer between 15 and 480 minutes.",
        });
      }
      amenity.slotDurationMins = parsedDuration;
    }

    if (maxBookingsPerFlatPerMonth !== undefined) {
      const parsedMonthlyCap = Number(maxBookingsPerFlatPerMonth);
      if (!Number.isInteger(parsedMonthlyCap) || parsedMonthlyCap < 1) {
        return res.status(400).json({
          success: false,
          message: "maxBookingsPerFlatPerMonth must be at least 1.",
        });
      }
      amenity.maxBookingsPerFlatPerMonth = parsedMonthlyCap;
    }

    if (name !== undefined && String(name).trim()) {
      amenity.name = String(name).trim();
    }
    if (description !== undefined) {
      amenity.description = String(description).trim();
    }

    amenity.openHour = timeResult.openHour;
    amenity.openMinute = timeResult.openMinute;
    amenity.closeHour = timeResult.closeHour;
    amenity.closeMinute = timeResult.closeMinute;

    if (daysResult?.days) {
      amenity.availableDays = daysResult.days;
    }
    if (operationalStatus !== undefined) {
      amenity.operationalStatus = operationalStatus;
      if (operationalStatus === "active" && pauseReason === undefined) {
        amenity.pauseReason = "";
      }
    }
    if (pauseReason !== undefined) {
      amenity.pauseReason = String(pauseReason).trim();
    }
    if (audienceVisibility !== undefined) {
      amenity.audienceVisibility = audienceVisibility;
    }
    if (listingVisibility !== undefined) {
      amenity.listingVisibility = listingVisibility;
    }

    if (req.file) {
      amenity.imageUrl = `/uploads/${req.file.filename}`;
    } else if (removeImage === true || removeImage === "true") {
      amenity.imageUrl = "";
    }

    await amenity.save();
    return res.status(200).json({ success: true, amenity });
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

    const visibilityError = validateAmenityStatusFields({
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
 * Generates time slots respecting hour+minute bounds, weekday availability, and pause status.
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

    if (amenity.operationalStatus === "paused") {
      const reasonSuffix = amenity.pauseReason ? ` (${amenity.pauseReason})` : "";
      return res.status(200).json({
        success: true,
        amenity,
        date: String(date),
        slots: [],
        bookedStartTimes: [],
        isPaused: true,
        isOpenOnDate: false,
        unavailableMessage: `${amenity.name} is temporarily paused${reasonSuffix}.`,
      });
    }

    const weekday = getWeekdayCode(String(date));
    const allowedDays =
      Array.isArray(amenity.availableDays) && amenity.availableDays.length > 0
        ? amenity.availableDays
        : AMENITY_WEEKDAYS;

    if (!weekday || !allowedDays.includes(weekday)) {
      return res.status(200).json({
        success: true,
        amenity,
        date: String(date),
        slots: [],
        bookedStartTimes: [],
        isPaused: false,
        isOpenOnDate: false,
        unavailableMessage: `${amenity.name} is closed on ${weekday || "this day"}.`,
      });
    }

    const activeBookings = await Booking.find({
      amenityId,
      date: String(date),
      status: "confirmed",
    }).select("startTime");

    const bookedStartTimes = new Set(activeBookings.map((b) => b.startTime));

    const slots = [];
    const startMin = getAmenityOpenMins(amenity);
    const endMin = getAmenityCloseMins(amenity);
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
      isPaused: false,
      isOpenOnDate: true,
      unavailableMessage: "",
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/bookings
 * Residents see their own flat's bookings; admins see all bookings (optionally
 * filtered by ?amenityId and paginated via ?page/?limit with booker details).
 */
export async function listBookings(req, res, next) {
  try {
    const filter = req.user.role === "admin" ? {} : { flatId: req.user.flatId };
    if (req.query.amenityId) {
      if (!mongoose.Types.ObjectId.isValid(String(req.query.amenityId))) {
        return res.status(400).json({
          success: false,
          message: "Invalid amenityId filter.",
        });
      }
      filter.amenityId = String(req.query.amenityId);
    }

    const { isPaginated, page, limit, skip } = parsePaginationQuery(req.query);

    const query = Booking.find(filter)
      .populate(
        "amenityId",
        "name audienceVisibility listingVisibility operationalStatus"
      )
      .populate("flatId", "block flatNumber")
      .populate("bookedBy", "name email phone")
      .sort({ date: -1, startTime: -1, createdAt: -1 });

    let bookings = [];
    let pagination = null;

    if (isPaginated) {
      const [items, totalItems] = await Promise.all([
        query.skip(skip).limit(limit),
        Booking.countDocuments(filter),
      ]);
      bookings = items;
      pagination = buildPaginationMeta(totalItems, page, limit);
    } else {
      bookings = await query;
    }

    return res.status(200).json({ success: true, bookings, pagination });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/bookings (resident only)
 * Enforces flat ownership, active+unpaused+weekday amenity checks, slot alignment,
 * monthly flat quota, and unique active slot invariant.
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

    if (amenity.operationalStatus === "paused") {
      const reasonSuffix = amenity.pauseReason ? ` (${amenity.pauseReason})` : "";
      return res.status(400).json({
        success: false,
        message: `${amenity.name} is temporarily paused${reasonSuffix} and cannot accept bookings.`,
      });
    }

    const weekday = getWeekdayCode(String(date));
    const allowedDays =
      Array.isArray(amenity.availableDays) && amenity.availableDays.length > 0
        ? amenity.availableDays
        : AMENITY_WEEKDAYS;

    if (!weekday || !allowedDays.includes(weekday)) {
      return res.status(400).json({
        success: false,
        message: `${amenity.name} is not open on ${weekday || "the selected day"}.`,
      });
    }

    const parsedStart = parseHhMmToMinutes(startTime);
    const startMins = parsedStart ? parsedStart.totalMinutes : -1;
    const openMins = getAmenityOpenMins(amenity);
    const closeMins = getAmenityCloseMins(amenity);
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

    // Enforce monthly quota for this flat + amenity across confirmed bookings.
    const monthlyLimit = Number(amenity.maxBookingsPerFlatPerMonth || 4);
    const { monthStart, monthEnd } = getMonthBounds(String(date));
    const monthlyCount = await Booking.countDocuments({
      amenityId: amenity._id,
      flatId: req.user.flatId,
      status: "confirmed",
      date: { $gte: monthStart, $lte: monthEnd },
    });

    if (monthlyCount >= monthlyLimit) {
      return res.status(400).json({
        success: false,
        message: `Monthly booking limit (${monthlyLimit}) reached for ${amenity.name}.`,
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
