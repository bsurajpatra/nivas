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
  Home,
  Plus,
  Receipt,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import BookAmenityModal from "../components/BookAmenityModal";
import DottedLoader from "../components/DottedLoader";
import FeedbackBanner from "../components/FeedbackBanner";
import Navbar from "../components/Navbar";
import NoticeFeed from "../components/NoticeFeed";
import ProfilePanel from "../components/ProfilePanel";
import SearchBar from "../components/SearchBar";
import Sidebar from "../components/Sidebar";
import StatusBadge from "../components/StatusBadge";
import TicketFilters, {
  INITIAL_TICKET_FILTERS,
  buildTicketFilterParams,
  hasActiveTicketFilters,
} from "../components/TicketFilters";
import TicketModal from "../components/TicketModal";
import TicketTable from "../components/TicketTable";
import VisitorPassManager from "../components/VisitorPassManager";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useServerFeed } from "../hooks/useServerFeed";

export default function ResidentDashboard() {
  const { user } = useAuth();
  const hasFlat = Boolean(user?.flatId);

  const [activeTab, setActiveTab] = useState("bookings");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [amenities, setAmenities] = useState([]);
  const [isBookAmenityModalOpen, setIsBookAmenityModalOpen] = useState(false);
  const [reschedulingBooking, setReschedulingBooking] = useState(null);

  const [openTicketsCount, setOpenTicketsCount] = useState(0);
  const [ticketSearch, setTicketSearch] = useState("");
  const [ticketFilters, setTicketFilters] = useState(INITIAL_TICKET_FILTERS);
  const [modalMode, setModalMode] = useState("create");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);

  const [dues, setDues] = useState([]);
  const [unreadNoticesCount, setUnreadNoticesCount] = useState(0);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  const residentBookingsFeed = useServerFeed({
    endpoint: "/bookings",
    itemsKey: "bookings",
    pageSize: 5,
    enabled: hasFlat && activeTab === "bookings",
    errorMessage: "Unable to load amenity bookings.",
    onError: (message) => setFeedback({ type: "error", message }),
  });

  const residentTicketsFeed = useServerFeed({
    endpoint: "/tickets",
    itemsKey: "tickets",
    search: ticketSearch,
    extraParams: buildTicketFilterParams(ticketFilters),
    pageSize: 5,
    enabled: hasFlat && activeTab === "tickets",
    errorMessage: "Unable to load maintenance tickets.",
    onError: (message) => setFeedback({ type: "error", message }),
    onCountsChange: (nextCounts) => {
      if (typeof nextCounts?.unverifiedCount === "number") {
        setOpenTicketsCount(nextCounts.unverifiedCount);
      }
    },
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
      const requests = [
        apiClient.get("/bookings/amenities"),
        apiClient.get("/notices", { params: { page: 1, limit: 1 } }),
        ...(hasFlat
          ? [
              apiClient.get("/tickets", { params: { page: 1, limit: 1 } }),
              apiClient.get("/dues"),
            ]
          : []),
      ];

      const results = await Promise.allSettled(requests);
      const [amenitiesRes, noticesRes, ticketsRes, duesRes] = results;

      if (amenitiesRes?.status === "fulfilled") {
        setAmenities(amenitiesRes.value.data?.amenities || []);
      }
      if (noticesRes?.status === "fulfilled") {
        setUnreadNoticesCount(noticesRes.value.data?.counts?.unreadCount || 0);
      }

      if (hasFlat) {
        if (ticketsRes?.status === "fulfilled") {
          setOpenTicketsCount(
            ticketsRes.value.data?.counts?.unverifiedCount || 0
          );
        }
        if (duesRes?.status === "fulfilled") {
          setDues(duesRes.value.data?.dues || []);
        }
      } else {
        setOpenTicketsCount(0);
        setDues([]);
      }

      const firstRejected = results.find((res) => res.status === "rejected");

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
  }, [hasFlat, setFeedback]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleBookingConfirmed = (action = "created") => {
    setFeedback({
      type: "success",
      message:
        action === "rescheduled"
          ? "Amenity booking rescheduled successfully."
          : "Amenity slot booked successfully.",
    });
    residentBookingsFeed.refresh();
  };

  const handleCancelBooking = async (bookingId) => {
    try {
      await apiClient.patch(`/bookings/${bookingId}/cancel`);
      setFeedback({ type: "success", message: "Booking cancelled." });
      residentBookingsFeed.refresh();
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

          {!hasFlat && (
            <div
              role="status"
              className="mb-5 flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm"
              style={{
                backgroundColor: "var(--status-warn-bg)",
                borderColor: "var(--border-subtle)",
                color: "var(--status-warn-fg)",
              }}
            >
              <Home className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">Flat Assignment Pending</p>
                <p className="mt-0.5 text-xs">
                  Your account has not been assigned to a flat yet. Booking
                  amenities, raising maintenance tickets, creating visitor
                  passes, and viewing maintenance dues will unlock once the
                  society administrator links your flat. You can still view
                  Notices and update your Profile.
                </p>
              </div>
            </div>
          )}

          {activeTab === "bookings" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-bold text-[#18222B]">
                  My Amenity Bookings
                </h2>
                <button
                  type="button"
                  disabled={!hasFlat}
                  onClick={() => setIsBookAmenityModalOpen(true)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  <Plus className="h-4 w-4" />
                  Book an Amenity
                </button>
              </div>

              {!hasFlat ? (
                <p className="text-sm text-[#5A6872]">
                  A flat assignment is required before you can book or manage
                  amenity slots.
                </p>
              ) : residentBookingsFeed.isInitialLoading &&
              residentBookingsFeed.items.length === 0 ? (
                <DottedLoader label="Loading your bookings..." />
              ) : residentBookingsFeed.items.length === 0 ? (
                <p className="text-sm text-[#5A6872]">
                  No amenity bookings found yet. Click Book an Amenity to reserve a slot.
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
                            Amenity
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Date
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Time Slot
                          </th>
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
                        {residentBookingsFeed.items.map((booking) => (
                          <tr
                            key={booking._id}
                            className="transition hover:bg-[#FAF8F4]/75"
                          >
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#18222B]">
                              {booking.amenityId?.name || "Amenity"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#18222B]">
                              {booking.date}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                              {booking.startTime} – {booking.endTime}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusBadge status={booking.status} />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {String(booking.status).toLowerCase() ===
                              "confirmed" ? (
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReschedulingBooking(booking)
                                    }
                                    className="rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#1E3A4C] transition hover:bg-[#F1ECE4]"
                                  >
                                    Reschedule
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCancelBooking(booking._id)
                                    }
                                    className="rounded-lg border border-[#FEE2E2] bg-[#FEE2E2]/60 px-3 py-1.5 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FEE2E2]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-[#5A6872]">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {(residentBookingsFeed.hasMore ||
                    residentBookingsFeed.isLoadingMore) && (
                    <div ref={residentBookingsFeed.sentinelRef}>
                      <DottedLoader />
                    </div>
                  )}
                </>
              )}
            </section>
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
                    disabled={!hasFlat}
                    onClick={() => {
                      setModalMode("create");
                      setSelectedTicket(null);
                      setIsTicketModalOpen(true);
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    <Plus className="h-4 w-4" />
                    New Ticket
                  </button>
                </div>
              </div>

              <TicketFilters
                filters={ticketFilters}
                onChange={setTicketFilters}
              />

              {!hasFlat ? (
                <p className="text-sm text-[#5A6872]">
                  A flat assignment is required before you can raise or view
                  maintenance tickets.
                </p>
              ) : (
                <TicketTable
                  tickets={residentTicketsFeed.items}
                  isInitialLoading={residentTicketsFeed.isInitialLoading}
                  isLoadingMore={residentTicketsFeed.isLoadingMore}
                  hasMore={residentTicketsFeed.hasMore}
                  sentinelRef={residentTicketsFeed.sentinelRef}
                  emptyMessage={
                    residentTicketsFeed.hasActiveSearch ||
                    hasActiveTicketFilters(ticketFilters)
                      ? "No tickets match your filters or search."
                      : "No maintenance tickets raised yet."
                  }
                  onInspectTimeline={(ticket) => {
                    setModalMode("inspect");
                    setSelectedTicket(ticket);
                    setIsTicketModalOpen(true);
                  }}
                  renderActions={(ticket) =>
                    ticket.status === "Resolved" ? (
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
                    ) : null
                  }
                />
              )}
            </section>
          )}

          {activeTab === "visitors" && (
            <VisitorPassManager
              mode="resident"
              flatRequired={!hasFlat}
              onFeedback={setFeedback}
              onClearFeedback={clearFeedback}
            />
          )}

          {activeTab === "dues" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
                <Receipt className="h-4 w-4 text-[#D96B43]" />
                Monthly Maintenance Dues
              </h2>
              {!hasFlat ? (
                <p className="text-sm text-[#5A6872]">
                  A flat assignment is required before you can view or pay
                  monthly maintenance dues.
                </p>
              ) : dues.length === 0 ? (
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

      <BookAmenityModal
        isOpen={isBookAmenityModalOpen || Boolean(reschedulingBooking)}
        mode={reschedulingBooking ? "reschedule" : "book"}
        booking={reschedulingBooking}
        amenities={amenities}
        onClose={() => {
          setIsBookAmenityModalOpen(false);
          setReschedulingBooking(null);
        }}
        onBookingConfirmed={handleBookingConfirmed}
      />
    </div>
  );
}
