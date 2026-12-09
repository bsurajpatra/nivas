/**
 * Top navigation bar showing the circular Nivas emblem, user role badge,
 * assigned flat label (when applicable), and logout button.
 */
import { LogOut, Home } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const ROLE_LABELS = {
  resident: "Resident",
  admin: "Admin",
  tech: "Technician",
  guard: "Guard",
};

export default function Navbar() {
  const { user, logout } = useAuth();

  const roleLabel = ROLE_LABELS[user?.role] || user?.role || "Member";
  const flatLabel =
    user?.flatNumber ||
    user?.flat?.flatNumber ||
    user?.flat?.label ||
    null;

  return (
    <header
      className="sticky top-0 z-30 border-b"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Nivas emblem"
            className="h-10 w-10 rounded-full object-cover ring-2 ring-[#E2DBD0]"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-[#18222B]">
                Nivas
              </span>
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: "#1E3A4C",
                  color: "#FFFFFF",
                }}
              >
                {roleLabel}
              </span>
            </div>
            <p className="text-xs text-[#5A6872]">
              Residential Community Operations
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {flatLabel && (
            <span
              className="hidden items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium sm:inline-flex"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Home className="h-3.5 w-3.5 text-[#D96B43]" />
              Flat {flatLabel}
            </span>
          )}

          {user?.name && (
            <span className="hidden text-sm font-medium text-[#5A6872] md:inline">
              {user.name}
            </span>
          )}

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition hover:bg-[#F1ECE4]"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <LogOut className="h-4 w-4 text-[#D96B43]" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}
