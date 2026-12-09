/**
 * Compact top header bar paired with Sidebar.jsx.
 * Provides the mobile drawer trigger, active section heading, and optional status pill.
 */
import { Menu } from "lucide-react";

export default function Navbar({
  title,
  subtitle,
  statusLabel,
  isMobileMenuOpen = false,
  onOpenMobileMenu,
}) {
  return (
    <header
      className="sticky top-0 z-30 border-b"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              aria-expanded={isMobileMenuOpen}
              className="inline-flex rounded-xl border p-2 text-[#18222B] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43] lg:hidden"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight text-[#18222B] sm:text-xl">
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-xs text-[#5A6872]">{subtitle}</p>
            )}
          </div>
        </div>

        {statusLabel && (
          <span
            className="shrink-0 rounded-full border px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
              color: "var(--brand-secondary)",
            }}
          >
            {statusLabel}
          </span>
        )}
      </div>
    </header>
  );
}
