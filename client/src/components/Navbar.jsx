/**
 * Compact top header bar paired with Sidebar.jsx.
 * Shows the mobile drawer trigger + active section title on the left and
 * centers the current role portal identifier (e.g., "Resident Portal") for clarity.
 */
import { Menu } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const PORTAL_LABELS = {
  resident: "Resident Portal",
  admin: "Admin Portal",
  technician: "Technician Portal",
  guard: "Guard Portal",
};

export default function Navbar({
  title,
  portalLabel,
  isMobileMenuOpen = false,
  onOpenMobileMenu,
}) {
  const { user } = useAuth();
  const resolvedPortalLabel =
    portalLabel || PORTAL_LABELS[user?.role] || "Nivas Portal";

  return (
    <header
      className="sticky top-0 z-30 border-b"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3.5 sm:grid-cols-[1fr_auto_1fr] sm:px-6">
        {/* Left: mobile drawer trigger + active page/section title */}
        <div className="flex min-w-0 items-center gap-3">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              aria-expanded={isMobileMenuOpen}
              className="inline-flex shrink-0 rounded-xl border p-2 text-[#18222B] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43] lg:hidden"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          <h1 className="truncate text-lg font-bold tracking-tight text-[#18222B] sm:text-xl">
            {title}
          </h1>
        </div>

        {/* Center: formal role portal plaque for immediate role identification */}
        <div className="flex justify-center">
          <div
            className="inline-flex items-center rounded-lg border px-4 py-1.5 shadow-2xs"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span
              className="text-xs font-bold uppercase tracking-[0.14em] sm:text-[13px]"
              style={{ color: "var(--brand-secondary)" }}
            >
              {resolvedPortalLabel}
            </span>
          </div>
        </div>

        {/* Right spacer balances the 3-column grid so the portal badge stays centered */}
        <div className="hidden sm:block" aria-hidden="true" />
      </div>
    </header>
  );
}
