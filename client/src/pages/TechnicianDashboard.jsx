/**
 * Technician dashboard displaying assigned maintenance tickets and enforcing
 * the workflow transitions: Assigned -> In Progress -> Resolved (with note & optional resolvedImage).
 */
import { useCallback, useEffect, useState } from "react";
import { Play, CheckCircle2, Upload } from "lucide-react";
import Navbar from "../components/Navbar";
import StatusBadge from "../components/StatusBadge";
import TicketModal from "../components/TicketModal";
import apiClient from "../api/client";
import { env } from "../config/env";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function TechnicianDashboard() {
  const [tickets, setTickets] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [resolutionNotes, setResolutionNotes] = useState({});
  const [resolvedImages, setResolvedImages] = useState({});
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const activeQueueCount = tickets.filter((t) =>
    ["Assigned", "In Progress"].includes(t.status)
  ).length;
  useDocumentTitle("Technician Queue", activeQueueCount);

  const loadQueue = useCallback(async () => {
    try {
      const { data } = await apiClient.get("/tickets");
      setTickets(data?.tickets || data || []);
    } catch {
      setFeedback({ type: "error", message: "Unable to load assigned tickets." });
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleStartWork = async (ticketId) => {
    setFeedback({ type: "", message: "" });
    try {
      await apiClient.patch(`/tickets/${ticketId}/start`);
      setFeedback({ type: "success", message: "Ticket moved to In Progress." });
      loadQueue();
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
    if (note) formData.append("resolutionNote", note);
    if (file) formData.append("resolvedImage", file);

    try {
      await apiClient.patch(`/tickets/${ticketId}/resolve`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFeedback({ type: "success", message: "Ticket marked as Resolved." });
      loadQueue();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Could not complete fix.",
      });
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-[#18222B]">Technician Queue</h1>
          <p className="text-sm text-[#5A6872]">
            Start assigned repairs and submit resolution notes with optional completion photos.
          </p>
        </div>

        {feedback.message && (
          <div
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

        {tickets.length === 0 ? (
          <div className="rounded-2xl border border-[#E2DBD0] bg-white p-6 text-sm text-[#5A6872]">
            No tickets currently assigned to you.
          </div>
        ) : (
          <div className="space-y-4">
            {tickets.map((ticket) => (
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
                      {ticket.category} • Flat {ticket.flatId?.flatNumber || ticket.flatNumber || "—"}
                    </p>
                    <p className="mt-2 text-sm text-[#18222B]">{ticket.description}</p>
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
                          {resolvedImages[ticket._id]?.name || "Attach completion photo (optional)"}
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

      <TicketModal
        isOpen={Boolean(selectedTicket)}
        mode="inspect"
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
      />
    </div>
  );
}
