/**
 * Admin management console paired with the accessible Sidebar & mobile drawer.
 * Keeps Amenities and Notices completely separate with dedicated sections and
 * independent Audience Visibility + Listing Visibility controls for each entity.
 */
import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Building2,
  CheckCircle2,
  Eye,
  LayoutDashboard,
  Paperclip,
  Pin,
  Plus,
  Receipt,
  Settings2,
  Trash2,
  Wrench,
} from "lucide-react";
import AmenityModal, { formatTimeDisplay } from "../components/AmenityModal";
import DottedLoader from "../components/DottedLoader";
import FeedbackBanner from "../components/FeedbackBanner";
import Navbar from "../components/Navbar";
import { isPdfAttachment } from "../components/NoticeAttachment";
import NoticeModal from "../components/NoticeModal";
import ProfilePanel from "../components/ProfilePanel";
import SearchBar, { matchesSearchQuery } from "../components/SearchBar";
import Sidebar from "../components/Sidebar";
import StatusBadge from "../components/StatusBadge";
import TicketFilters, {
  INITIAL_TICKET_FILTERS,
  buildTicketFilterParams,
  hasActiveTicketFilters,
} from "../components/TicketFilters";
import TicketModal from "../components/TicketModal";
import TicketTable from "../components/TicketTable";
import apiClient from "../api/client";
import { env } from "../config/env";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useServerFeed } from "../hooks/useServerFeed";

const AMENITY_AUDIENCE_OPTIONS = [
  { value: "all_residents", label: "All Residents" },
  { value: "committee_only", label: "Committee Only" },
];

const AMENITY_LISTING_OPTIONS = [
  { value: "active", label: "Active (Bookable)" },
  { value: "archived", label: "Archived (Hidden)" },
];

const NOTICE_AUDIENCE_OPTIONS = [
  { value: "all_society", label: "All Society (All Roles)" },
  { value: "all_residents", label: "All Residents" },
  { value: "residents_and_staff", label: "Residents & Staff" },
  { value: "admins_only", label: "Admins Only" },
];

const NOTICE_LISTING_OPTIONS = [
  { value: "published", label: "Published" },
  { value: "draft", label: "Draft" },
  { value: "hidden", label: "Hidden" },
];

export default function AdminDashboard() {
  const [activeSection, setActiveSection] = useState("overview");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [technicians, setTechnicians] = useState([]);
  const [flats, setFlats] = useState([]);
  const [amenities, setAmenities] = useState([]);
  const [dues, setDues] = useState([]);
  const [dueSummary, setDueSummary] = useState({
    totalPending: 0,
    totalPaid: 0,
    totalOverdue: 0,
  });
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [isTicketCreateOpen, setIsTicketCreateOpen] = useState(false);
  const [ticketSearch, setTicketSearch] = useState("");
  const [ticketFilters, setTicketFilters] = useState(INITIAL_TICKET_FILTERS);
  const [noticeSearch, setNoticeSearch] = useState("");
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  // Amenity modal & filter state
  const [amenitySearch, setAmenitySearch] = useState("");
  const [isAmenityCreateOpen, setIsAmenityCreateOpen] = useState(false);
  const [managedAmenity, setManagedAmenity] = useState(null);

  // Notice creation & detail modal state
  const [isNoticeCreateOpen, setIsNoticeCreateOpen] = useState(false);
  const [inspectedNotice, setInspectedNotice] = useState(null);

  const [billingMonth, setBillingMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [dueAmount, setDueAmount] = useState("3500");

  const adminTicketsFeed = useServerFeed({
    endpoint: "/tickets",
    itemsKey: "tickets",
    search: ticketSearch,
    extraParams: buildTicketFilterParams(ticketFilters),
    pageSize: 5,
    errorMessage: "Unable to load tickets.",
    onError: (message) => setFeedback({ type: "error", message }),
  });

  const adminNoticesFeed = useServerFeed({
    endpoint: "/notices",
    itemsKey: "notices",
    search: noticeSearch,
    pageSize: 5,
    errorMessage: "Unable to load notices.",
    onError: (message) => setFeedback({ type: "error", message }),
  });

  const openTicketCount = adminTicketsFeed.counts?.openCount || 0;
  const unpaidDuesCount = dues.filter(
    (d) => String(d.status).toLowerCase() !== "paid"
  ).length;
  const publishedNoticeCount = adminNoticesFeed.counts?.publishedCount || 0;

  // Separate sidebar items for Overview, Ticket Triage, Amenities, Notices, and Society Dues.
  const navItems = [
    { id: "overview", label: "Overview & KPIs", icon: LayoutDashboard },
    {
      id: "tickets",
      label: "Ticket Triage",
      icon: Wrench,
      badgeCount: openTicketCount,
    },
    {
      id: "amenities",
      label: "Amenities",
      icon: Building2,
    },
    {
      id: "notices",
      label: "Notices",
      icon: Bell,
    },
    {
      id: "dues",
      label: "Society Dues",
      icon: Receipt,
      badgeCount: unpaidDuesCount,
    },
  ];

  const activeLabel =
    activeSection === "profile"
      ? "Profile"
      : (navItems.find((item) => item.id === activeSection) || navItems[0]).label;
  useDocumentTitle(`${activeLabel} — Admin`, openTicketCount);

  const loadAdminData = useCallback(async () => {
    const [techRes, flatsRes, amenitiesRes, duesRes] = await Promise.allSettled([
      apiClient.get("/auth/technicians"),
      apiClient.get("/auth/flats"),
      apiClient.get("/bookings/amenities"),
      apiClient.get("/dues"),
    ]);

    if (techRes.status === "fulfilled") {
      setTechnicians(techRes.value.data?.technicians || []);
    }
    if (flatsRes.status === "fulfilled") {
      setFlats(flatsRes.value.data?.flats || []);
    }
    if (amenitiesRes.status === "fulfilled") {
      setAmenities(amenitiesRes.value.data?.amenities || []);
    }
    if (duesRes.status === "fulfilled") {
      setDues(duesRes.value.data?.dues || []);
      if (duesRes.value.data?.summary) {
        setDueSummary(duesRes.value.data.summary);
      }
    }

    const firstRejected = [techRes, flatsRes, amenitiesRes, duesRes].find(
      (res) => res.status === "rejected"
    );

    if (firstRejected) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(
          firstRejected.reason,
          "Some admin data failed to load."
        ),
      });
    }
  }, [setFeedback]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleAssignTechnician = async (ticketId, technicianId) => {
    if (!technicianId) return;
    try {
      await apiClient.patch(`/tickets/${ticketId}/assign`, { technicianId });
      setFeedback({ type: "success", message: "Technician assigned to ticket." });
      adminTicketsFeed.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to assign technician.",
      });
    }
  };

  const handleAdminCreateTicket = async (formData) => {
    clearFeedback();
    await apiClient.post("/tickets", formData);
    setFeedback({
      type: "success",
      message: "Maintenance ticket created.",
    });
    adminTicketsFeed.refresh();
  };

  const handleVerifySocietyTicket = async (ticketId) => {
    try {
      await apiClient.patch(`/tickets/${ticketId}/status`, {
        status: "Verified",
        note: "Fix verified by admin",
      });
      setSelectedTicket(null);
      setFeedback({
        type: "success",
        message: "Fix verified and ticket closed.",
      });
      adminTicketsFeed.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Unable to verify fix.",
      });
    }
  };

  const handleCreateAmenity = async (formData) => {
    clearFeedback();
    await apiClient.post("/bookings/amenities", formData);
    setFeedback({ type: "success", message: "Amenity added." });
    loadAdminData();
  };

  const handleUpdateAmenity = async (amenityId, formData) => {
    clearFeedback();
    await apiClient.patch(`/bookings/amenities/${amenityId}`, formData);
    setFeedback({ type: "success", message: "Amenity updated." });
    loadAdminData();
  };

  const handleCreateNotice = async (formData) => {
    clearFeedback();
    await apiClient.post("/notices", formData);
    setFeedback({
      type: "success",
      message: "Notice published.",
    });
    adminNoticesFeed.refresh();
  };

  // Updates a notice's audienceVisibility, listingVisibility, or pinned state independently via PATCH /api/notices/:id.
  const handleNoticeVisibilityChange = async (noticeId, patch) => {
    try {
      await apiClient.patch(`/notices/${noticeId}`, patch);
      setFeedback({
        type: "success",
        message: "Notice visibility updated.",
      });
      adminNoticesFeed.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err.response?.data?.message || "Failed to update notice visibility.",
      });
    }
  };

  const handleDeleteNotice = async (noticeId) => {
    try {
      await apiClient.delete(`/notices/${noticeId}`);
      setFeedback({ type: "success", message: "Notice deleted." });
      adminNoticesFeed.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to delete notice.",
      });
    }
  };

  const handleGenerateDues = async (event) => {
    event.preventDefault();
    try {
      const { data } = await apiClient.post("/dues/generate", {
        billingMonth,
        amount: Number(dueAmount),
      });
      setFeedback({
        type: "success",
        message: `Generated ${data.createdCount} new due(s) for ${billingMonth}.`,
      });
      loadAdminData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to generate dues.",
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

        <main className="w-full flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          <FeedbackBanner feedback={feedback} onDismiss={clearFeedback} />

          {activeSection === "overview" && (
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard icon={Wrench} label="Open Tickets" value={openTicketCount} />
              <KpiCard icon={Building2} label="Amenities" value={amenities.length} />
              <KpiCard icon={Bell} label="Published Notices" value={publishedNoticeCount} />
              <KpiCard icon={Receipt} label="Pending Dues" value={unpaidDuesCount} />
            </section>
          )}

          {(activeSection === "overview" || activeSection === "tickets") && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-bold text-[#18222B]">
                  Maintenance Ticket Assignment
                </h2>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <SearchBar
                    value={ticketSearch}
                    onChange={setTicketSearch}
                    placeholder="Search ID, title, flat, status..."
                    ariaLabel="Search ticket triage"
                  />
                  <button
                    type="button"
                    onClick={() => setIsTicketCreateOpen(true)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95"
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

              <TicketTable
                tickets={adminTicketsFeed.items}
                showFlat
                isInitialLoading={adminTicketsFeed.isInitialLoading}
                isLoadingMore={adminTicketsFeed.isLoadingMore}
                hasMore={adminTicketsFeed.hasMore}
                sentinelRef={adminTicketsFeed.sentinelRef}
                emptyMessage={
                  adminTicketsFeed.hasActiveSearch ||
                  hasActiveTicketFilters(ticketFilters)
                    ? "No tickets match your filters or search."
                    : "No tickets available."
                }
                onInspectTimeline={setSelectedTicket}
                renderActions={(ticket) =>
                  ["Open", "Assigned"].includes(ticket.status) ? (
                    <select
                      value={ticket.assignedTo?._id || ""}
                      onChange={(e) =>
                        handleAssignTechnician(ticket._id, e.target.value)
                      }
                      aria-label={`Assign technician for ${ticket.title}`}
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
                  ) : !ticket.flatId && ticket.status === "Resolved" ? (
                    <button
                      type="button"
                      onClick={() => handleVerifySocietyTicket(ticket._id)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95"
                      style={{ backgroundColor: "var(--brand-secondary)" }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify Fix
                    </button>
                  ) : null
                }
              />
            </section>
          )}

          {activeSection === "amenities" && (() => {
            const filteredAmenities = amenities.filter((amenity) =>
              matchesSearchQuery(amenitySearch, [
                amenity.name,
                amenity.description,
                amenity.operationalStatus,
                amenity.audienceVisibility,
                amenity.listingVisibility,
              ])
            );
            return (
              <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#18222B]">
                    <Building2 className="h-4 w-4 text-[#D96B43]" />
                    Managed Amenities
                  </h2>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <SearchBar
                      value={amenitySearch}
                      onChange={setAmenitySearch}
                      placeholder="Search amenity, status..."
                      ariaLabel="Search managed amenities"
                    />
                    <button
                      type="button"
                      onClick={() => setIsAmenityCreateOpen(true)}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95"
                      style={{ backgroundColor: "var(--brand-primary)" }}
                    >
                      <Plus className="h-4 w-4" />
                      Add Amenity
                    </button>
                  </div>
                </div>

                {amenities.length === 0 ? (
                  <p className="text-sm text-[#5A6872]">
                    No amenities configured yet.
                  </p>
                ) : filteredAmenities.length === 0 ? (
                  <p className="text-sm text-[#5A6872]">
                    No amenities match your search.
                  </p>
                ) : (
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
                            Schedule & Days
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Monthly Cap
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Status & Visibility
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
                        {filteredAmenities.map((amenity) => {
                          const openLabel = formatTimeDisplay(
                            amenity.openHour,
                            amenity.openMinute
                          );
                          const closeLabel = formatTimeDisplay(
                            amenity.closeHour,
                            amenity.closeMinute
                          );
                          const daysLabel =
                            Array.isArray(amenity.availableDays) &&
                            amenity.availableDays.length > 0
                              ? amenity.availableDays.length === 7
                                ? "All Days"
                                : amenity.availableDays.join(", ")
                              : "All Days";
                          const monthlyCap =
                            amenity.maxBookingsPerFlatPerMonth ?? 4;

                          return (
                            <tr
                              key={amenity._id}
                              className="transition hover:bg-[#FAF8F4]/75"
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  {amenity.imageUrl ? (
                                    <img
                                      src={`${env.apiBaseUrl}${amenity.imageUrl}`}
                                      alt={amenity.name}
                                      className="h-11 w-14 shrink-0 rounded-lg border border-[#E2DBD0] object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] text-[#5A6872]">
                                      <Building2 className="h-4 w-4" />
                                    </div>
                                  )}
                                  <div>
                                    <p className="font-semibold text-[#18222B]">
                                      {amenity.name}
                                    </p>
                                    {amenity.description && (
                                      <p className="line-clamp-1 text-xs text-[#5A6872]">
                                        {amenity.description}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs">
                                <p className="font-semibold text-[#18222B]">
                                  {openLabel} – {closeLabel} •{" "}
                                  {amenity.slotDurationMins}m slots
                                </p>
                                <p className="text-[#5A6872]">{daysLabel}</p>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#1E3A4C]">
                                {monthlyCap} / month
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-1.5">
                                  <StatusBadge
                                    status={amenity.operationalStatus || "active"}
                                  />
                                  <StatusBadge status={amenity.audienceVisibility} />
                                  <StatusBadge status={amenity.listingVisibility} />
                                </div>
                                {amenity.operationalStatus === "paused" &&
                                  amenity.pauseReason && (
                                    <p className="mt-1 text-[11px] text-[#B45309]">
                                      {amenity.pauseReason}
                                    </p>
                                  )}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => setManagedAmenity(amenity)}
                                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95"
                                  style={{
                                    backgroundColor: "var(--brand-secondary)",
                                  }}
                                >
                                  <Settings2 className="h-3.5 w-3.5" />
                                  Manage
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })()}

          {activeSection === "notices" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#18222B]">
                  <Bell className="h-4 w-4 text-[#D96B43]" />
                  Notices Feed & Visibility Controls
                </h2>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <SearchBar
                    value={noticeSearch}
                    onChange={setNoticeSearch}
                    placeholder="Search notices, category, status..."
                    ariaLabel="Search admin notices"
                  />
                  <button
                    type="button"
                    onClick={() => setIsNoticeCreateOpen(true)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    <Plus className="h-4 w-4" />
                    Create Public Notice
                  </button>
                </div>
              </div>

              {adminNoticesFeed.isInitialLoading &&
              adminNoticesFeed.items.length === 0 ? (
                <DottedLoader label="Loading notices..." />
              ) : adminNoticesFeed.items.length === 0 ? (
                <p className="text-sm text-[#5A6872]">
                  {adminNoticesFeed.hasActiveSearch
                    ? "No notices match your search."
                    : "No notices published yet."}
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
                            Audience Visibility
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Listing Visibility
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                          >
                            Media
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
                        {adminNoticesFeed.items.map((notice) => (
                          <tr
                            key={notice._id}
                            className="transition hover:bg-[#FAF8F4]/75"
                          >
                            <td className="max-w-xs px-4 py-3">
                              <div className="flex items-center gap-1.5 font-semibold text-[#18222B]">
                                {notice.pinned && (
                                  <Pin
                                    className="h-3.5 w-3.5 shrink-0 text-[#D96B43]"
                                    aria-label="Pinned notice"
                                  />
                                )}
                                <span className="truncate">{notice.title}</span>
                              </div>
                              {notice.createdAt && (
                                <p className="mt-0.5 text-[11px] text-[#5A6872]">
                                  Posted{" "}
                                  {new Date(notice.createdAt).toLocaleDateString()}
                                </p>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusBadge status={notice.category} />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <select
                                value={notice.audienceVisibility}
                                onChange={(e) =>
                                  handleNoticeVisibilityChange(notice._id, {
                                    audienceVisibility: e.target.value,
                                  })
                                }
                                aria-label={`Audience visibility for ${notice.title}`}
                                className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium"
                              >
                                {NOTICE_AUDIENCE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <select
                                value={notice.listingVisibility}
                                onChange={(e) =>
                                  handleNoticeVisibilityChange(notice._id, {
                                    listingVisibility: e.target.value,
                                  })
                                }
                                aria-label={`Listing visibility for ${notice.title}`}
                                className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium"
                              >
                                {NOTICE_LISTING_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {notice.attachmentUrl ? (
                                <button
                                  type="button"
                                  onClick={() => setInspectedNotice(notice)}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#F1ECE4] px-2.5 py-1 text-xs font-semibold text-[#1E3A4C] hover:bg-[#E2DBD0]"
                                >
                                  <Paperclip className="h-3 w-3" />
                                  <span>
                                    {isPdfAttachment(notice) ? "PDF" : "Image"}
                                  </span>
                                </button>
                              ) : (
                                <span className="text-xs text-[#5A6872]">—</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setInspectedNotice(notice)}
                                  aria-label={`View notice ${notice.title}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold text-[#1E3A4C] hover:bg-[#F1ECE4]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>View</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleNoticeVisibilityChange(notice._id, {
                                      pinned: !notice.pinned,
                                    })
                                  }
                                  className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E3A4C] hover:bg-[#F1ECE4]"
                                >
                                  {notice.pinned ? "Unpin" : "Pin"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNotice(notice._id)}
                                  aria-label={`Delete notice ${notice.title}`}
                                  className="rounded-lg p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {(adminNoticesFeed.hasMore ||
                    adminNoticesFeed.isLoadingMore) && (
                    <div ref={adminNoticesFeed.sentinelRef}>
                      <DottedLoader />
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {activeSection === "dues" && (
            <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#18222B]">
                    Society Dues Overview
                  </h2>
                  <p className="text-xs text-[#5A6872]">
                    Paid: ₹{dueSummary.totalPaid} • Pending: ₹
                    {dueSummary.totalPending} • Overdue: ₹
                    {dueSummary.totalOverdue}
                  </p>
                </div>

                <form
                  onSubmit={handleGenerateDues}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="month"
                    value={billingMonth}
                    onChange={(e) => setBillingMonth(e.target.value)}
                    className="rounded-xl border border-[#E2DBD0] px-3 py-1.5 text-xs"
                    required
                  />
                  <input
                    type="number"
                    min={0}
                    value={dueAmount}
                    onChange={(e) => setDueAmount(e.target.value)}
                    placeholder="Amount"
                    className="w-24 rounded-xl border border-[#E2DBD0] px-3 py-1.5 text-xs"
                    required
                  />
                  <button
                    type="submit"
                    className="rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    Generate Monthly Dues
                  </button>
                </form>
              </div>

              {dues.length === 0 ? (
                <p className="text-sm text-[#5A6872]">
                  No dues records available.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {dues.map((due) => (
                    <div
                      key={due._id}
                      className="flex items-center justify-between rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#18222B]">
                          Flat {due.flatId?.flatNumber || "—"} •{" "}
                          {due.billingMonth}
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
          )}
          {activeSection === "profile" && <ProfilePanel />}
        </main>
      </div>

      <TicketModal
        isOpen={Boolean(selectedTicket)}
        mode="inspect"
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
        onVerifyFix={
          selectedTicket && !selectedTicket.flatId
            ? handleVerifySocietyTicket
            : undefined
        }
      />

      <TicketModal
        isOpen={isTicketCreateOpen}
        mode="create"
        isAdmin
        flats={flats}
        technicians={technicians}
        onClose={() => setIsTicketCreateOpen(false)}
        onSubmitCreate={handleAdminCreateTicket}
      />

      <NoticeModal
        isOpen={isNoticeCreateOpen || Boolean(inspectedNotice)}
        mode={isNoticeCreateOpen ? "create" : "inspect"}
        notice={inspectedNotice}
        audienceOptions={NOTICE_AUDIENCE_OPTIONS}
        listingOptions={NOTICE_LISTING_OPTIONS}
        onClose={() => {
          setIsNoticeCreateOpen(false);
          setInspectedNotice(null);
        }}
        onSubmitCreate={handleCreateNotice}
      />

      <AmenityModal
        isOpen={isAmenityCreateOpen || Boolean(managedAmenity)}
        mode={isAmenityCreateOpen ? "create" : "manage"}
        amenity={managedAmenity}
        audienceOptions={AMENITY_AUDIENCE_OPTIONS}
        listingOptions={AMENITY_LISTING_OPTIONS}
        onClose={() => {
          setIsAmenityCreateOpen(false);
          setManagedAmenity(null);
        }}
        onSubmitCreate={handleCreateAmenity}
        onSubmitUpdate={handleUpdateAmenity}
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
