/**
 * Gate security console paired with the accessible Sidebar & mobile drawer.
 * Verifies 6-digit visitor passes via POST /api/visitors/verify, displays live
 * inside-community logs, and shows staff-visible notices in a dedicated tab.
 */
import { useCallback, useEffect, useState } from "react";
import { Bell, ClipboardList, LogIn, Pin, ShieldCheck, Users } from "lucide-react";
import Navbar from "../components/Navbar";
import Sidebar from "../components/Sidebar";
import StatusBadge from "../components/StatusBadge";
import apiClient from "../api/client";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function GuardGate() {
  const [activeSection, setActiveSection] = useState("verify");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [passCode, setPassCode] = useState("");
  const [passes, setPasses] = useState([]);
  const [notices, setNotices] = useState([]);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const activeVisitors = passes.filter((p) => p.status === "Checked In");

  const navItems = [
    { id: "verify", label: "Gate Verification", icon: ShieldCheck },
    {
      id: "active",
      label: "Active Visitors",
      icon: Users,
      badgeCount: activeVisitors.length,
    },
    { id: "history", label: "All Passes Log", icon: ClipboardList },
    {
      id: "notices",
      label: "Notices",
      icon: Bell,
      badgeCount: notices.length,
    },
  ];

  const activeNavItem =
    navItems.find((item) => item.id === activeSection) || navItems[0];
  useDocumentTitle(`${activeNavItem.label} — Gate`, activeVisitors.length);

  const loadGateData = useCallback(async () => {
    const [passesRes, noticesRes] = await Promise.allSettled([
      apiClient.get("/visitors"),
      apiClient.get("/notices"),
    ]);

    if (passesRes.status === "fulfilled") {
      setPasses(passesRes.value.data?.passes || []);
    } else {
      setFeedback({ type: "error", message: "Unable to load visitor passes." });
    }

    if (noticesRes.status === "fulfilled") {
      setNotices(noticesRes.value.data?.notices || []);
    }
  }, []);

  useEffect(() => {
    loadGateData();
  }, [loadGateData]);

  const handleVerifyPass = async (codeOverride = null) => {
    const cleaned = (codeOverride ?? passCode).trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setFeedback({
        type: "error",
        message: "Enter a valid 6-digit visitor code.",
      });
      return;
    }

    setFeedback({ type: "", message: "" });
    try {
      const { data } = await apiClient.post("/visitors/verify", {
        passCode: cleaned,
      });
      if (!codeOverride) setPassCode("");
      setFeedback({
        type: "success",
        message:
          data?.action === "checked_in"
            ? `Visitor ${cleaned} checked in.`
            : `Visitor ${cleaned} checked out.`,
      });
      loadGateData();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err.response?.data?.message || "Failed to verify visitor pass.",
      });
    }
  };

  return (
    <div className="flex min-h-screen">
      <Sidebar
        navItems={navItems}
        activeItem={activeSection}
        onSelectItem={setActiveSection}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          title={activeNavItem.label}
          subtitle="Gate Security • Verify 6-digit resident passes & view staff notices"
          statusLabel={`${activeVisitors.length} Inside`}
          isMobileMenuOpen={isMobileMenuOpen}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          {feedback.message && (
            <div
              role="status"
              className="rounded-xl px-4 py-3 text-sm font-medium"
              style={{
                backgroundColor:
                  feedback.type === "error"
                    ? "var(--status-danger-bg)"
                    : "var(--status-success-bg)",
                color:
                  feedback.type === "error"
                    ? "var(--status-danger-fg)"
                    : "var(--status-success-fg)",
              }}
            >
              {feedback.message}
            </div>
          )}

          {activeSection === "verify" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-6">
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-[#18222B]">
                <ShieldCheck className="h-5 w-5 text-[#D96B43]" />
                Verify 6-Digit Visitor Pass
              </h2>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={passCode}
                  onChange={(e) => setPassCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="Enter 6-digit code"
                  className="flex-1 rounded-xl border border-[#E2DBD0] px-4 py-3 font-mono text-lg tracking-widest outline-none focus:border-[#D96B43]"
                />
                <button
                  type="button"
                  onClick={() => handleVerifyPass()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  <LogIn className="h-4 w-4" />
                  Verify / Check In or Out
                </button>
              </div>
            </section>
          )}

          {(activeSection === "verify" || activeSection === "active") && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 text-base font-bold text-[#18222B]">
                Active Visitors Inside ({activeVisitors.length})
              </h2>

              {activeVisitors.length === 0 ? (
                <p className="text-sm text-[#5A6872]">
                  No visitors currently checked in.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {activeVisitors.map((visitor) => (
                    <div
                      key={visitor._id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                    >
                      <div>
                        <p className="font-semibold text-[#18222B]">
                          {visitor.visitorName}
                        </p>
                        <p className="text-xs text-[#5A6872]">
                          Flat {visitor.flatId?.flatNumber || "—"} •{" "}
                          {visitor.visitorType}
                        </p>
                        <p className="mt-1 font-mono text-xs font-bold text-[#D96B43]">
                          Code: {visitor.passCode}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        <StatusBadge status={visitor.status} />
                        <button
                          type="button"
                          onClick={() => handleVerifyPass(visitor.passCode)}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-white"
                          style={{ backgroundColor: "var(--brand-secondary)" }}
                        >
                          Check Out
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeSection === "history" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 text-base font-bold text-[#18222B]">
                All Visitor Passes ({passes.length})
              </h2>
              {passes.length === 0 ? (
                <p className="text-sm text-[#5A6872]">No visitor passes found.</p>
              ) : (
                <div className="space-y-2.5">
                  {passes.map((pass) => (
                    <div
                      key={pass._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#18222B]">
                          {pass.visitorName}{" "}
                          <span className="font-normal text-[#5A6872]">
                            ({pass.visitorType})
                          </span>
                        </p>
                        <p className="text-xs text-[#5A6872]">
                          Flat {pass.flatId?.flatNumber || "—"} • Code{" "}
                          <span className="font-mono font-bold text-[#D96B43]">
                            {pass.passCode}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <StatusBadge status={pass.status} />
                        {["Expected", "Checked In"].includes(pass.status) && (
                          <button
                            type="button"
                            onClick={() => handleVerifyPass(pass.passCode)}
                            className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1 text-xs font-semibold text-[#1E3A4C]"
                          >
                            {pass.status === "Expected" ? "Check In" : "Check Out"}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeSection === "notices" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
                <Bell className="h-4 w-4 text-[#D96B43]" />
                Staff & Community Notices
              </h2>
              {notices.length === 0 ? (
                <p className="text-sm text-[#5A6872]">
                  No staff-visible notices published right now.
                </p>
              ) : (
                <div className="space-y-3">
                  {notices.map((notice) => (
                    <article
                      key={notice._id}
                      className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#18222B]">
                          {notice.pinned && (
                            <Pin className="h-3.5 w-3.5 text-[#D96B43]" />
                          )}
                          {notice.title}
                        </h3>
                        <StatusBadge status={notice.category} />
                      </div>
                      <p className="mt-2 text-sm text-[#5A6872]">
                        {notice.body}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
