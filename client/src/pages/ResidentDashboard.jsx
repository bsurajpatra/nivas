/**
 * Resident portal covering amenity slot bookings, maintenance tickets (with image upload
 * and Fix Verification), 6-digit visitor passes, monthly dues, and society notices.
 */
import { useCallback, useEffect, useState } from "react";
import { Calendar, Wrench, ShieldCheck, Receipt, Bell, Plus } from "lucide-react";
import Navbar from "../components/Navbar";
import StatusBadge from "../components/StatusBadge";
import SlotGrid, { DEFAULT_TIME_SLOTS } from "../components/SlotGrid";
import TicketModal from "../components/TicketModal";
import apiClient from "../api/client";
import { env } from "../config/env";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

const TABS = [
  { id: "bookings", label: "Amenities", icon: Calendar },
  { id: "tickets", label: "Tickets", icon: Wrench },
  { id: "visitors", label: "Visitor Passes", icon: ShieldCheck },
  { id: "dues", label: "Dues & Notices", icon: Receipt },
];

export default function ResidentDashboard() {
  const [activeTab, setActiveTab] = useState("bookings");
  const [amenities, setAmenities] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [bookedSlots, setBookedSlots] = useState([]);
  const [selectedAmenityId, setSelectedAmenityId] = useState("");
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [selectedSlot, setSelectedSlot] = useState(null);

  const [tickets, setTickets] = useState([]);
  const [modalMode, setModalMode] = useState("create");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);

  const [passes, setPasses] = useState([]);
  const [visitorName, setVisitorName] = useState("");
  const [visitorPurpose, setVisitorPurpose] = useState("");
  const [visitorDate, setVisitorDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const [dues, setDues] = useState([]);
  const [notices, setNotices] = useState([]);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const unpaidDuesCount = dues.filter(
    (item) => String(item.status).toLowerCase() !== "paid"
  ).length;
  useDocumentTitle("Resident Portal", unpaidDuesCount);

  const loadDashboardData = useCallback(async () => {
    try {
      const [amenitiesRes, bookingsRes, ticketsRes, passesRes, duesRes, noticesRes] =
        await Promise.allSettled([
          apiClient.get("/bookings/amenities"),
          apiClient.get("/bookings/mine"),
          apiClient.get("/tickets"),
          apiClient.get("/visitors"),
          apiClient.get("/dues"),
          apiClient.get("/notices"),
        ]);

      if (amenitiesRes.status === "fulfilled") {
        const list = amenitiesRes.value.data?.amenities || amenitiesRes.value.data || [];
        setAmenities(list);
        if (list.length > 0 && !selectedAmenityId) {
          setSelectedAmenityId(list[0]._id);
        }
      }
      if (bookingsRes.status === "fulfilled") {
        setBookings(bookingsRes.value.data?.bookings || bookingsRes.value.data || []);
      }
      if (ticketsRes.status === "fulfilled") {
        setTickets(ticketsRes.value.data?.tickets || ticketsRes.value.data || []);
      }
      if (passesRes.status === "fulfilled") {
        setPasses(passesRes.value.data?.passes || passesRes.value.data || []);
      }
      if (duesRes.status === "fulfilled") {
        setDues(duesRes.value.data?.dues || duesRes.value.data || []);
      }
      if (noticesRes.status === "fulfilled") {
        setNotices(noticesRes.value.data?.notices || noticesRes.value.data || []);
      }
    } catch {
      setFeedback({ type: "error", message: "Unable to load resident dashboard data." });
    }
  }, [selectedAmenityId]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Refresh booked slots whenever amenity or date changes so occupied slots disable accurately.
  useEffect(() => {
    if (!selectedAmenityId || !selectedDate) return;
    apiClient
      .get("/bookings/availability", {
        params: { amenityId: selectedAmenityId, date: selectedDate },
      })
      .then(({ data }) => {
        const occupied = data?.bookedSlots || data?.bookedStartTimes || [];
        setBookedSlots(occupied.map((item) => (typeof item === "string" ? item : item.startTime)));
      })
      .catch(() => setBookedSlots([]));
  }, [selectedAmenityId, selectedDate]);

  const handleBookSlot = async () => {
    if (!selectedAmenityId || !selectedSlot) return;
    setFeedback({ type: "", message: "" });
    try {
      await apiClient.post("/bookings", {
        amenityId: selectedAmenityId,
        date: selectedDate,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
      });
      setSelectedSlot(null);
      setFeedback({ type: "success", message: "Amenity slot booked successfully." });
      loadDashboardData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to book slot.",
      });
    }
  };

  const handleCancelBooking = async (bookingId) => {
    try {
      await apiClient.patch(`/bookings/${bookingId}/cancel`);
      setFeedback({ type: "success", message: "Booking cancelled." });
      loadDashboardData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Could not cancel booking.",
      });
    }
  };

  const handleCreateTicket = async (formData) => {
    await apiClient.post("/tickets", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    setFeedback({ type: "success", message: "Maintenance ticket submitted." });
    loadDashboardData();
  };

  const handleVerifyFix = async (ticketId) => {
    try {
      await apiClient.patch(`/tickets/${ticketId}/verify`);
      setIsTicketModalOpen(false);
      setFeedback({ type: "success", message: "Fix verified and ticket closed." });
      loadDashboardData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Unable to verify fix.",
      });
    }
  };

  const handleCreateVisitorPass = async (event) => {
    event.preventDefault();
    setFeedback({ type: "", message: "" });
    try {
      await apiClient.post("/visitors", {
        visitorName: visitorName.trim(),
        purpose: visitorPurpose.trim(),
        validDate: visitorDate,
      });
      setVisitorName("");
      setVisitorPurpose("");
      setFeedback({ type: "success", message: "6-digit visitor pass generated." });
      loadDashboardData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to create visitor pass.",
      });
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#18222B]">Resident Portal</h1>
            <p className="text-sm text-[#5A6872]">
              Book amenities, track maintenance tickets, issue gate passes, and review dues.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition"
                  style={{
                    backgroundColor: active ? "var(--brand-secondary)" : "var(--bg-surface)",
                    borderColor: active ? "var(--brand-secondary)" : "var(--border-subtle)",
                    color: active ? "#FFFFFF" : "var(--text-primary)",
                  }}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {feedback.message && (
          <div
            className="mb-5 rounded-xl px-4 py-3 text-sm font-medium"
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

        {activeTab === "bookings" && (
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5 lg:col-span-2">
              <h2 className="mb-4 text-base font-bold text-[#18222B]">
                Book an Amenity Slot
              </h2>

              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#5A6872]">
                    Amenity
                  </label>
                  <select
                    value={selectedAmenityId}
                    onChange={(e) => {
                      setSelectedAmenityId(e.target.value);
                      setSelectedSlot(null);
                    }}
                    className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm"
                  >
                    {amenities.length === 0 ? (
                      <option value="">No amenities configured yet</option>
                    ) : (
                      amenities.map((amenity) => (
                        <option key={amenity._id} value={amenity._id}>
                          {amenity.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#5A6872]">
                    Date
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setSelectedSlot(null);
                    }}
                    className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <SlotGrid
                slots={DEFAULT_TIME_SLOTS}
                bookedStartTimes={bookedSlots}
                selectedStartTime={selectedSlot?.startTime}
                onSelectSlot={setSelectedSlot}
              />

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  disabled={!selectedAmenityId || !selectedSlot}
                  onClick={handleBookSlot}
                  className="rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  Confirm Booking
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 text-base font-bold text-[#18222B]">My Bookings</h2>
              <div className="space-y-3">
                {bookings.length === 0 ? (
                  <p className="text-sm text-[#5A6872]">No bookings found yet.</p>
                ) : (
                  bookings.map((booking) => (
                    <div
                      key={booking._id}
                      className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#18222B]">
                          {booking.amenityId?.name || booking.amenityName || "Amenity"}
                        </span>
                        <StatusBadge status={booking.status} />
                      </div>
                      <p className="mt-1 text-xs text-[#5A6872]">
                        {booking.date} • {booking.startTime} – {booking.endTime}
                      </p>
                      {String(booking.status).toLowerCase() === "confirmed" && (
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(booking._id)}
                          className="mt-2 text-xs font-semibold text-[#B91C1C] hover:underline"
                        >
                          Cancel booking
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {activeTab === "tickets" && (
          <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#18222B]">
                Maintenance Tickets
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalMode("create");
                  setSelectedTicket(null);
                  setIsTicketModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Plus className="h-4 w-4" />
                New Ticket
              </button>
            </div>

            {tickets.length === 0 ? (
              <p className="text-sm text-[#5A6872]">No maintenance tickets raised yet.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {tickets.map((ticket) => (
                  <div
                    key={ticket._id}
                    className="flex flex-col justify-between rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-[#18222B]">{ticket.title}</h3>
                        <StatusBadge status={ticket.status} />
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#5A6872]">
                        {ticket.category}
                      </p>
                      <p className="mt-2 line-clamp-2 text-sm text-[#5A6872]">
                        {ticket.description}
                      </p>
                      {ticket.issueImageUrl && (
                        <img
                          src={`${env.apiBaseUrl}${ticket.issueImageUrl}`}
                          alt={ticket.title}
                          className="mt-3 h-32 w-full rounded-lg border border-[#E2DBD0] object-cover"
                        />
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setModalMode("inspect");
                          setSelectedTicket(ticket);
                          setIsTicketModalOpen(true);
                        }}
                        className="text-xs font-semibold text-[#1E3A4C] hover:underline"
                      >
                        Inspect Timeline
                      </button>

                      {ticket.status === "Resolved" && (
                        <button
                          type="button"
                          onClick={() => handleVerifyFix(ticket._id)}
                          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                          style={{ backgroundColor: "var(--brand-secondary)" }}
                        >
                          Verify Fix
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "visitors" && (
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 text-base font-bold text-[#18222B]">
                Create Visitor Pass
              </h2>
              <form onSubmit={handleCreateVisitorPass} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#5A6872]">
                    Visitor Name
                  </label>
                  <input
                    type="text"
                    value={visitorName}
                    onChange={(e) => setVisitorName(e.target.value)}
                    placeholder="e.g., Rohan Verma"
                    className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#5A6872]">
                    Purpose
                  </label>
                  <input
                    type="text"
                    value={visitorPurpose}
                    onChange={(e) => setVisitorPurpose(e.target.value)}
                    placeholder="Delivery / Guest / Repair"
                    className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#5A6872]">
                    Visit Date
                  </label>
                  <input
                    type="date"
                    value={visitorDate}
                    onChange={(e) => setVisitorDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl py-2.5 text-sm font-semibold text-white"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  Generate 6-Digit Pass
                </button>
              </form>
            </section>

            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5 lg:col-span-2">
              <h2 className="mb-4 text-base font-bold text-[#18222B]">
                Issued Visitor Passes
              </h2>
              {passes.length === 0 ? (
                <p className="text-sm text-[#5A6872]">No visitor passes generated yet.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {passes.map((pass) => (
                    <div
                      key={pass._id}
                      className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#18222B]">
                          {pass.visitorName}
                        </span>
                        <StatusBadge status={pass.status} />
                      </div>
                      <p className="mt-1 text-xs text-[#5A6872]">{pass.purpose}</p>
                      <div className="mt-3 flex items-center justify-between rounded-lg bg-white px-3 py-2">
                        <span className="text-xs text-[#5A6872]">Gate Code</span>
                        <span className="font-mono text-base font-bold tracking-widest text-[#D96B43]">
                          {pass.passCode || pass.code}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "dues" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
                <Receipt className="h-4 w-4 text-[#D96B43]" />
                Monthly Maintenance Dues
              </h2>
              {dues.length === 0 ? (
                <p className="text-sm text-[#5A6872]">No maintenance dues recorded.</p>
              ) : (
                <div className="space-y-3">
                  {dues.map((due) => (
                    <div
                      key={due._id}
                      className="flex items-center justify-between rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#18222B]">
                          {due.month || due.billingPeriod}
                        </p>
                        <p className="text-xs text-[#5A6872]">
                          Amount: ₹{due.amount}
                        </p>
                      </div>
                      <StatusBadge status={due.status} />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
                <Bell className="h-4 w-4 text-[#D96B43]" />
                Society Notices
              </h2>
              {notices.length === 0 ? (
                <p className="text-sm text-[#5A6872]">No notices posted yet.</p>
              ) : (
                <div className="space-y-3">
                  {notices.map((notice) => (
                    <article
                      key={notice._id}
                      className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#18222B]">
                          {notice.title}
                        </h3>
                        {notice.category && <StatusBadge status={notice.category} />}
                      </div>
                      <p className="mt-1.5 text-sm text-[#5A6872]">{notice.body || notice.message}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <TicketModal
        isOpen={isTicketModalOpen}
        mode={modalMode}
        ticket={selectedTicket}
        onClose={() => setIsTicketModalOpen(false)}
        onSubmitCreate={handleCreateTicket}
        onVerifyFix={handleVerifyFix}
      />
    </div>
  );
}
