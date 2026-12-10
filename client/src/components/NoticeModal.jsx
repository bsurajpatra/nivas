/**
 * Accessible modal for Admin notice workflows:
 *   1) mode="create": create a public society notice with visibility controls
 *      and optional image/PDF attachment upload (up to 5 MB).
 *   2) mode="inspect": view full notice details and attached image/PDF media.
 */
import { useEffect, useState } from "react";
import { Bell, Pin, Upload, X } from "lucide-react";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import FeedbackBanner from "./FeedbackBanner";
import NoticeAttachment from "./NoticeAttachment";
import StatusBadge from "./StatusBadge";

const NOTICE_CATEGORIES = ["General", "Maintenance", "Emergency"];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MEDIA_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export default function NoticeModal({
  isOpen,
  mode = "create",
  notice = null,
  audienceOptions = [],
  listingOptions = [],
  onClose,
  onSubmitCreate,
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState(NOTICE_CATEGORIES[0]);
  const [pinned, setPinned] = useState(false);
  const [audienceVisibility, setAudienceVisibility] = useState("all_society");
  const [listingVisibility, setListingVisibility] = useState("published");
  const [attachment, setAttachment] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorFeedback, setErrorFeedback, clearErrorFeedback] =
    useAutoDismissMessage(5000);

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

  if (!isOpen) return null;

  const handleAttachmentChange = (event) => {
    const file = event.target.files?.[0];
    clearErrorFeedback();
    if (!file) {
      setAttachment(null);
      return;
    }
    if (!ALLOWED_MEDIA_MIME_TYPES.has(file.type)) {
      setErrorFeedback({
        type: "error",
        message: "Only JPEG, PNG, WebP images or PDF files are allowed.",
      });
      event.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorFeedback({
        type: "error",
        message: "Attachment must be 5 MB or smaller.",
      });
      event.target.value = "";
      return;
    }
    setAttachment(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();
    if (!title.trim() || !body.trim()) {
      setErrorFeedback({
        type: "error",
        message: "Notice title and details are required.",
      });
      return;
    }

    const formData = new FormData();
    formData.append("title", title.trim());
    formData.append("body", body.trim());
    formData.append("category", category);
    formData.append("pinned", String(pinned));
    formData.append("audienceVisibility", audienceVisibility);
    formData.append("listingVisibility", listingVisibility);
    if (attachment) {
      formData.append("attachment", attachment);
    }

    try {
      setSubmitting(true);
      await onSubmitCreate(formData);
      setTitle("");
      setBody("");
      setCategory(NOTICE_CATEGORIES[0]);
      setPinned(false);
      setAudienceVisibility("all_society");
      setListingVisibility("published");
      setAttachment(null);
      onClose?.();
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to create notice."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notice-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3
            id="notice-modal-title"
            className="flex items-center gap-2 text-lg font-bold text-[#18222B]"
          >
            <Bell className="h-5 w-5 text-[#D96B43]" />
            {mode === "create"
              ? "Create Public Society Notice"
              : notice?.title || "Notice Details"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notice modal"
            className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === "create" ? (
          <form onSubmit={handleSubmit} className="space-y-4">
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
                placeholder="e.g., Scheduled Water Tank Cleaning"
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Announcement Details
              </label>
              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write the full notice details..."
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                >
                  {NOTICE_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end pb-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#18222B]">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                  />
                  Pin notice to top
                </label>
              </div>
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
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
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
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                >
                  {listingOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Attachment (optional — JPEG, PNG, WebP, or PDF up to 5 MB)
              </label>
              <div className="flex items-center gap-2">
                <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3 text-sm text-[#5A6872] hover:border-[#D96B43]">
                  <Upload className="h-4 w-4 shrink-0 text-[#D96B43]" />
                  <span className="truncate">
                    {attachment
                      ? attachment.name
                      : "Choose image or PDF circular..."}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleAttachmentChange}
                    className="hidden"
                  />
                </label>
                {attachment && (
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="rounded-xl border border-[#E2DBD0] px-3 py-2.5 text-xs font-semibold text-[#5A6872] hover:bg-[#F1ECE4]"
                  >
                    Remove
                  </button>
                )}
              </div>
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
                {submitting ? "Publishing..." : "Publish Notice"}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {notice?.pinned && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE7DC] px-2.5 py-0.5 text-xs font-semibold text-[#C25A34]">
                  <Pin className="h-3 w-3" />
                  Pinned
                </span>
              )}
              <StatusBadge status={notice?.category || "General"} />
              {notice?.listingVisibility && (
                <StatusBadge status={notice.listingVisibility} />
              )}
            </div>

            <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 text-sm leading-relaxed text-[#18222B] whitespace-pre-wrap">
              {notice?.body}
            </div>

            <NoticeAttachment notice={notice} />

            {notice?.createdAt && (
              <p className="text-xs text-[#5A6872]">
                Posted {new Date(notice.createdAt).toLocaleString()}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
