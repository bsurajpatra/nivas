/**
 * Resident portal paired with the accessible Sidebar & mobile drawer.
 * Exposes separate navigation tabs for Amenities, Tickets, Visitor Passes,
 * Maintenance Dues, and Notices, syncing useDocumentTitle on every section switch.
 */
import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Calendar,
  CheckCircle2,
  Eye,
  Plus,
  Receipt,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import DottedLoader from "../components/DottedLoader";
import FeedbackBanner from "../components/FeedbackBanner";
import Navbar from "../components/Navbar";
import NoticeFeed from "../components/NoticeFeed";
import ProfilePanel from "../components/ProfilePanel";
import SearchBar from "../components/SearchBar";
import Sidebar from "../components/Sidebar";
import SlotGrid, { DEFAULT_TIME_SLOTS } from "../components/SlotGrid";
import StatusBadge from "../components/StatusBadge";
import TicketDetailsModal from "../components/TicketDetailsModal";
import TicketModal from "../components/TicketModal";
import VisitorPassModal from "../components/VisitorPassModal";
import apiClient from "../api/client";
import { env } from "../config/env";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useServerFeed } from "../hooks/useServerFeed";

export default function ResidentDashboard() {
  const [activeTab, setActiveTab] = useState("bookings");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [amenities, setAmenities] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [slots, setSlots] = useState(DEFAULT_TIME_SLOTS);
  const [bookedSlots, setBookedSlots] = useState([]);
  const [slotUnavailableMessage, setSlotUnavailableMessage] = useState("");
  const [slotRefreshTick, setSlotRefreshTick] = useState(0);
  const [selectedAmenityId, setSelectedAmenityId] = useState("");
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [selectedSlot, setSelectedSlot] = useState(null);

  const [openTicketsCount, setOpenTicketsCount] = useState(0);
  const [ticketSearch, setTicketSearch] = useState("");
  const [modalMode, setModalMode] = useState("create");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [previewTicket, setPreviewTicket] = useState(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);

  const [visitorSearch, setVisitorSearch] = useState("");
  const [isVisitorModalOpen, setIsVisitorModalOpen] = useState(false);

  const [dues, setDues] = useState([]);
  const [unreadNoticesCount, setUnreadNoticesCount] = useState(0);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  const residentTicketsFeed = useServerFeed({
    endpoint: "/tickets",
    itemsKey: "tickets",
    search: ticketSearch,
    pageSize: 5,
    enabled: activeTab === "tickets",
    errorMessage: "Unable to load maintenance tickets.",
    onError: (message) => setFeedback({ type: "error", message }),
    onCountsChange: (nextCounts) => {
      if (typeof nextCounts?.unverifiedCount === "number") {
        setOpenTicketsCount(nextCounts.unverifiedCount);
      }
    },
  });

  const residentPassesFeed = useServerFeed({
    endpoint: "/visitors",
    itemsKey: "passes",
    search: visitorSearch,
    extraParams: { scope: "history" },
    pageSize: 5,
    enabled: activeTab === "visitors",
    errorMessage: "Unable to load issued visitor passes.",
    onError: (message) => setFeedback({ type: "error", message }),
  });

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
      badgeCount: unreadNoticesCount,
    },
  ];

  const activeLabel =
    activeTab === "profile"
      ? "Profile"
      : (navItems.find((item) => item.id === activeTab) || navItems[0]).label;
  useDocumentTitle(`${activeLabel} — Resident`, unpaidDuesCount);

  const loadDashboardData = useCallback(async () => {
    try {
      const [
        amenitiesRes,
        bookingsRes,
        ticketsRes,
        duesRes,
        noticesRes,
      ] = await Promise.allSettled([
        apiClient.get("/bookings/amenities"),
        apiClient.get("/bookings"),
        apiClient.get("/tickets", { params: { page: 1, limit: 1 } }),
        apiClient.get("/dues"),
        apiClient.get("/notices", { params: { page: 1, limit: 1 } }),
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
        setOpenTicketsCount(ticketsRes.value.data?.counts?.unverifiedCount || 0);
      }
      if (duesRes.status === "fulfilled") {
        setDues(duesRes.value.data?.dues || []);
      }
      if (noticesRes.status === "fulfilled") {
        setUnreadNoticesCount(noticesRes.value.data?.counts?.unreadCount || 0);
      }

      const firstRejected = [
        amenitiesRes,
        bookingsRes,
        ticketsRes,
        duesRes,
        noticesRes,
      ].find((res) => res.status === "rejected");

      if (firstRejected) {
        setFeedback({
          type: "error",
          message: extractErrorMessage(
            firstRejected.reason,
            "Some resident portal data failed to load."
          ),
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(
          err,
          "Unable to load resident dashboard data."
        ),
      });
    }
  }, [selectedAmenityId, setFeedback]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Refresh available vs booked slots whenever the selected amenity or date changes.
  useEffect(() => {
    if (!selectedAmenityId || !selectedDate) {
      setBookedSlots([]);
      setSlotUnavailableMessage("");
      return;
    }
    apiClient
      .get("/bookings/slots", {
        params: { amenityId: selectedAmenityId, date: selectedDate },
      })
      .then(({ data }) => {
        setSlots(Array.isArray(data?.slots) ? data.slots : []);
        setBookedSlots(data?.bookedStartTimes || []);
        setSlotUnavailableMessage(data?.unavailableMessage || "");
      })
      .catch((err) => {
        setBookedSlots([]);
        setSlotUnavailableMessage("");
        setFeedback({
          type: "error",
          message: extractErrorMessage(err, "Unable to load amenity slots."),
        });
      });
  }, [selectedAmenityId, selectedDate, slotRefreshTick, setFeedback]);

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
      setSlotRefreshTick((t) => t + 1);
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
      setSlotRefreshTick((t) => t + 1);
      loadDashboardData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Could not cancel booking.",
      });
    }
  };

  const handleCreateTicket = async (formData) => {
    await apiClient.post("/tickets", formData);
    setFeedback({ type: "success", message: "Maintenance ticket submitted." });
    residentTicketsFeed.refresh();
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
      residentTicketsFeed.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Unable to verify fix.",
      });
    }
  };

  const handleCreateVisitorPass = async ({ visitorName, visitorType }) => {
    clearFeedback();
    await apiClient.post("/visitors", { visitorName, visitorType });
    setFeedback({
      type: "success",
      message: "6-digit visitor pass generated (valid for 24 hours).",
    });
    residentPassesFeed.refresh();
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
          title={activeLabel}
          isMobileMenuOpen={isMobileMenuOpen}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        <main className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <FeedbackBanner
            feedback={feedback}
            onDismiss={clearFeedback}
            className="mb-5"
          />

          {activeTab === "bookings" && (
            <div className="grid gap-6 lg:grid-cols-3">
              <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5 lg:col-span-2">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#18222B]">
                    Book an Amenity Slot
                  </h2>
                  {selectedAmenity && (
                    <span className="text-xs font-medium text-[#5A6872]">
                      Monthly cap: {selectedAmenity.maxBookingsPerFlatPerMonth ?? 4} slot(s)
                    </span>
                  )}
                </div>

                {selectedAmenity && (
                  <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3">
                    {selectedAmenity.imageUrl && (
                      <img
                        src={`${env.apiBaseUrl}${selectedAmenity.imageUrl}`}
                        alt={selectedAmenity.name}
                        className="h-16 w-24 shrink-0 rounded-lg border border-[#E2DBD0] object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1 text-xs text-[#5A6872]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#18222B]">
                          {selectedAmenity.name}
                        </span>
                        <StatusBadge
                          status={selectedAmenity.operationalStatus || "active"}
                        />
                      </div>
                      <p className="mt-0.5">
                        {String(selectedAmenity.openHour ?? 0).padStart(2, "0")}:
                        {String(selectedAmenity.openMinute ?? 0).padStart(2, "0")}{" "}
                        –{" "}
                        {String(selectedAmenity.closeHour ?? 0).padStart(2, "0")}:
                        {String(selectedAmenity.closeMinute ?? 0).padStart(2, "0")}{" "}
                        • {selectedAmenity.slotDurationMins}m slots
                        {Array.isArray(selectedAmenity.availableDays) &&
                          selectedAmenity.availableDays.length > 0 &&
                          selectedAmenity.availableDays.length < 7 &&
                          ` • Open: ${selectedAmenity.availableDays.join(", ")}`}
                      </p>
                      {selectedAmenity.description && (
                        <p className="mt-0.5 text-[#18222B]">
                          {selectedAmenity.description}
                        </p>
                      )}
                    </div>
                  </div>
                )}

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
                            {amenity.operationalStatus === "paused"
                              ? " (Paused)"
                              : ""}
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

                {slotUnavailableMessage ? (
                  <p className="rounded-xl border border-[#FEF3C7] bg-[#FEF3C7]/60 px-4 py-3 text-sm font-medium text-[#B45309]">
                    {slotUnavailableMessage}
                  </p>
                ) : slots.length === 0 ? (
                  <p className="text-sm text-[#5A6872]">
                    No slots available for the selected schedule.
                  </p>
                ) : (
                  <SlotGrid
                    slots={slots}
                    bookedStartTimes={bookedSlots}
                    selectedStartTime={selectedSlot?.startTime}
                    onSelectSlot={setSelectedSlot}
                  />
                )}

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
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-bold text-[#18222B]">
                  Maintenance Tickets
                </h2>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <SearchBar
                    value={ticketSearch}
                    onChange={setTicketSearch}
                    placeholder="Search ID, title, category, status..."
                    ariaLabel="Search maintenance tickets"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setModalMode("create");
                      setSelectedTicket(null);
                      setIsTicketModalOpen(true);
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    <Plus className="h-4 w-4" />
                    New Ticket
                  </button>
                </div>
              </div>

              {residentTicketsFeed.isInitialLoading &&
              residentTicketsFeed.items.length === 0 ? (
                <DottedLoader label="Loading maintenance tickets..." />
              ) : residentTicketsFeed.items.length === 0 ? (
                <p className="text-sm text-[#5A6872]">
                  {residentTicketsFeed.hasActiveSearch
                    ? "No tickets match your search."
                    : "No maintenance tickets raised yet."}
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-xl border border-[#E2DBD0]">
                    <table className="min-w-full divide-y divide-[#E2DBD0] text-left text-sm">
                      <thead className="bg-[#FAF8F4]">
                        <tr>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Ticket ID
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Title
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Category
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Details
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Status
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Updated
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2DBD0] bg-white">
                        {residentTicketsFeed.items.map((ticket) => (
                          <tr
                            key={ticket._id}
                            className="transition hover:bg-[#FAF8F4]/75"
                          >
                            <td
                              className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-[#1E3A4C]"
                              title={ticket._id}
                            >
                              {ticket._id
                                ? `#${String(ticket._id).slice(-6).toUpperCase()}`
                                : "—"}
                            </td>
                            <td className="max-w-xs px-4 py-3 font-semibold text-[#18222B]">
                              {ticket.title}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#5A6872]">
                              {ticket.category}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {ticket.description ||
                              ticket.issueImageUrl ||
                              ticket.resolvedImageUrl ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewTicket(ticket)}
                                  aria-label={`View description and images for ${ticket.title}`}
                                  title="View description & images"
                                  className="inline-flex items-center justify-center rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] p-2 text-[#1E3A4C] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                              ) : (
                                <span className="text-xs text-[#5A6872]">—</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusBadge status={ticket.status} />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                              {ticket.updatedAt || ticket.createdAt
                                ? new Date(
                                    ticket.updatedAt || ticket.createdAt
                                  ).toLocaleString()
                                : "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModalMode("inspect");
                                    setSelectedTicket(ticket);
                                    setIsTicketModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#1E3A4C] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A4C]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>View Timeline</span>
                                </button>

                                {ticket.status === "Resolved" && (
                                  <button
                                    type="button"
                                    onClick={() => handleVerifyFix(ticket._id)}
                                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A4C]"
                                    style={{
                                      backgroundColor: "var(--brand-secondary)",
                                    }}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>Verify Fix</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {(residentTicketsFeed.hasMore ||
                    residentTicketsFeed.isLoadingMore) && (
                    <div ref={residentTicketsFeed.sentinelRef}>
                      <DottedLoader />
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {activeTab === "visitors" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-bold text-[#18222B]">
                  Issued Visitor Passes
                </h2>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <SearchBar
                    value={visitorSearch}
                    onChange={setVisitorSearch}
                    placeholder="Search visitor, type, code, status..."
                    ariaLabel="Search issued visitor passes"
                  />
                  <button
                    type="button"
                    onClick={() => setIsVisitorModalOpen(true)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    <Plus className="h-4 w-4" />
                    Create Visitor Pass
                  </button>
                </div>
              </div>

              {residentPassesFeed.isInitialLoading &&
              residentPassesFeed.items.length === 0 ? (
                <DottedLoader label="Loading visitor passes..." />
              ) : residentPassesFeed.items.length === 0 ? (
                <p className="text-sm text-[#5A6872]">
                  {residentPassesFeed.hasActiveSearch
                    ? "No visitor passes match your search."
                    : "No visitor passes generated yet."}
                </p>
              ) : (
                <>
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
                            Gate Code
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Check-In
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Check-Out
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2DBD0] bg-white">
                        {residentPassesFeed.items.map((pass) => (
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
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold tracking-wider text-[#D96B43]">
                              {pass.passCode}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                              {pass.checkInAt
                                ? new Date(pass.checkInAt).toLocaleString()
                                : "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                              {pass.checkOutAt
                                ? new Date(pass.checkOutAt).toLocaleString()
                                : "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusBadge status={pass.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {(residentPassesFeed.hasMore ||
                    residentPassesFeed.isLoadingMore) && (
                    <div ref={residentPassesFeed.sentinelRef}>
                      <DottedLoader />
                    </div>
                  )}
                </>
              )}
            </section>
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
            <NoticeFeed onUnreadCountChange={setUnreadNoticesCount} />
          )}

          {activeTab === "profile" && <ProfilePanel />}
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

      <TicketDetailsModal
        ticket={previewTicket}
        onClose={() => setPreviewTicket(null)}
      />

      <VisitorPassModal
        isOpen={isVisitorModalOpen}
        onClose={() => setIsVisitorModalOpen(false)}
        onSubmit={handleCreateVisitorPass}
      />
    </div>
  );
}
