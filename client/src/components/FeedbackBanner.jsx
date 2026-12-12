/**
 * Accessible alert/status banner styled with Nivas semantic color tokens.
 * Supports inline (default for modal/form validation) and top-center floating toast
 * (`floating={true}`) for page-level notifications without shifting layout.
 */
import { X } from "lucide-react";

const TONE_STYLES = {
  error: {
    bg: "var(--status-danger-bg)",
    fg: "var(--status-danger-fg)",
    border: "rgba(185, 28, 28, 0.25)",
    role: "alert",
  },
  warn: {
    bg: "var(--status-warn-bg)",
    fg: "var(--status-warn-fg)",
    border: "rgba(180, 83, 9, 0.25)",
    role: "alert",
  },
  success: {
    bg: "var(--status-success-bg)",
    fg: "var(--status-success-fg)",
    border: "rgba(21, 128, 61, 0.25)",
    role: "status",
  },
};

export default function FeedbackBanner({
  feedback,
  onDismiss,
  floating = false,
  className = "",
}) {
  if (!feedback?.message) return null;

  const tone = TONE_STYLES[feedback.type] || TONE_STYLES.error;
  const layoutClass = floating
    ? "fixed left-1/2 top-4 z-[60] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 border shadow-lg"
    : "";

  return (
    <div
      role={tone.role}
      className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${layoutClass} ${className}`}
      style={{
        backgroundColor: tone.bg,
        color: tone.fg,
        ...(floating ? { borderColor: tone.border } : {}),
      }}
    >
      <span>{feedback.message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="shrink-0 rounded-lg p-1 opacity-75 transition hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
