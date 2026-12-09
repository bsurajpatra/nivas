/**
 * Admin management console providing society KPIs, technician ticket assignment,
 * amenity and notice creation, and flat maintenance dues tracking.
 */
import { useCallback, useEffect, useState } from "react";
import { Building2, Wrench, Bell, Receipt } from "lucide-react";
import Navbar from "../components/Navbar";
import StatusBadge from "../components/StatusBadge";
import TicketModal from "../components/TicketModal";
import apiClient from "../api/client";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function AdminDashboard() {
  const [tickets, setTickets] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [amenities, setAmenities] = useState([]);
  const [notices, setNotices] = useState([]);
  const [dues, setDues] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const [amenityName, setAmenityName] = useState("");
  const [amenityLocation, setAmenityLocation] = useState("");
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");

  const openTicketCount = tickets.filter((t) => t.status === "Open").length;
  useDocumentTitle("Admin Console", openTicketCount);

  const loadAdminData = useCallback(async () => {
    const [ticketsRes, techRes, amenitiesRes, noticesRes, duesRes] =
      await Promise.allSettled([
        apiClient.get("/tickets"),
        apiClient.get("/auth/technicians"),
        apiClient.get("/bookings/amenities"),
        apiClient.get("/notices"),
        apiClient.get("/dues"),
      ]);

    if (ticketsRes.status === "fulfilled") {
      setTickets(ticketsRes.value.data?.tickets || ticketsRes.value.data || []);
    }
    if (techRes.status === "fulfilled") {
      setTechnicians(techRes.value.data?.technicians || techRes.value.data || []);
    }
    if (amenitiesRes.status === "fulfilled") {
      setAmenities(amenitiesRes.value.data?.amenities || amenitiesRes.value.data || []);
    }
    if (noticesRes.status === "fulfilled") {
      setNotices(noticesRes.value.data?.notices || noticesRes.value.data || []);
    }
    if (duesRes.status === "fulfilled") {
      setDues(duesRes.value.data?.dues || duesRes.value.data || []);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleAssignTechnician = async (ticketId, technicianId) => {
    if (!technicianId) return;
    try {
      await apiClient.patch(`/tickets/${ticketId}/assign`, { technicianId });
      setFeedback({ type: "success", message: "Technician assigned to ticket." });
      loadAdminData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to assign technician.",
      });
    }
  };

  const handleCreateAmenity = async (event) => {
    event.preventDefault();
    try {
      await apiClient.post("/bookings/amenities", {
        name: amenityName.trim(),
        location: amenityLocation.trim(),
      });
      setAmenityName("");
      setAmenityLocation("");
      setFeedback({ type: "success", message: "Amenity added." });
      loadAdminData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to create amenity.",
      });
    }
  };

  const handleCreateNotice = async (event) => {
    event.preventDefault();
    try {
      await apiClient.post("/notices", {
        title: noticeTitle.trim(),
        body: noticeBody.trim(),
      });
      setNoticeTitle("");
      setNoticeBody("");
      setFeedback({ type: "success", message: "Notice published to residents." });
      loadAdminData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to publish notice.",
      });
    }
  };

  const handleMarkDuePaid = async (dueId) => {
    try {
      await apiClient.patch(`/dues/${dueId}/pay`);
      setFeedback({ type: "success", message: "Due marked as paid." });
      loadAdminData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to update due status.",
      });
    }
  };

  const unpaidDuesCount = dues.filter(
    (d) => String(d.status).toLowerCase() !== "paid"
  ).length;

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-[#18222B]">Admin Console</h1>
          <p className="text-sm text-[#5A6872]">
            Monitor society operations, assign technicians, publish notices, and manage dues.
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

        {/* KPI summary row */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard icon={Wrench} label="Open Tickets" value={openTicketCount} />
          <KpiCard icon={Wrench} label="Total Tickets" value={tickets.length} />
          <KpiCard icon={Building2} label="Amenities" value={amenities.length} />
          <KpiCard icon={Receipt} label="Pending Dues" value={unpaidDuesCount} />
        </section>

        {/* Ticket assignment queue */}
        <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
          <h2 className="mb-4 text-base font-bold text-[#18222B]">
            Maintenance Ticket Assignment
          </h2>
          {tickets.length === 0 ? (
            <p className="text-sm text-[#5A6872]">No tickets available.</p>
          ) : (
            <div className="space-y-3">
              {tickets.map((ticket) => (
                <div
                  key={ticket._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#18222B]">{ticket.title}</span>
                      <StatusBadge status={ticket.status} />
                    </div>
                    <p className="mt-1 text-xs text-[#5A6872]">
                      {ticket.category} • Flat {ticket.flatId?.flatNumber || ticket.flatNumber || "—"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTicket(ticket)}
                      className="rounded-lg border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1E3A4C]"
                    >
                      Inspect
                    </button>
                    {ticket.status === "Open" && (
                      <select
                        defaultValue=""
                        onChange={(e) => handleAssignTechnician(ticket._id, e.target.value)}
                        className="rounded-lg border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-medium"
                      >
                        <option value="" disabled>
                          Assign technician...
                        </option>
                        {technicians.map((tech) => (
                          <option key={tech._id} value={tech._id}>
                            {tech.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Amenity & Notice creation */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
              <Building2 className="h-4 w-4 text-[#D96B43]" />
              Add Amenity
            </h2>
            <form onSubmit={handleCreateAmenity} className="space-y-3">
              <input
                type="text"
                value={amenityName}
                onChange={(e) => setAmenityName(e.target.value)}
                placeholder="Amenity name (e.g., Clubhouse Hall)"
                className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                required
              />
              <input
                type="text"
                value={amenityLocation}
                onChange={(e) => setAmenityLocation(e.target.value)}
                placeholder="Location (e.g., Tower A Ground Floor)"
                className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl px-4 py-2 text-sm font-semibold text-white"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                Create Amenity
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
              <Bell className="h-4 w-4 text-[#D96B43]" />
              Publish Society Notice ({notices.length})
            </h2>
            <form onSubmit={handleCreateNotice} className="space-y-3">
              <input
                type="text"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="Notice title"
                className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                required
              />
              <textarea
                rows={2}
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder="Announcement details..."
                className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                required
              />
              <button
                type="submit"
                className="rounded-xl px-4 py-2 text-sm font-semibold text-white"
                style={{ backgroundColor: "var(--brand-secondary)" }}
              >
                Publish Notice
              </button>
            </form>
          </section>
        </div>

        {/* Society dues overview */}
        <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
          <h2 className="mb-4 text-base font-bold text-[#18222B]">
            Society Dues Overview
          </h2>
          {dues.length === 0 ? (
            <p className="text-sm text-[#5A6872]">No dues records available.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {dues.map((due) => (
                <div
                  key={due._id}
                  className="flex items-center justify-between rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#18222B]">
                      Flat {due.flatId?.flatNumber || due.flatNumber || "—"} • {due.month || due.billingPeriod}
                    </p>
                    <p className="text-xs text-[#5A6872]">₹{due.amount}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={due.status} />
                    {String(due.status).toLowerCase() !== "paid" && (
                      <button
                        type="button"
                        onClick={() => handleMarkDuePaid(due._id)}
                        className="text-xs font-semibold text-[#1E3A4C] hover:underline"
                      >
                        Mark Paid
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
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

function KpiCard({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
          {label}
        </span>
        <Icon className="h-4 w-4 text-[#D96B43]" />
      </div>
      <p className="mt-2 text-3xl font-bold text-[#18222B]">{value}</p>
    </div>
  );
}
