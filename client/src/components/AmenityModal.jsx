/**
 * Accessible modal for Admin Amenity workflows:
 *   1) mode="create": create an amenity with hour+minute open/close times,
 *      slot duration, weekdays, monthly per-member cap, active/paused status,
 *      photo upload, and split visibility controls.
 *   2) mode="manage": two tabs — "Settings & Schedule" (edit all options & photo)
 *      and "Bookings & Booker Info" (server-paginated reservations for this amenity).
 */
import { useEffect, useState } from "react";
import {
  Building2,
  Calendar,
  PauseCircle,
  PlayCircle,
  Settings2,
  Upload,
  X,
} from "lucide-react";
import apiClient from "../api/client";
import { env } from "../config/env";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useServerFeed } from "../hooks/useServerFeed";
import BookAmenityModal from "./BookAmenityModal";
import DottedLoader from "./DottedLoader";
import FeedbackBanner from "./FeedbackBanner";
import StatusBadge from "./StatusBadge";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const HOURS_0_TO_23 = Array.from({ length: 24 }, (_, i) => i);
const HOURS_0_TO_24 = Array.from({ length: 25 }, (_, i) => i);
const MINUTES_0_TO_59 = Array.from({ length: 60 }, (_, i) => i);

export function formatTimeDisplay(hour, minute = 0) {
  return `${String(hour ?? 0).padStart(2, "0")}:${String(minute ?? 0).padStart(2, "0")}`;
}

export default function AmenityModal({
  isOpen,
  mode = "create",
  amenity = null,
  audienceOptions = [],
  listingOptions = [],
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
}) {
  const [activeTab, setActiveTab] = useState("settings");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [openHour, setOpenHour] = useState(6);
  const [openMinute, setOpenMinute] = useState(0);
  const [closeHour, setCloseHour] = useState(22);
  const [closeMinute, setCloseMinute] = useState(0);
  const [slotDurationMins, setSlotDurationMins] = useState(60);
  const [availableDays, setAvailableDays] = useState([...WEEKDAYS]);
  const [maxBookingsPerFlatPerMonth, setMaxBookingsPerFlatPerMonth] =
    useState(4);
  const [operationalStatus, setOperationalStatus] = useState("active");
  const [pauseReason, setPauseReason] = useState("");
  const [audienceVisibility, setAudienceVisibility] = useState("all_residents");
  const [listingVisibility, setListingVisibility] = useState("active");

  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [removeExistingImage, setRemoveExistingImage] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [reschedulingBooking, setReschedulingBooking] = useState(null);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  // Sync form state whenever the modal opens or target amenity changes.
  useEffect(() => {
    if (!isOpen) return;
    clearFeedback();
    setActiveTab("settings");
    setReschedulingBooking(null);
    setImageFile(null);
    setRemoveExistingImage(false);

    if (mode === "manage" && amenity) {
      setName(amenity.name || "");
      setDescription(amenity.description || "");
      setOpenHour(Number(amenity.openHour ?? 6));
      setOpenMinute(Number(amenity.openMinute ?? 0));
      setCloseHour(Number(amenity.closeHour ?? 22));
      setCloseMinute(Number(amenity.closeMinute ?? 0));
      setSlotDurationMins(Number(amenity.slotDurationMins ?? 60));
      setAvailableDays(
        Array.isArray(amenity.availableDays) && amenity.availableDays.length > 0
          ? amenity.availableDays
          : [...WEEKDAYS]
      );
      setMaxBookingsPerFlatPerMonth(
        Number(amenity.maxBookingsPerFlatPerMonth ?? 4)
      );
      setOperationalStatus(amenity.operationalStatus || "active");
      setPauseReason(amenity.pauseReason || "");
      setAudienceVisibility(amenity.audienceVisibility || "all_residents");
      setListingVisibility(amenity.listingVisibility || "active");
    } else {
      setName("");
      setDescription("");
      setOpenHour(6);
      setOpenMinute(0);
      setCloseHour(22);
      setCloseMinute(0);
      setSlotDurationMins(60);
      setAvailableDays([...WEEKDAYS]);
      setMaxBookingsPerFlatPerMonth(4);
      setOperationalStatus("active");
      setPauseReason("");
      setAudienceVisibility("all_residents");
      setListingVisibility("active");
    }
  }, [isOpen, mode, amenity, clearFeedback]);

  // Create and revoke temporary object URL when previewing a newly selected photo.
  useEffect(() => {
    if (!imageFile) {
      setImagePreviewUrl("");
      return undefined;
    }
    const objectUrl = URL.createObjectURL(imageFile);
    setImagePreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  // Close modal on Escape key press (let nested reschedule modal close first).
  useEffect(() => {
    if (!isOpen || reschedulingBooking) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, reschedulingBooking, onClose]);

  const bookingsFeed = useServerFeed({
    endpoint: "/bookings",
    itemsKey: "bookings",
    extraParams: amenity?._id ? { amenityId: amenity._id } : {},
    pageSize: 5,
    enabled:
      Boolean(isOpen) &&
      mode === "manage" &&
      activeTab === "bookings" &&
      Boolean(amenity?._id),
    errorMessage: "Unable to load amenity bookings.",
    onError: (message) => setFeedback({ type: "error", message }),
  });

  if (!isOpen) return null;

  const existingPhotoSrc =
    !removeExistingImage && mode === "manage" && amenity?.imageUrl
      ? `${env.apiBaseUrl}${amenity.imageUrl}`
      : "";
  const displayedPhotoSrc = imagePreviewUrl || existingPhotoSrc;

  const toggleDay = (day) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day]
    );
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    clearFeedback();
    if (!file) return;
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setFeedback({
        type: "error",
        message: "Only JPEG, PNG, or WebP images are allowed.",
      });
      event.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setFeedback({
        type: "error",
        message: "Amenity photo must be 5 MB or smaller.",
      });
      event.target.value = "";
      return;
    }
    setImageFile(file);
    setRemoveExistingImage(false);
  };

  const handleRemovePhoto = () => {
    setImageFile(null);
    setRemoveExistingImage(true);
  };

  const handleCloseHourChange = (nextHour) => {
    const parsed = Number(nextHour);
    setCloseHour(parsed);
    if (parsed === 24) {
      setCloseMinute(0);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearFeedback();

    if (!name.trim()) {
      setFeedback({ type: "error", message: "Amenity name is required." });
      return;
    }
    if (availableDays.length === 0) {
      setFeedback({
        type: "error",
        message: "Select at least one operating weekday.",
      });
      return;
    }

    const openTotal = Number(openHour) * 60 + Number(openMinute);
    const closeTotal = Number(closeHour) * 60 + Number(closeMinute);
    if (closeTotal <= openTotal) {
      setFeedback({
        type: "error",
        message: "Closing time must be later than opening time.",
      });
      return;
    }

    const formData = new FormData();
    formData.append("name", name.trim());
    formData.append("description", description.trim());
    formData.append("openHour", String(Number(openHour)));
    formData.append("openMinute", String(Number(openMinute)));
    formData.append("closeHour", String(Number(closeHour)));
    formData.append(
      "closeMinute",
      String(Number(closeHour) === 24 ? 0 : Number(closeMinute))
    );
    formData.append("slotDurationMins", String(Number(slotDurationMins)));
    formData.append("availableDays", JSON.stringify(availableDays));
    formData.append(
      "maxBookingsPerFlatPerMonth",
      String(Number(maxBookingsPerFlatPerMonth))
    );
    formData.append("operationalStatus", operationalStatus);
    formData.append(
      "pauseReason",
      operationalStatus === "paused" ? pauseReason.trim() : ""
    );
    formData.append("audienceVisibility", audienceVisibility);
    formData.append("listingVisibility", listingVisibility);

    if (imageFile) {
      formData.append("image", imageFile);
    } else if (removeExistingImage) {
      formData.append("removeImage", "true");
    }

    try {
      setSubmitting(true);
      if (mode === "manage" && amenity?._id) {
        await onSubmitUpdate(amenity._id, formData);
      } else {
        await onSubmitCreate(formData);
      }
      onClose?.();
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(err, "Unable to save amenity."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminCancelBooking = async (bookingId) => {
    clearFeedback();
    try {
      setCancellingId(bookingId);
      await apiClient.patch(`/bookings/${bookingId}/cancel`);
      setFeedback({ type: "success", message: "Booking cancelled." });
      bookingsFeed.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to cancel booking."),
      });
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="amenity-modal-title"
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
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-[#D96B43]" />
            <div>
              <h3
                id="amenity-modal-title"
                className="text-lg font-bold text-[#18222B]"
              >
                {mode === "manage"
                  ? `Manage Amenity — ${amenity?.name || ""}`
                  : "Add Amenity"}
              </h3>
              {mode === "manage" && amenity && (
                <p className="text-xs text-[#5A6872]">
                  Modify schedule, quotas, operational status, photo, or inspect
                  reservations.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close amenity modal"
            className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === "manage" && (
          <div className="mb-5 flex flex-wrap gap-2 border-b border-[#E2DBD0] pb-3">
            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition"
              style={{
                backgroundColor:
                  activeTab === "settings"
                    ? "var(--brand-primary)"
                    : "var(--bg-subtle)",
                color: activeTab === "settings" ? "#FFFFFF" : "var(--text-primary)",
              }}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Settings & Schedule
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("bookings")}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition"
              style={{
                backgroundColor:
                  activeTab === "bookings"
                    ? "var(--brand-secondary)"
                    : "var(--bg-subtle)",
                color: activeTab === "bookings" ? "#FFFFFF" : "var(--text-primary)",
              }}
            >
              <Calendar className="h-3.5 w-3.5" />
              Bookings & Booker Info
            </button>
          </div>
        )}

        <FeedbackBanner
          feedback={feedback}
          onDismiss={clearFeedback}
          className="mb-4"
        />

        {mode === "create" || activeTab === "settings" ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Amenity Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Badminton Court"
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Description / Location
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Block B Ground Floor"
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#D96B43]"
                />
              </div>
            </div>

            {/* Opening & Closing Hours + Minutes */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3">
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Opening Time (HH : MM)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={openHour}
                    onChange={(e) => setOpenHour(Number(e.target.value))}
                    aria-label="Opening hour"
                    className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-2 text-sm font-medium"
                  >
                    {HOURS_0_TO_23.map((hr) => (
                      <option key={hr} value={hr}>
                        {String(hr).padStart(2, "0")} hr
                      </option>
                    ))}
                  </select>
                  <select
                    value={openMinute}
                    onChange={(e) => setOpenMinute(Number(e.target.value))}
                    aria-label="Opening minute"
                    className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-2 text-sm font-medium"
                  >
                    {MINUTES_0_TO_59.map((min) => (
                      <option key={min} value={min}>
                        {String(min).padStart(2, "0")} min
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3">
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Closing Time (HH : MM)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={closeHour}
                    onChange={(e) => handleCloseHourChange(e.target.value)}
                    aria-label="Closing hour"
                    className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-2 text-sm font-medium"
                  >
                    {HOURS_0_TO_24.map((hr) => (
                      <option key={hr} value={hr}>
                        {String(hr).padStart(2, "0")} hr
                      </option>
                    ))}
                  </select>
                  <select
                    value={closeHour === 24 ? 0 : closeMinute}
                    disabled={closeHour === 24}
                    onChange={(e) => setCloseMinute(Number(e.target.value))}
                    aria-label="Closing minute"
                    className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-2 text-sm font-medium disabled:opacity-50"
                  >
                    {MINUTES_0_TO_59.map((min) => (
                      <option key={min} value={min}>
                        {String(min).padStart(2, "0")} min
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Slot Duration & Monthly Per-Member Limit */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Slot Duration (minutes)
                </label>
                <input
                  type="number"
                  min={15}
                  max={480}
                  step={5}
                  value={slotDurationMins}
                  onChange={(e) => setSlotDurationMins(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Slot Limit per Member / Month
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={maxBookingsPerFlatPerMonth}
                  onChange={(e) => setMaxBookingsPerFlatPerMonth(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>
            </div>

            {/* Available Weekdays */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Available Weekdays
                </span>
                <div className="flex gap-2 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setAvailableDays([...WEEKDAYS])}
                    className="text-[#1E3A4C] hover:underline"
                  >
                    All Days
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAvailableDays(["Mon", "Tue", "Wed", "Thu", "Fri"])
                    }
                    className="text-[#1E3A4C] hover:underline"
                  >
                    Mon–Fri
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day) => {
                  const selected = availableDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      aria-pressed={selected}
                      className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                      style={{
                        borderColor: selected
                          ? "var(--brand-primary)"
                          : "var(--border-subtle)",
                        backgroundColor: selected
                          ? "var(--brand-primary)"
                          : "#FFFFFF",
                        color: selected ? "#FFFFFF" : "var(--text-secondary)",
                      }}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Operational Active / Pause toggle */}
            <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Operational Status (Maintenance / Hold)
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOperationalStatus("active")}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                  style={{
                    borderColor:
                      operationalStatus === "active"
                        ? "#15803D"
                        : "var(--border-subtle)",
                    backgroundColor:
                      operationalStatus === "active"
                        ? "var(--status-success-bg)"
                        : "#FFFFFF",
                    color:
                      operationalStatus === "active"
                        ? "var(--status-success-fg)"
                        : "var(--text-secondary)",
                  }}
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  Active (Accepting Bookings)
                </button>
                <button
                  type="button"
                  onClick={() => setOperationalStatus("paused")}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                  style={{
                    borderColor:
                      operationalStatus === "paused"
                        ? "#B45309"
                        : "var(--border-subtle)",
                    backgroundColor:
                      operationalStatus === "paused"
                        ? "var(--status-warn-bg)"
                        : "#FFFFFF",
                    color:
                      operationalStatus === "paused"
                        ? "var(--status-warn-fg)"
                        : "var(--text-secondary)",
                  }}
                >
                  <PauseCircle className="h-3.5 w-3.5" />
                  Paused (Maintenance)
                </button>
              </div>

              {operationalStatus === "paused" && (
                <input
                  type="text"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  placeholder="Optional reason shown to residents (e.g., Pool cleaning until Friday)"
                  className="mt-3 w-full rounded-lg border border-[#E2DBD0] bg-white px-3 py-2 text-xs outline-none focus:border-[#D96B43]"
                />
              )}
            </div>

            {/* Two independent visibility options */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Audience Visibility
                </label>
                <select
                  value={audienceVisibility}
                  onChange={(e) => setAudienceVisibility(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2 text-sm"
                >
                  {audienceOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Listing Visibility
                </label>
                <select
                  value={listingVisibility}
                  onChange={(e) => setListingVisibility(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2 text-sm"
                >
                  {listingOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Amenity Photo Upload & Preview */}
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Amenity Photo (optional — JPEG, PNG, WebP up to 5 MB)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#E2DBD0] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#5A6872] hover:border-[#D96B43]">
                  <Upload className="h-4 w-4 shrink-0 text-[#D96B43]" />
                  <span className="truncate">
                    {imageFile
                      ? imageFile.name
                      : displayedPhotoSrc
                        ? "Replace amenity photo..."
                        : "Upload amenity photo..."}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </label>

                {displayedPhotoSrc && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="rounded-xl border border-[#E2DBD0] px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                  >
                    Remove Photo
                  </button>
                )}
              </div>

              {displayedPhotoSrc && (
                <img
                  src={displayedPhotoSrc}
                  alt={name || "Amenity preview"}
                  className="mt-3 h-40 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] object-cover"
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E2DBD0] px-4 py-2 text-sm font-medium text-[#5A6872] hover:bg-[#F1ECE4]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl px-5 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:opacity-60"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                {submitting
                  ? "Saving..."
                  : mode === "manage"
                    ? "Save Changes"
                    : "Create Amenity"}
              </button>
            </div>
          </form>
        ) : (
          <div>
            {bookingsFeed.isInitialLoading && bookingsFeed.items.length === 0 ? (
              <DottedLoader label="Loading amenity bookings..." />
            ) : bookingsFeed.items.length === 0 ? (
              <p className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 text-sm text-[#5A6872]">
                No bookings recorded for this amenity yet.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-[#E2DBD0]">
                  <table className="min-w-full divide-y divide-[#E2DBD0] text-left text-sm">
                    <thead className="bg-[#FAF8F4]">
                      <tr>
                        <th
                          scope="col"
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                        >
                          Date & Slot
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                        >
                          Flat
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                        >
                          Booker Details
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                        >
                          Status
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                        >
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2DBD0] bg-white">
                      {bookingsFeed.items.map((booking) => (
                        <tr
                          key={booking._id}
                          className="transition hover:bg-[#FAF8F4]/75"
                        >
                          <td className="whitespace-nowrap px-4 py-3">
                            <p className="font-semibold text-[#18222B]">
                              {booking.date}
                            </p>
                            <p className="text-xs text-[#5A6872]">
                              {booking.startTime} – {booking.endTime}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#1E3A4C]">
                            {booking.flatId
                              ? `${booking.flatId.block} • ${booking.flatId.flatNumber}`
                              : "—"}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-semibold text-[#18222B]">
                              {booking.bookedBy?.name || "Resident"}
                            </p>
                            {booking.bookedBy?.email && (
                              <p className="text-[#5A6872]">
                                {booking.bookedBy.email}
                              </p>
                            )}
                            {booking.bookedBy?.phone && (
                              <p className="text-[#5A6872]">
                                {booking.bookedBy.phone}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge status={booking.status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {booking.status === "confirmed" ? (
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReschedulingBooking(booking)
                                  }
                                  className="rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#1E3A4C] transition hover:bg-[#F1ECE4]"
                                >
                                  Reschedule
                                </button>
                                <button
                                  type="button"
                                  disabled={cancellingId === booking._id}
                                  onClick={() =>
                                    handleAdminCancelBooking(booking._id)
                                  }
                                  className="rounded-lg border border-[#FEE2E2] bg-[#FEE2E2]/60 px-3 py-1.5 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FEE2E2] disabled:opacity-50"
                                >
                                  {cancellingId === booking._id
                                    ? "Cancelling..."
                                    : "Cancel"}
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-[#5A6872]">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {(bookingsFeed.hasMore || bookingsFeed.isLoadingMore) && (
                  <div ref={bookingsFeed.sentinelRef}>
                    <DottedLoader label="Loading more bookings..." />
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <BookAmenityModal
        isOpen={Boolean(reschedulingBooking)}
        mode="reschedule"
        booking={reschedulingBooking}
        amenities={amenity ? [amenity] : []}
        onClose={() => setReschedulingBooking(null)}
        onBookingConfirmed={() => {
          setFeedback({
            type: "success",
            message: "Booking rescheduled and resident notified.",
          });
          bookingsFeed.refresh();
        }}
      />
    </div>
  );
}
