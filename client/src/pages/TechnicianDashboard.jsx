/**
 * Technician dashboard paired with the accessible Sidebar & mobile drawer.
 * Displays assigned maintenance tickets, completed repairs, and staff-visible Notices,
 * keeping each section independent and synchronized with useDocumentTitle.
 */
import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCircle2, Pin, Play, Upload, Wrench } from "lucide-react";
import Navbar from "../components/Navbar";
import Sidebar from "../components/Sidebar";
import StatusBadge from "../components/StatusBadge";
import TicketModal from "../components/TicketModal";
import apiClient from "../api/client";
import { env } from "../config/env";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function TechnicianDashboard() {
  const [activeSection, setActiveSection] = useState("queue");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [tickets, setTickets] = useState([]);
  const [notices, setNotices] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [resolutionNotes, setResolutionNotes] = useState({});
  const [resolvedImages, setResolvedImages] = useState({});
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const activeTickets = tickets.filter((t) =>
    ["Assigned", "In Progress"].includes(t.status)
  );
  const completedTickets = tickets.filter((t) =>
    ["Resolved", "Verified"].includes(t.status)
  );

  const navItems = [
    {
      id: "queue",
      label: "Active Queue",
      icon: Wrench,
      badgeCount: activeTickets.length,
    },
    {
      id: "completed",
      label: "Completed History",
      icon: CheckCircle2,
      badgeCount: completedTickets.length,
    },
    {
      id: "notices",
      label: "Notices",
      icon: Bell,
      badgeCount: notices.length,
    },
  ];

  const activeNavItem =
    navItems.find((item) => item.id === activeSection) || navItems[0];
  useDocumentTitle(`${activeNavItem.label} — Technician`, activeTickets.length);

  const loadData = useCallback(async () => {
    const [ticketsRes, noticesRes] = await Promise.allSettled([
      apiClient.get("/tickets"),
      apiClient.get("/notices"),
    ]);

    if (ticketsRes.status === "fulfilled") {
      setTickets(ticketsRes.value.data?.tickets || []);
    } else {
      setFeedback({
        type: "error",
        message: "Unable to load assigned tickets.",
      });
    }

    if (noticesRes.status === "fulfilled") {
      setNotices(noticesRes.value.data?.notices || []);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStartWork = async (ticketId) => {
    setFeedback({ type: "", message: "" });
    try {
      await apiClient.patch(`/tickets/${ticketId}/status`, {
        status: "In Progress",
        note: "Technician started repair work",
      });
      setFeedback({
        type: "success",
        message: "Ticket moved to In Progress.",
      });
      loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Could not start ticket.",
      });
    }
  };

  const handleCompleteFix = async (ticketId) => {
    setFeedback({ type: "", message: "" });
    const note = (resolutionNotes[ticketId] || "").trim();
    const file = resolvedImages[ticketId];

    const formData = new FormData();
    formData.append("status", "Resolved");
    if (note) formData.append("note", note);
    if (file) formData.append("resolvedImage", file);

    try {
      await apiClient.patch(`/tickets/${ticketId}/status`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFeedback({ type: "success", message: "Ticket marked as Resolved." });
      loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Could not complete fix.",
      });
    }
  };

  const displayedTickets =
    activeSection === "queue" ? activeTickets : completedTickets;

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
          subtitle="Technician Portal • Start repairs, upload completion photos & view staff notices"
          statusLabel={`${activeTickets.length} Active`}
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

          {activeSection === "notices" ? (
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
          ) : displayedTickets.length === 0 ? (
            <div className="rounded-2xl border border-[#E2DBD0] bg-white p-6 text-sm text-[#5A6872]">
              {activeSection === "queue"
                ? "No active tickets currently assigned to you."
                : "No completed repairs recorded yet."}
            </div>
          ) : (
            <div className="space-y-4">
              {displayedTickets.map((ticket) => (
                <div
                  key={ticket._id}
                  className="rounded-2xl border border-[#E2DBD0] bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-[#18222B]">
                          {ticket.title}
                        </h2>
                        <StatusBadge status={ticket.status} />
                      </div>
                      <p className="mt-1 text-xs text-[#5A6872]">
                        {ticket.category} • Flat{" "}
                        {ticket.flatId?.flatNumber || "—"}
                      </p>
                      <p className="mt-2 text-sm text-[#18222B]">
                        {ticket.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedTicket(ticket)}
                      className="rounded-lg border border-[#E2DBD0] px-3 py-1.5 text-xs font-semibold text-[#1E3A4C]"
                    >
                      View Timeline
                    </button>
                  </div>

                  {ticket.issueImageUrl && (
                    <img
                      src={`${env.apiBaseUrl}${ticket.issueImageUrl}`}
                      alt={ticket.title}
                      className="mt-3 max-h-44 rounded-xl border border-[#E2DBD0] object-cover"
                    />
                  )}

                  {ticket.status === "Assigned" && (
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() => handleStartWork(ticket._id)}
                        className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white"
                        style={{ backgroundColor: "var(--brand-primary)" }}
                      >
                        <Play className="h-4 w-4" />
                        Start Work
                      </button>
                    </div>
                  )}

                  {ticket.status === "In Progress" && (
                    <div className="mt-4 space-y-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4">
                      <textarea
                        rows={2}
                        value={resolutionNotes[ticket._id] || ""}
                        onChange={(e) =>
                          setResolutionNotes((prev) => ({
                            ...prev,
                            [ticket._id]: e.target.value,
                          }))
                        }
                        placeholder="Describe the completed fix..."
                        className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#E2DBD0] bg-white px-3 py-2 text-xs font-medium text-[#5A6872]">
                          <Upload className="h-4 w-4 text-[#D96B43]" />
                          <span>
                            {resolvedImages[ticket._id]?.name ||
                              "Attach completion photo (optional)"}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) =>
                              setResolvedImages((prev) => ({
                                ...prev,
                                [ticket._id]: e.target.files?.[0] || null,
                              }))
                            }
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => handleCompleteFix(ticket._id)}
                          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white"
                          style={{ backgroundColor: "var(--brand-secondary)" }}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Complete Fix
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      <TicketModal
        isOpen={Boolean(selectedTicket)}
        mode="inspect"
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
      />
    </div>
  );
}
