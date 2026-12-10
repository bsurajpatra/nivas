/**
 * Modal supporting two modes:
 * 1) Create Ticket: submits title, category, description, and optional issueImage upload.
 * 2) Inspect Ticket: displays status timeline, uploaded issue/resolved images via env.apiBaseUrl, and optional actions.
 */
import { useState } from "react";
import { X, Upload, CheckCircle2, Clock } from "lucide-react";
import { env } from "../config/env";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import FeedbackBanner from "./FeedbackBanner";
import StatusBadge from "./StatusBadge";

const CATEGORIES = ["Plumbing", "Electrical", "Carpentry", "Common Area"];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function TicketModal({
  isOpen,
  mode = "create",
  ticket = null,
  onClose,
  onSubmitCreate,
  onVerifyFix,
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [issueImage, setIssueImage] = useState(null);
  const [errorFeedback, setErrorFeedback, clearErrorFeedback] =
    useAutoDismissMessage(5000);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    clearErrorFeedback();
    if (!file) {
      setIssueImage(null);
      return;
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setErrorFeedback({
        type: "error",
        message: "Only JPEG, PNG, or WebP images are allowed.",
      });
      event.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorFeedback({
        type: "error",
        message: "Image must be 5 MB or smaller.",
      });
      event.target.value = "";
      return;
    }
    setIssueImage(file);
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();
    if (!title.trim() || !description.trim()) {
      setErrorFeedback({
        type: "error",
        message: "Title and description are required.",
      });
      return;
    }

    const formData = new FormData();
    formData.append("title", title.trim());
    formData.append("category", category);
    formData.append("description", description.trim());
    if (issueImage) {
      formData.append("issueImage", issueImage);
    }

    try {
      setSubmitting(true);
      await onSubmitCreate(formData);
      setTitle("");
      setDescription("");
      setIssueImage(null);
      onClose();
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to submit ticket."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Build chronological timeline entries from backend timeline array or timestamp fallbacks.
  const timelineEntries =
    Array.isArray(ticket?.timeline) && ticket.timeline.length > 0
      ? ticket.timeline
      : ticket
        ? [
            {
              status: ticket.status,
              note: "Current ticket status",
              timestamp: ticket.updatedAt || ticket.createdAt,
            },
          ]
        : [];

  const resolvedNote =
    ticket?.resolutionNote ||
    timelineEntries.find((entry) => entry.status === "Resolved")?.note ||
    "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#18222B]">
            {mode === "create" ? "Raise Maintenance Ticket" : ticket?.title || "Ticket Details"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === "create" ? (
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <FeedbackBanner
              feedback={errorFeedback}
              onDismiss={clearErrorFeedback}
            />

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Kitchen sink pipe leak"
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue and flat access details..."
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Issue Photo (optional, JPEG/PNG/WebP up to 5 MB)
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3 text-sm text-[#5A6872] hover:border-[#D96B43]">
                <Upload className="h-4 w-4 text-[#D96B43]" />
                <span>{issueImage ? issueImage.name : "Choose issue image..."}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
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
                className="rounded-xl px-5 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                {submitting ? "Submitting..." : "Submit Ticket"}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={ticket?.status} />
              {ticket?.category && (
                <span className="rounded-full bg-[#F1ECE4] px-2.5 py-0.5 text-xs font-medium text-[#5A6872]">
                  {ticket.category}
                </span>
              )}
            </div>

            <p className="text-sm text-[#18222B]">{ticket?.description}</p>

            {ticket?.issueImageUrl && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Reported Issue Image
                </p>
                <img
                  src={`${env.apiBaseUrl}${ticket.issueImageUrl}`}
                  alt="Reported maintenance issue"
                  className="max-h-56 w-full rounded-xl border border-[#E2DBD0] object-cover"
                />
              </div>
            )}

            {ticket?.resolvedImageUrl && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Resolution Photo
                </p>
                <img
                  src={`${env.apiBaseUrl}${ticket.resolvedImageUrl}`}
                  alt="Resolved maintenance fix"
                  className="max-h-56 w-full rounded-xl border border-[#E2DBD0] object-cover"
                />
              </div>
            )}

            {resolvedNote && (
              <div className="rounded-xl bg-[#FAF8F4] p-3 text-sm text-[#18222B]">
                <span className="font-semibold">Technician Note: </span>
                {resolvedNote}
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Status Timeline
              </p>
              <ul className="space-y-2 border-l-2 border-[#E2DBD0] pl-4">
                {timelineEntries.map((entry, idx) => {
                  const entryDate = entry.timestamp || entry.at;
                  return (
                    <li key={`${entry.status}-${idx}`} className="text-sm">
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-[#D96B43]" />
                        <span className="font-semibold text-[#18222B]">{entry.status}</span>
                        {entryDate && (
                          <span className="text-xs text-[#5A6872]">
                            {new Date(entryDate).toLocaleString()}
                          </span>
                        )}
                      </div>
                      {entry.note && (
                        <p className="mt-0.5 text-xs text-[#5A6872]">{entry.note}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            {onVerifyFix && ticket?.status === "Resolved" && (
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => onVerifyFix(ticket._id)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white"
                  style={{ backgroundColor: "var(--brand-secondary)" }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Verify Fix
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
