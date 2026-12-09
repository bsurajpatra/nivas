/**
 * Resident portal paired with the accessible Sidebar & mobile drawer.
 * Exposes separate navigation tabs for Amenities, Tickets, Visitor Passes,
 * Maintenance Dues, and Notices, syncing useDocumentTitle on every section switch.
 */
import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Calendar,
  Pin,
  Plus,
  Receipt,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import Navbar from "../components/Navbar";
import Sidebar from "../components/Sidebar";
import SlotGrid, { DEFAULT_TIME_SLOTS } from "../components/SlotGrid";
import StatusBadge from "../components/StatusBadge";
import TicketModal from "../components/TicketModal";
import apiClient from "../api/client";
import { env } from "../config/env";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

const VISITOR_TYPES = ["Guest", "Delivery", "Cab", "Service"];

const AUDIENCE_LABELS = {
  all_residents: "All Residents",
  residents_and_staff: "Residents & Staff",
  admins_only: "Admins Only",
};

export default function ResidentDashboard() {
  const [activeTab, setActiveTab] = useState("bookings");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [amenities, setAmenities] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [slots, setSlots] = useState(DEFAULT_TIME_SLOTS);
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
  const [visitorType, setVisitorType] = useState(VISITOR_TYPES[0]);

  const [dues, setDues] = useState([]);
  const [notices, setNotices] = useState([]);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const openTicketsCount = tickets.filter((t) => t.status !== "Verified").length;
  const unpaidDuesCount = dues.filter(
    (item) => String(item.status).toLowerCase() !== "paid"
  ).length;

  // Separate sidebar items for Amenities, Tickets, Visitor Passes, Dues, and Notices.
  const navItems = [
    { id: "bookings", label: "Amenities", icon: Calendar },
    {
      id: "tickets",
      label: "Tickets",
      icon: Wrench,
      badgeCount: openTicketsCount,
    },
    { id: "visitors", label: "Visitor Passes", icon: ShieldCheck },
    {
      id: "dues",
      label: "Maintenance Dues",
      icon: Receipt,
      badgeCount: unpaidDuesCount,
    },
    {
      id: "notices",
      label: "Notices",
      icon: Bell,
      badgeCount: notices.length,
    },
  ];

  const activeNavItem =
    navItems.find((item) => item.id === activeTab) || navItems[0];
  useDocumentTitle(`${activeNavItem.label} — Resident`, unpaidDuesCount);

  const loadDashboardData = useCallback(async () => {
    try {
      const [
        amenitiesRes,
        bookingsRes,
        ticketsRes,
        passesRes,
        duesRes,
        noticesRes,
      ] = await Promise.allSettled([
        apiClient.get("/bookings/amenities"),
        apiClient.get("/bookings"),
        apiClient.get("/tickets"),
        apiClient.get("/visitors"),
        apiClient.get("/dues"),
        apiClient.get("/notices"),
      ]);

      if (amenitiesRes.status === "fulfilled") {
        const list = amenitiesRes.value.data?.amenities || [];
        setAmenities(list);
        if (list.length > 0 && !list.some((a) => a._id === selectedAmenityId)) {
          setSelectedAmenityId(list[0]._id);
        } else if (list.length === 0) {
          setSelectedAmenityId("");
        }
      }
      if (bookingsRes.status === "fulfilled") {
        setBookings(bookingsRes.value.data?.bookings || []);
      }
      if (ticketsRes.status === "fulfilled") {
        setTickets(ticketsRes.value.data?.tickets || []);
      }
      if (passesRes.status === "fulfilled") {
        setPasses(passesRes.value.data?.passes || []);
      }
      if (duesRes.status === "fulfilled") {
        setDues(duesRes.value.data?.dues || []);
      }
      if (noticesRes.status === "fulfilled") {
        setNotices(noticesRes.value.data?.notices || []);
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Unable to load resident dashboard data.",
      });
    }
  }, [selectedAmenityId]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Refresh available vs booked slots whenever the selected amenity or date changes.
  useEffect(() => {
    if (!selectedAmenityId || !selectedDate) {
      setBookedSlots([]);
      return;
    }
    apiClient
      .get("/bookings/slots", {
        params: { amenityId: selectedAmenityId, date: selectedDate },
      })
      .then(({ data }) => {
        if (Array.isArray(data?.slots) && data.slots.length > 0) {
          setSlots(data.slots);
        }
        setBookedSlots(data?.bookedStartTimes || []);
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
      setFeedback({
        type: "success",
        message: "Amenity slot booked successfully.",
      });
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
      await apiClient.patch(`/tickets/${ticketId}/status`, {
        status: "Verified",
        note: "Fix verified by resident",
      });
      setIsTicketModalOpen(false);
      setFeedback({
        type: "success",
        message: "Fix verified and ticket closed.",
      });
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
        visitorType,
      });
      setVisitorName("");
      setFeedback({
        type: "success",
        message: "6-digit visitor pass generated (valid for 24 hours).",
      });
      loadDashboardData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to create visitor pass.",
      });
    }
  };

  const handlePayDue = async (dueId) => {
    try {
      await apiClient.patch(`/dues/${dueId}/pay`);
      setFeedback({
        type: "success",
        message: "Maintenance due paid successfully.",
      });
      loadDashboardData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Payment failed.",
      });
    }
  };

  const selectedAmenity = amenities.find((a) => a._id === selectedAmenityId);

  return (
    <div className="flex min-h-screen">
      <Sidebar
        navItems={navItems}
        activeItem={activeTab}
        onSelectItem={setActiveTab}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          title={activeNavItem.label}
          subtitle="Resident Portal • Amenities, Maintenance, Gate Passes, Dues & Notices"
          statusLabel={
            unpaidDuesCount > 0 ? `${unpaidDuesCount} Due Pending` : "All Dues Paid"
          }
          isMobileMenuOpen={isMobileMenuOpen}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          {feedback.message && (
            <div
              role="status"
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
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#18222B]">
                    Book an Amenity Slot
                  </h2>
                  {selectedAmenity && (
                    <span className="text-xs font-medium text-[#5A6872]">
                      Weekly cap: {selectedAmenity.maxBookingsPerFlatPerWeek} slot(s)
                    </span>
                  )}
                </div>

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
                        <option value="">No active resident amenities available</option>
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
                  slots={slots}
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
                <h2 className="mb-4 text-base font-bold text-[#18222B]">
                  My Bookings
                </h2>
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
                            {booking.amenityId?.name || "Amenity"}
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
                <p className="text-sm text-[#5A6872]">
                  No maintenance tickets raised yet.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {tickets.map((ticket) => (
                    <div
                      key={ticket._id}
                      className="flex flex-col justify-between rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold text-[#18222B]">
                            {ticket.title}
                          </h3>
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
                      Visitor Type
                    </label>
                    <select
                      value={visitorType}
                      onChange={(e) => setVisitorType(e.target.value)}
                      className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm"
                    >
                      {VISITOR_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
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
                  <p className="text-sm text-[#5A6872]">
                    No visitor passes generated yet.
                  </p>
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
                        <p className="mt-1 text-xs text-[#5A6872]">
                          {pass.visitorType}
                        </p>
                        <div className="mt-3 flex items-center justify-between rounded-lg bg-white px-3 py-2">
                          <span className="text-xs text-[#5A6872]">Gate Code</span>
                          <span className="font-mono text-base font-bold tracking-widest text-[#D96B43]">
                            {pass.passCode}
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
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
                <Receipt className="h-4 w-4 text-[#D96B43]" />
                Monthly Maintenance Dues
              </h2>
              {dues.length === 0 ? (
                <p className="text-sm text-[#5A6872]">
                  No maintenance dues recorded.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {dues.map((due) => (
                    <div
                      key={due._id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#18222B]">
                          {due.billingMonth}
                        </p>
                        <p className="text-xs text-[#5A6872]">
                          Amount: ₹{due.amount}
                        </p>
                        {due.transactionRef && (
                          <p className="mt-0.5 font-mono text-[11px] text-[#5A6872]">
                            Ref: {due.transactionRef}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={due.status} />
                        {String(due.status).toLowerCase() !== "paid" && (
                          <button
                            type="button"
                            onClick={() => handlePayDue(due._id)}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                            style={{ backgroundColor: "var(--brand-primary)" }}
                          >
                            Pay Now
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === "notices" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#18222B]">
                  <Bell className="h-4 w-4 text-[#D96B43]" />
                  Society Notices
                </h2>
                <span className="text-xs font-medium text-[#5A6872]">
                  Showing published announcements for your flat
                </span>
              </div>

              {notices.length === 0 ? (
                <p className="text-sm text-[#5A6872]">
                  No published notices available right now.
                </p>
              ) : (
                <div className="space-y-3">
                  {notices.map((notice) => (
                    <article
                      key={notice._id}
                      className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#18222B]">
                          {notice.pinned && (
                            <Pin className="h-3.5 w-3.5 text-[#D96B43]" />
                          )}
                          {notice.title}
                        </h3>
                        <div className="flex items-center gap-2">
                          {notice.audienceVisibility && (
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1E3A4C]">
                              {AUDIENCE_LABELS[notice.audienceVisibility] ||
                                notice.audienceVisibility}
                            </span>
                          )}
                          {notice.category && (
                            <StatusBadge status={notice.category} />
                          )}
                        </div>
                      </div>
                      <p className="mt-2 text-sm text-[#5A6872]">
                        {notice.body}
                      </p>
                      {notice.createdAt && (
                        <p className="mt-2 text-[11px] text-[#5A6872]">
                          Posted {new Date(notice.createdAt).toLocaleString()}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      </div>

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
