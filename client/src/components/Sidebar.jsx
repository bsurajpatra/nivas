/**
 * Accessible responsive navigation rail and mobile slide-over drawer for Nivas.
 * Renders as a sticky sidebar on desktop (with collapse toggle) and a keyboard-dismissible
 * drawer with backdrop overlay on smaller screens, keeping Profile with the main navigation
 * items and Logout anchored at the bottom.
 */
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  UserCircle2,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Sidebar({
  navItems = [],
  activeItem,
  onSelectItem,
  isMobileOpen = false,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
}) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isProfileActive =
    activeItem === "profile" || location.pathname === "/profile";
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  // Close the logout modal first (then mobile drawer) on Escape key press.
  useEffect(() => {
    if (!isMobileOpen && !isLogoutModalOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (isLogoutModalOpen) {
        setIsLogoutModalOpen(false);
        return;
      }
      onCloseMobile?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileOpen, isLogoutModalOpen, onCloseMobile]);

  const handleConfirmLogout = () => {
    setIsLogoutModalOpen(false);
    onCloseMobile?.();
    logout();
  };

  const handleNavClick = (itemId) => {
    onSelectItem?.(itemId);
    onCloseMobile?.();
  };

  const handleProfileClick = () => {
    onCloseMobile?.();
    if (onSelectItem && location.pathname !== "/profile") {
      onSelectItem("profile");
      return;
    }
    navigate("/profile");
  };

  const renderSidebarBody = (mobileDrawer = false) => {
    const collapsed = !mobileDrawer && isCollapsed;

    return (
      <div className="flex h-full flex-col justify-between">
        <div>
          {/* Brand header with circular Nivas logo; stacks vertically when collapsed so the logo never squeezes */}
          <div
            className={`flex items-center border-b ${
              collapsed
                ? "flex-col justify-center gap-2 px-2 py-3.5"
                : "justify-between gap-2 px-4 py-4"
            }`}
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex min-w-0 items-center gap-3">
              <img
                src="/logo.png"
                alt="Nivas emblem"
                className="h-10 w-10 min-h-10 min-w-10 shrink-0 rounded-full object-cover ring-2 ring-[#E2DBD0]"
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
                className="shrink-0 rounded-lg p-1.5 text-[#5A6872] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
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
                  className="hidden shrink-0 rounded-lg p-1.5 text-[#5A6872] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43] lg:inline-flex"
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

            <button
              type="button"
              onClick={handleProfileClick}
              aria-label="Open profile"
              aria-current={isProfileActive ? "page" : undefined}
              title={collapsed ? "Profile" : undefined}
              className={`flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43] focus-visible:ring-offset-2 ${
                collapsed ? "justify-center" : "justify-between"
              }`}
              style={{
                backgroundColor: isProfileActive
                  ? "var(--brand-primary)"
                  : "transparent",
                color: isProfileActive ? "#FFFFFF" : "var(--text-primary)",
              }}
            >
              <span className="flex items-center gap-3 overflow-hidden">
                <UserCircle2
                  className="h-4 w-4 shrink-0"
                  style={{
                    color: isProfileActive ? "#FFFFFF" : "var(--brand-secondary)",
                  }}
                />
                {!collapsed && <span className="truncate">Profile</span>}
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom highlighted logout action (opens confirmation modal) */}
        <div
          className="border-t p-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() => setIsLogoutModalOpen(true)}
            aria-label="Logout"
            title={collapsed ? "Logout" : undefined}
            className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-bold transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] focus-visible:ring-offset-2 ${
              collapsed ? "justify-center" : "justify-center"
            }`}
            style={{
              backgroundColor: "var(--status-danger-bg)",
              borderColor: "#FCA5A5",
              color: "var(--status-danger-fg)",
            }}
          >
            <LogOut className="h-4 w-4 shrink-0" />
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

      {/* Logout confirmation modal */}
      {isLogoutModalOpen && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
          onClick={() => setIsLogoutModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border p-6 shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                style={{
                  backgroundColor: "var(--status-danger-bg)",
                  color: "var(--status-danger-fg)",
                }}
              >
                <LogOut className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="logout-modal-title"
                  className="text-base font-bold text-[#18222B]"
                >
                  Confirm Logout
                </h2>
                <p className="mt-1 text-sm text-[#5A6872]">
                  Are you sure you want to sign out of your Nivas session?
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsLogoutModalOpen(false)}
                className="rounded-xl border border-[#E2DBD0] px-4 py-2 text-sm font-semibold text-[#18222B] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A4C]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] focus-visible:ring-offset-2"
                style={{ backgroundColor: "var(--status-danger-fg)" }}
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
