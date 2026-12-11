/**
 * Progressive step-by-step modal for residents to book an amenity slot:
 *   1) Select an active amenity from the dropdown
 *   2) View the interactive month calendar + remaining monthly quota & per-day slot counts
 *   3) Select a date to fetch available time slots
 *   4) Select a slot and confirm the booking
 */
import { useEffect, useState } from "react";
import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  X,
} from "lucide-react";
import apiClient from "../api/client";
import { env } from "../config/env";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import DottedLoader from "./DottedLoader";
import FeedbackBanner from "./FeedbackBanner";
import SlotGrid from "./SlotGrid";
import StatusBadge from "./StatusBadge";

const CALENDAR_WEEKDAY_HEADERS = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
];

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftMonth(monthStr, delta) {
  const [y, m] = monthStr.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1 + delta, 1));
  return next.toISOString().slice(0, 7);
}

function formatMonthLabel(monthStr) {
  const [y, m] = monthStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, 1));
  return date.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getMondayStartOffset(monthStr) {
  const [y, m] = monthStr.split("-").map(Number);
  const firstDayUtc = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  return firstDayUtc === 0 ? 6 : firstDayUtc - 1; // 0=Mon..6=Sun
}

export default function BookAmenityModal({
  isOpen,
  mode = "book",
  booking = null,
  amenities = [],
  onClose,
  onBookingConfirmed,
}) {
  const isReschedule = mode === "reschedule" && Boolean(booking);
  const activeAmenities = isReschedule
    ? amenities
    : amenities.filter(
        (item) =>
          item.listingVisibility !== "archived" &&
          item.operationalStatus !== "paused"
      );

  const [selectedAmenityId, setSelectedAmenityId] = useState("");
  const [currentMonth, setCurrentMonth] = useState(() => getTodayIso().slice(0, 7));
  const [monthSummary, setMonthSummary] = useState(null);
  const [loadingMonth, setLoadingMonth] = useState(false);

  const [selectedDate, setSelectedDate] = useState("");
  const [slots, setSlots] = useState([]);
  const [bookedSlots, setBookedSlots] = useState([]);
  const [slotUnavailableMessage, setSlotUnavailableMessage] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);

  const [confirming, setConfirming] = useState(false);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  // Reset modal flow whenever opened.
  useEffect(() => {
    if (!isOpen) return;
    clearFeedback();
    if (isReschedule && booking) {
      const bookingAmenityId =
        typeof booking.amenityId === "object"
          ? booking.amenityId?._id
          : booking.amenityId;
      const todayMonth = getTodayIso().slice(0, 7);
      const bookingMonth = booking.date ? String(booking.date).slice(0, 7) : todayMonth;
      setSelectedAmenityId(bookingAmenityId || "");
      setCurrentMonth(bookingMonth >= todayMonth ? bookingMonth : todayMonth);
    } else {
      setSelectedAmenityId("");
      setCurrentMonth(getTodayIso().slice(0, 7));
    }
    setMonthSummary(null);
    setSelectedDate("");
    setSlots([]);
    setBookedSlots([]);
    setSlotUnavailableMessage("");
    setSelectedSlot(null);
  }, [isOpen, isReschedule, booking, clearFeedback]);

  // Close modal on Escape key press.
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Step 2: Fetch month calendar & resident monthly quota whenever amenity or month changes.
  useEffect(() => {
    if (!isOpen || !selectedAmenityId) {
      setMonthSummary(null);
      return;
    }

    let cancelled = false;
    setLoadingMonth(true);
    clearFeedback();

    apiClient
      .get("/bookings/month-summary", {
        params: { amenityId: selectedAmenityId, month: currentMonth },
      })
      .then(({ data }) => {
        if (!cancelled) {
          setMonthSummary(data || null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setMonthSummary(null);
          setFeedback({
            type: "error",
            message: extractErrorMessage(
              err,
              "Unable to load monthly calendar availability."
            ),
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMonth(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedAmenityId, currentMonth, clearFeedback, setFeedback]);

  // Step 3: Fetch slots for the chosen date.
  useEffect(() => {
    if (!isOpen || !selectedAmenityId || !selectedDate) {
      setSlots([]);
      setBookedSlots([]);
      setSlotUnavailableMessage("");
      return;
    }

    let cancelled = false;
    setLoadingSlots(true);

    apiClient
      .get("/bookings/slots", {
        params: { amenityId: selectedAmenityId, date: selectedDate },
      })
      .then(({ data }) => {
        if (cancelled) return;
        setSlots(Array.isArray(data?.slots) ? data.slots : []);
        setBookedSlots(data?.bookedStartTimes || []);
        setSlotUnavailableMessage(data?.unavailableMessage || "");
      })
      .catch((err) => {
        if (cancelled) return;
        setSlots([]);
        setBookedSlots([]);
        setSlotUnavailableMessage("");
        setFeedback({
          type: "error",
          message: extractErrorMessage(err, "Unable to load slots for date."),
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedAmenityId, selectedDate, setFeedback]);

  if (!isOpen) return null;

  const selectedAmenity =
    activeAmenities.find((item) => item._id === selectedAmenityId) || null;
  const todayIso = getTodayIso();
  const calendarOffset = getMondayStartOffset(currentMonth);
  const isSameRescheduleMonth =
    isReschedule &&
    booking?.date &&
    currentMonth === String(booking.date).slice(0, 7);
  const quotaExhausted =
    monthSummary && !isSameRescheduleMonth && monthSummary.remainingThisMonth <= 0;

  const handleAmenitySelect = (amenityId) => {
    setSelectedAmenityId(amenityId);
    setCurrentMonth(getTodayIso().slice(0, 7));
    setSelectedDate("");
    setSelectedSlot(null);
    setSlots([]);
    setBookedSlots([]);
  };

  const handleDateSelect = (dateStr) => {
    setSelectedDate(dateStr);
    setSelectedSlot(null);
  };

  const handleMonthStep = (delta) => {
    const nextMonth = shiftMonth(currentMonth, delta);
    setCurrentMonth(nextMonth);
    setSelectedDate("");
    setSelectedSlot(null);
    setSlots([]);
    setBookedSlots([]);
  };

  const handleConfirmBooking = async () => {
    if (!selectedAmenityId || !selectedDate || !selectedSlot) return;
    clearFeedback();
    try {
      setConfirming(true);
      if (isReschedule && booking?._id) {
        await apiClient.patch(`/bookings/${booking._id}/reschedule`, {
          date: selectedDate,
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
        });
      } else {
        await apiClient.post("/bookings", {
          amenityId: selectedAmenityId,
          date: selectedDate,
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
        });
      }
      onBookingConfirmed?.(isReschedule ? "rescheduled" : "created");
      onClose?.();
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(
          err,
          isReschedule
            ? "Failed to reschedule amenity slot."
            : "Failed to book amenity slot."
        ),
      });
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-amenity-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3
            id="book-amenity-modal-title"
            className="flex items-center gap-2 text-lg font-bold text-[#18222B]"
          >
            <Calendar className="h-5 w-5 text-[#D96B43]" />
            {isReschedule ? "Reschedule Amenity Booking" : "Book an Amenity"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking modal"
            className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <FeedbackBanner
          feedback={feedback}
          onDismiss={clearFeedback}
          className="mb-4"
        />

        {isReschedule && booking ? (
          <div className="mb-5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3 text-xs text-[#5A6872]">
            <span className="font-semibold uppercase tracking-wide">
              Current Booking:{" "}
            </span>
            <strong className="text-[#18222B]">
              {selectedAmenity?.name || booking.amenityId?.name || "Amenity"}
            </strong>{" "}
            • {booking.date} • {booking.startTime} – {booking.endTime}
          </div>
        ) : (
          <div className="mb-5">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
              1. Select Active Amenity
            </label>
            <select
              value={selectedAmenityId}
              onChange={(e) => handleAmenitySelect(e.target.value)}
              className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-[#D96B43]"
            >
              <option value="">
                {activeAmenities.length === 0
                  ? "No active amenities available right now"
                  : "-- Choose an active amenity --"}
              </option>
              {activeAmenities.map((amenity) => (
                <option key={amenity._id} value={amenity._id}>
                  {amenity.name} (
                  {String(amenity.openHour ?? 0).padStart(2, "0")}:
                  {String(amenity.openMinute ?? 0).padStart(2, "0")} –{" "}
                  {String(amenity.closeHour ?? 0).padStart(2, "0")}:
                  {String(amenity.closeMinute ?? 0).padStart(2, "0")})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Step 2: Amenity Summary + Interactive Month Calendar */}
        {selectedAmenity && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5">
              {selectedAmenity.imageUrl ? (
                <img
                  src={`${env.apiBaseUrl}${selectedAmenity.imageUrl}`}
                  alt={selectedAmenity.name}
                  className="h-16 w-24 shrink-0 rounded-lg border border-[#E2DBD0] object-cover"
                />
              ) : (
                <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg border border-[#E2DBD0] bg-white text-[#5A6872]">
                  <Building2 className="h-5 w-5" />
                </div>
              )}

              <div className="min-w-0 flex-1 text-xs text-[#5A6872]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#18222B]">
                    {selectedAmenity.name}
                  </span>
                  <StatusBadge status="active" />
                </div>
                <p className="mt-0.5">
                  {String(selectedAmenity.openHour ?? 0).padStart(2, "0")}:
                  {String(selectedAmenity.openMinute ?? 0).padStart(2, "0")} –{" "}
                  {String(selectedAmenity.closeHour ?? 0).padStart(2, "0")}:
                  {String(selectedAmenity.closeMinute ?? 0).padStart(2, "0")} •{" "}
                  {selectedAmenity.slotDurationMins}m slots
                  {Array.isArray(selectedAmenity.availableDays) &&
                    selectedAmenity.availableDays.length > 0 &&
                    ` • ${
                      selectedAmenity.availableDays.length === 7
                        ? "All Days"
                        : selectedAmenity.availableDays.join(", ")
                    }`}
                </p>
                {selectedAmenity.description && (
                  <p className="mt-0.5 text-[#18222B]">
                    {selectedAmenity.description}
                  </p>
                )}
              </div>

              {monthSummary && (
                <div className="rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2 text-right">
                  <p className="text-[11px] font-semibold uppercase text-[#5A6872]">
                    {formatMonthLabel(currentMonth)} Quota
                  </p>
                  <p className="text-sm font-bold text-[#1E3A4C]">
                    {isSameRescheduleMonth
                      ? "Same-month change (no extra cap)"
                      : `${monthSummary.remainingThisMonth} of ${monthSummary.monthlyLimit} slot(s) left`}
                  </p>
                </div>
              )}
            </div>

            {/* Month Calendar Grid */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  2. Select Date ({formatMonthLabel(currentMonth)})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleMonthStep(-1)}
                    disabled={currentMonth <= todayIso.slice(0, 7)}
                    aria-label="Previous month"
                    className="rounded-lg border border-[#E2DBD0] bg-white p-1.5 text-[#1E3A4C] transition hover:bg-[#FAF8F4] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="min-w-32 text-center text-xs font-bold text-[#18222B]">
                    {formatMonthLabel(currentMonth)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleMonthStep(1)}
                    aria-label="Next month"
                    className="rounded-lg border border-[#E2DBD0] bg-white p-1.5 text-[#1E3A4C] transition hover:bg-[#FAF8F4]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {loadingMonth ? (
                <DottedLoader label="Loading month calendar..." />
              ) : monthSummary?.days ? (
                <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3">
                  <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase text-[#5A6872]">
                    {CALENDAR_WEEKDAY_HEADERS.map((label) => (
                      <div key={label}>{label}</div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {Array.from({ length: calendarOffset }).map((_, idx) => (
                      <div key={`empty-${idx}`} />
                    ))}

                    {monthSummary.days.map((dayInfo) => {
                      const isPast = dayInfo.date < todayIso;
                      const isDisabled =
                        isPast ||
                        !dayInfo.isOpenDay ||
                        dayInfo.availableCount <= 0;
                      const isSelected = selectedDate === dayInfo.date;

                      return (
                        <button
                          key={dayInfo.date}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleDateSelect(dayInfo.date)}
                          className="flex flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center transition disabled:cursor-not-allowed disabled:opacity-45"
                          style={{
                            borderColor: isSelected
                              ? "var(--brand-primary)"
                              : "var(--border-subtle)",
                            backgroundColor: isSelected
                              ? "var(--brand-primary)"
                              : "#FFFFFF",
                            color: isSelected
                              ? "#FFFFFF"
                              : "var(--text-primary)",
                          }}
                        >
                          <span className="text-xs font-bold">{dayInfo.day}</span>
                          <span
                            className="mt-0.5 text-[10px] font-semibold"
                            style={{
                              color: isSelected
                                ? "#FFFFFF"
                                : !dayInfo.isOpenDay
                                  ? "#5A6872"
                                  : dayInfo.availableCount > 0
                                    ? "#15803D"
                                    : "#B91C1C",
                            }}
                          >
                            {isPast
                              ? "Past"
                              : !dayInfo.isOpenDay
                                ? "Closed"
                                : dayInfo.availableCount > 0
                                  ? `${dayInfo.availableCount} open`
                                  : "Full"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Step 3 & 4: Available Slots for Chosen Date + Confirm */}
            {selectedDate && (
              <div className="space-y-3 border-t border-[#E2DBD0] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                    <Clock className="h-3.5 w-3.5 text-[#D96B43]" />
                    3. Select Time Slot for {selectedDate}
                  </span>
                  {quotaExhausted && (
                    <span className="text-xs font-semibold text-[#B91C1C]">
                      Monthly booking limit reached for {formatMonthLabel(currentMonth)}.
                    </span>
                  )}
                </div>

                {loadingSlots ? (
                  <DottedLoader label="Fetching available slots..." />
                ) : slotUnavailableMessage ? (
                  <p className="rounded-xl border border-[#FEF3C7] bg-[#FEF3C7]/60 px-4 py-3 text-xs font-medium text-[#B45309]">
                    {slotUnavailableMessage}
                  </p>
                ) : slots.length === 0 ? (
                  <p className="text-sm text-[#5A6872]">
                    No slots available on this date.
                  </p>
                ) : (
                  <SlotGrid
                    slots={slots}
                    bookedStartTimes={bookedSlots}
                    selectedStartTime={selectedSlot?.startTime}
                    onSelectSlot={setSelectedSlot}
                  />
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-[#E2DBD0] px-4 py-2 text-sm font-medium text-[#5A6872] hover:bg-[#F1ECE4]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      !selectedSlot || confirming || Boolean(quotaExhausted)
                    }
                    onClick={handleConfirmBooking}
                    className="rounded-xl px-5 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:opacity-50"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    {confirming
                      ? "Saving..."
                      : isReschedule
                        ? "Confirm Reschedule"
                        : "Confirm Slot"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
