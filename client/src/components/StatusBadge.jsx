/**
 * Color-coded status pill shared across tickets, visitor passes, dues, and bookings.
 * Maps domain status strings consistently to Nivas semantic status tokens.
 */
const STATUS_STYLE_MAP = {
  // Success / completed states
  verified: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  paid: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  confirmed: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  resolved: { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },
  "checked out": { bg: "var(--status-success-bg)", fg: "var(--status-success-fg)" },

  // Active / warning / awaiting action states
  "in progress": { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  assigned: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  pending: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  unpaid: { bg: "var(--status-warn-bg)", fg: "var(--status-warn-fg)" },
  "checked in": { bg: "#E0F2FE", fg: "#0369A1" },
  active: { bg: "#E0F2FE", fg: "#0369A1" },

  // Open / danger / cancelled states
  open: { bg: "#FCE7DC", fg: "#C25A34" },
  overdue: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
  cancelled: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
  expired: { bg: "var(--status-danger-bg)", fg: "var(--status-danger-fg)" },
};

export default function StatusBadge({ status }) {
  const normalized = String(status || "Unknown").trim();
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
      {normalized}
    </span>
  );
}
