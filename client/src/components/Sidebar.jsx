/**
 * Accessible responsive navigation rail and mobile slide-over drawer for Nivas.
 * Renders as a sticky sidebar on desktop (with collapse toggle) and a keyboard-dismissible
 * drawer with backdrop overlay on smaller screens.
 */
import { useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Home,
  LogOut,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const ROLE_LABELS = {
  resident: "Resident",
  admin: "Admin",
  technician: "Technician",
  guard: "Guard",
};

export default function Sidebar({
  navItems = [],
  activeItem,
  onSelectItem,
  isMobileOpen = false,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
}) {
  const { user, logout } = useAuth();

  const roleLabel = ROLE_LABELS[user?.role] || user?.role || "Member";
  const flatLabel =
    user?.flatId?.flatNumber ||
    user?.flatNumber ||
    user?.flat?.flatNumber ||
    null;

  // Close the mobile drawer on Escape key press for keyboard accessibility.
  useEffect(() => {
    if (!isMobileOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onCloseMobile?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const handleNavClick = (itemId) => {
    onSelectItem?.(itemId);
    onCloseMobile?.();
  };

  const renderSidebarBody = (mobileDrawer = false) => {
    const collapsed = !mobileDrawer && isCollapsed;

    return (
      <div className="flex h-full flex-col justify-between">
        <div>
          {/* Brand header with circular Nivas logo and desktop collapse / mobile close control */}
          <div
            className={`flex items-center border-b px-4 py-4 ${
              collapsed ? "justify-center" : "justify-between"
            }`}
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center gap-3 overflow-hidden">
              <img
                src="/logo.png"
                alt="Nivas emblem"
                className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-[#E2DBD0]"
              />
              {!collapsed && (
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold tracking-tight text-[#18222B]">
                    Nivas
                  </p>
                  <p className="truncate text-[11px] font-medium text-[#5A6872]">
                    Community Operations
                  </p>
                </div>
              )}
            </div>

            {mobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[#5A6872] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
              >
                <X className="h-5 w-5" />
              </button>
            ) : (
              onToggleCollapse && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-expanded={!isCollapsed}
                  aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  className="hidden rounded-lg p-1.5 text-[#5A6872] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43] lg:inline-flex"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronLeft className="h-4 w-4" />
                  )}
                </button>
              )
            )}
          </div>

          {/* Authenticated user summary: role badge + optional flat number */}
          {!collapsed && (
            <div
              className="mx-3 mt-4 rounded-2xl border p-3.5"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                  style={{ backgroundColor: "var(--brand-secondary)" }}
                >
                  {roleLabel}
                </span>
                {flatLabel && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#18222B]">
                    <Home className="h-3.5 w-3.5 text-[#D96B43]" />
                    {flatLabel}
                  </span>
                )}
              </div>
              {user?.name && (
                <p className="mt-2 truncate text-sm font-semibold text-[#18222B]">
                  {user.name}
                </p>
              )}
              {user?.email && (
                <p className="truncate text-xs text-[#5A6872]">{user.email}</p>
              )}
            </div>
          )}

          {/* Primary role navigation sections */}
          <nav
            aria-label="Primary navigation"
            className="mt-4 space-y-1.5 px-3"
          >
            {navItems.map(({ id, label, icon: Icon, badgeCount = 0 }) => {
              const isActive = activeItem === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavClick(id)}
                  aria-current={isActive ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  className={`flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43] focus-visible:ring-offset-2 ${
                    collapsed ? "justify-center" : "justify-between"
                  }`}
                  style={{
                    backgroundColor: isActive
                      ? "var(--brand-primary)"
                      : "transparent",
                    color: isActive ? "#FFFFFF" : "var(--text-primary)",
                  }}
                >
                  <span className="flex items-center gap-3 overflow-hidden">
                    {Icon && (
                      <Icon
                        className="h-4 w-4 shrink-0"
                        style={{
                          color: isActive ? "#FFFFFF" : "var(--brand-secondary)",
                        }}
                      />
                    )}
                    {!collapsed && <span className="truncate">{label}</span>}
                  </span>

                  {!collapsed && badgeCount > 0 && (
                    <span
                      className="ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: isActive
                          ? "rgba(255, 255, 255, 0.22)"
                          : "var(--bg-subtle)",
                        color: isActive ? "#FFFFFF" : "var(--brand-primary)",
                      }}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom logout action */}
        <div
          className="border-t p-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={logout}
            title={collapsed ? "Logout" : undefined}
            className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43] focus-visible:ring-offset-2 ${
              collapsed ? "justify-center" : ""
            }`}
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <LogOut className="h-4 w-4 shrink-0 text-[#D96B43]" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop sticky rail */}
      <aside
        aria-label="Sidebar navigation"
        className={`hidden shrink-0 border-r transition-all duration-200 lg:sticky lg:top-0 lg:block lg:h-screen ${
          isCollapsed ? "w-20" : "w-68"
        }`}
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile slide-over drawer + backdrop */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/45"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside
            aria-label="Mobile navigation drawer"
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
