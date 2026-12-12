/**
 * Color-coded status pill shared across tickets, visitor passes, dues, bookings,
 * and split visibility indicators (audienceVisibility / listingVisibility).
 */
const STATUS_STYLE_MAP = {
  // Success / live / published states
  verified: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  paid: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  success: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  confirmed: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  resolved: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  published: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  "owner occupied": { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  "checked out": { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },

  // Active / warning / draft states
  "in progress": { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  initiated: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  assigned: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  pending: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  "invite pending": { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  unpaid: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  draft: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  paused: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  vacant: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  "checked in": { bg: "#E0F2FE", fg: "#0369A1" },
  "tenant occupied": { bg: "#E0F2FE", fg: "#0369A1" },
  active: { bg: "#E0F2FE", fg: "#0369A1" },
  expected: { bg: "#E0F2FE", fg: "#0369A1" },

  // Open / danger / hidden / archived states
  open: { bg: "#FCE7DC", fg: "#C25A34" },
  overdue: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
  failed: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
  cancelled: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
  expired: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
  hidden: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
  archived: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
  inactive: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
  deactivated: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
};

export default function StatusBadge({ status }) {
  const normalized = String(status || "Unknown").trim();
  const displayLabel = normalized.replace(/_/g, " ");
  const palette = STATUS_STYLE_MAP[normalized.toLowerCase()] || {
    bg: "var(--bg-subtle)",
    fg: "var(--text-secondary)",
  };

  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize"
      style={{
        backgroundColor: palette.bg,
        color: palette.fg,
      }}
    >
      {displayLabel}
    </span>
  );
}
