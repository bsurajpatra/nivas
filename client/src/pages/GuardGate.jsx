/**
 * Gate security console paired with the accessible Sidebar & mobile drawer.
 * Verifies 6-digit visitor passes via POST /api/visitors/verify, displays live
 * inside-community logs, and shows staff-visible notices in a dedicated tab.
 */
import { useCallback, useEffect, useState } from "react";
import { Bell, ClipboardList, Search, ShieldCheck } from "lucide-react";
import FeedbackBanner from "../components/FeedbackBanner";
import Navbar from "../components/Navbar";
import NoticeFeed from "../components/NoticeFeed";
import ProfilePanel from "../components/ProfilePanel";
import Sidebar from "../components/Sidebar";
import StatusBadge from "../components/StatusBadge";
import apiClient from "../api/client";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function GuardGate() {
  const [activeSection, setActiveSection] = useState("verify");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [passCode, setPassCode] = useState("");
  const [lookedUpPass, setLookedUpPass] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [passes, setPasses] = useState([]);
  const [notices, setNotices] = useState([]);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  const activeVisitors = passes.filter((p) => p.status === "Checked In");
  const unreadNoticesCount = notices.filter((n) => !n.isRead).length;

  const navItems = [
    {
      id: "verify",
      label: "Gate Verification",
      icon: ShieldCheck,
      badgeCount: activeVisitors.length,
    },
    { id: "history", label: "All Passes Log", icon: ClipboardList },
    {
      id: "notices",
      label: "Notices",
      icon: Bell,
      badgeCount: unreadNoticesCount,
    },
  ];

  const activeLabel =
    activeSection === "profile"
      ? "Profile"
      : (navItems.find((item) => item.id === activeSection) || navItems[0]).label;
  useDocumentTitle(`${activeLabel} — Gate`, activeVisitors.length);

  const loadGateData = useCallback(async () => {
    const [passesRes, noticesRes] = await Promise.allSettled([
      apiClient.get("/visitors"),
      apiClient.get("/notices"),
    ]);

    if (passesRes.status === "fulfilled") {
      setPasses(passesRes.value.data?.passes || []);
    } else {
      setFeedback({
        type: "error",
        message: extractErrorMessage(
          passesRes.reason,
          "Unable to load visitor passes."
        ),
      });
    }

    if (noticesRes.status === "fulfilled") {
      setNotices(noticesRes.value.data?.notices || []);
    } else if (passesRes.status === "fulfilled") {
      setFeedback({
        type: "error",
        message: extractErrorMessage(
          noticesRes.reason,
          "Unable to load notices."
        ),
      });
    }
  }, [setFeedback]);

  useEffect(() => {
    loadGateData();
  }, [loadGateData]);

  const handleNoticeRead = (updatedNotice) => {
    setNotices((prev) =>
      prev.map((n) => (n._id === updatedNotice._id ? updatedNotice : n))
    );
  };

  const handleLookupPass = async (event) => {
    event.preventDefault();
    const cleaned = passCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setLookedUpPass(null);
      setFeedback({
        type: "error",
        message: "Enter a valid 6-digit visitor code.",
      });
      return;
    }

    clearFeedback();
    try {
      setLookingUp(true);
      const { data } = await apiClient.get(`/visitors/lookup/${cleaned}`);
      setLookedUpPass(data?.pass || null);
    } catch (err) {
      setLookedUpPass(null);
      setFeedback({
        type: "error",
        message: extractErrorMessage(err, "Visitor pass not found."),
      });
    } finally {
      setLookingUp(false);
    }
  };

  const handleVerifyPass = async (codeToVerify) => {
    const cleaned = String(codeToVerify || "").trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setFeedback({
        type: "error",
        message: "Enter a valid 6-digit visitor code.",
      });
      return;
    }

    clearFeedback();
    try {
      const { data } = await apiClient.post("/visitors/verify", {
        passCode: cleaned,
      });
      if (data?.pass && lookedUpPass?.passCode === data.pass.passCode) {
        setLookedUpPass(data.pass);
      }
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
        message: extractErrorMessage(err, "Failed to verify visitor pass."),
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
          title={activeLabel}
          isMobileMenuOpen={isMobileMenuOpen}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          <FeedbackBanner feedback={feedback} onDismiss={clearFeedback} />

          {activeSection === "verify" && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-[#E2DBD0] bg-white p-6">
                <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-[#18222B]">
                  <ShieldCheck className="h-5 w-5 text-[#D96B43]" />
                  Lookup 6-Digit Visitor Pass
                </h2>

                <form
                  onSubmit={handleLookupPass}
                  className="flex flex-col gap-3 sm:flex-row"
                >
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
                    type="submit"
                    disabled={lookingUp}
                    className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white transition hover:brightness-95 disabled:opacity-60"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    <Search className="h-4 w-4" />
                    {lookingUp ? "Fetching..." : "Fetch Details"}
                  </button>
                </form>

                {lookedUpPass && (
                  <div className="mt-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[#5A6872]">
                        Fetched Visitor Pass
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setLookedUpPass(null);
                          setPassCode("");
                        }}
                        className="text-xs font-semibold text-[#5A6872] hover:text-[#18222B] hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                    <VisitorPassTable
                      passes={[lookedUpPass]}
                      onVerifyPass={handleVerifyPass}
                      showCheckOut
                    />
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
                <h2 className="mb-4 text-base font-bold text-[#18222B]">
                  Active Visitors Inside ({activeVisitors.length})
                </h2>

                {activeVisitors.length === 0 ? (
                  <p className="text-sm text-[#5A6872]">
                    No visitors currently checked in.
                  </p>
                ) : (
                  <VisitorPassTable
                    passes={activeVisitors}
                    onVerifyPass={handleVerifyPass}
                    showCheckOut={false}
                  />
                )}
              </section>
            </div>
          )}

          {activeSection === "history" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 text-base font-bold text-[#18222B]">
                All Visitor Passes ({passes.length})
              </h2>
              {passes.length === 0 ? (
                <p className="text-sm text-[#5A6872]">No visitor passes found.</p>
              ) : (
                <VisitorPassTable
                  passes={passes}
                  onVerifyPass={handleVerifyPass}
                  showCheckOut
                />
              )}
            </section>
          )}

          {activeSection === "notices" && (
            <NoticeFeed notices={notices} onNoticeRead={handleNoticeRead} />
          )}

          {activeSection === "profile" && <ProfilePanel />}
        </main>
      </div>
    </div>
  );
}

/**
 * Shared responsive table for Active Visitors Inside and All Visitor Passes,
 * using solid terracotta Check In and solid slate Check Out buttons.
 */
function VisitorPassTable({ passes, onVerifyPass, showCheckOut = true }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#E2DBD0]">
      <table className="min-w-full divide-y divide-[#E2DBD0] text-left text-sm">
        <thead className="bg-[#FAF8F4]">
          <tr>
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Visitor
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Type
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Flat
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Code
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Check-In
            </th>
            {showCheckOut && (
              <th
                scope="col"
                className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
              >
                Check-Out
              </th>
            )}
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Status
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Action
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2DBD0] bg-white">
          {passes.map((pass) => {
            const isExpected = pass.status === "Expected";
            const isCheckedIn = pass.status === "Checked In";
            return (
              <tr
                key={pass._id}
                className="transition hover:bg-[#FAF8F4]/75"
              >
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#18222B]">
                  {pass.visitorName}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                  {pass.visitorType}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#18222B]">
                  {pass.flatId?.flatNumber || "—"}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-[#D96B43]">
                  {pass.passCode}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                  {pass.checkInAt
                    ? new Date(pass.checkInAt).toLocaleString()
                    : "—"}
                </td>
                {showCheckOut && (
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                    {pass.checkOutAt
                      ? new Date(pass.checkOutAt).toLocaleString()
                      : "—"}
                  </td>
                )}
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={pass.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {isExpected || isCheckedIn ? (
                    <button
                      type="button"
                      onClick={() => onVerifyPass(pass.passCode)}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
                      style={{
                        backgroundColor: isExpected
                          ? "var(--brand-primary)"
                          : "var(--brand-secondary)",
                      }}
                    >
                      {isExpected ? "Check In" : "Check Out"}
                    </button>
                  ) : (
                    <span className="text-xs text-[#5A6872]">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
