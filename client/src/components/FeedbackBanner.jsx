/**
 * Accessible inline alert/status banner styled with Nivas semantic color tokens.
 */
import { X } from "lucide-react";

const TONE_STYLES = {
  error: {
    bg: "var(--status-danger-bg)",
    fg: "var(--status-danger-fg)",
    role: "alert",
  },
  warn: {
    bg: "var(--status-warn-bg)",
    fg: "var(--status-warn-fg)",
    role: "alert",
  },
  success: {
    bg: "var(--status-success-bg)",
    fg: "var(--status-success-fg)",
    role: "status",
  },
};

export default function FeedbackBanner({ feedback, onDismiss, className = "" }) {
  if (!feedback?.message) return null;

  const tone = TONE_STYLES[feedback.type] || TONE_STYLES.error;

  return (
    <div
      role={tone.role}
      className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${className}`}
      style={{
        backgroundColor: tone.bg,
        color: tone.fg,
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
