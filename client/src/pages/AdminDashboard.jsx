/**
 * Admin management console paired with the accessible Sidebar & mobile drawer.
 * Keeps Amenities and Notices completely separate with dedicated sections and
 * independent Audience Visibility + Listing Visibility controls for each entity.
 */
import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Building2,
  LayoutDashboard,
  Pin,
  Receipt,
  Trash2,
  Wrench,
} from "lucide-react";
import DottedLoader from "../components/DottedLoader";
import FeedbackBanner from "../components/FeedbackBanner";
import Navbar from "../components/Navbar";
import ProfilePanel from "../components/ProfilePanel";
import SearchBar from "../components/SearchBar";
import Sidebar from "../components/Sidebar";
import StatusBadge from "../components/StatusBadge";
import TicketModal from "../components/TicketModal";
import apiClient from "../api/client";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useServerFeed } from "../hooks/useServerFeed";
import { sortTicketsByRecent } from "../utils/sortByRecent";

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

  const [tickets, setTickets] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [amenities, setAmenities] = useState([]);
  const [dues, setDues] = useState([]);
  const [dueSummary, setDueSummary] = useState({
    totalPending: 0,
    totalPaid: 0,
    totalOverdue: 0,
  });
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [noticeSearch, setNoticeSearch] = useState("");
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  // Dedicated Amenity creation state (including two separate visibility options)
  const [amenityName, setAmenityName] = useState("");
  const [amenityDescription, setAmenityDescription] = useState("");
  const [openHour, setOpenHour] = useState(6);
  const [closeHour, setCloseHour] = useState(22);
  const [amenityAudienceVisibility, setAmenityAudienceVisibility] =
    useState("all_residents");
  const [amenityListingVisibility, setAmenityListingVisibility] =
    useState("active");

  // Dedicated Notice creation state (including two separate visibility options)
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [noticeCategory, setNoticeCategory] = useState("General");
  const [noticePinned, setNoticePinned] = useState(false);
  const [noticeAudienceVisibility, setNoticeAudienceVisibility] =
    useState("all_society");
  const [noticeListingVisibility, setNoticeListingVisibility] =
    useState("published");

  const [billingMonth, setBillingMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [dueAmount, setDueAmount] = useState("3500");

  const adminNoticesFeed = useServerFeed({
    endpoint: "/notices",
    itemsKey: "notices",
    search: noticeSearch,
    pageSize: 5,
    errorMessage: "Unable to load notices.",
    onError: (message) => setFeedback({ type: "error", message }),
  });

  const openTicketCount = tickets.filter((t) => t.status === "Open").length;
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
      badgeCount: amenities.length,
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
    const [ticketsRes, techRes, amenitiesRes, duesRes] =
      await Promise.allSettled([
        apiClient.get("/tickets"),
        apiClient.get("/auth/technicians"),
        apiClient.get("/bookings/amenities"),
        apiClient.get("/dues"),
      ]);

    if (ticketsRes.status === "fulfilled") {
      setTickets(ticketsRes.value.data?.tickets || []);
    }
    if (techRes.status === "fulfilled") {
      setTechnicians(techRes.value.data?.technicians || []);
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

    const firstRejected = [
      ticketsRes,
      techRes,
      amenitiesRes,
      duesRes,
    ].find((res) => res.status === "rejected");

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
    setFeedback({ type: "", message: "" });
    try {
      await apiClient.post("/bookings/amenities", {
        name: amenityName.trim(),
        description: amenityDescription.trim(),
        openHour: Number(openHour),
        closeHour: Number(closeHour),
        audienceVisibility: amenityAudienceVisibility,
        listingVisibility: amenityListingVisibility,
      });
      setAmenityName("");
      setAmenityDescription("");
      setAmenityAudienceVisibility("all_residents");
      setAmenityListingVisibility("active");
      setFeedback({ type: "success", message: "Amenity added." });
      loadAdminData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to create amenity.",
      });
    }
  };

  // Updates an amenity's audienceVisibility or listingVisibility independently.
  const handleAmenityVisibilityChange = async (amenityId, patch) => {
    try {
      await apiClient.patch(`/bookings/amenities/${amenityId}/visibility`, patch);
      setFeedback({
        type: "success",
        message: "Amenity visibility updated.",
      });
      loadAdminData();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err.response?.data?.message || "Failed to update amenity visibility.",
      });
    }
  };

  const handleCreateNotice = async (event) => {
    event.preventDefault();
    setFeedback({ type: "", message: "" });
    try {
      await apiClient.post("/notices", {
        title: noticeTitle.trim(),
        body: noticeBody.trim(),
        category: noticeCategory,
        pinned: noticePinned,
        audienceVisibility: noticeAudienceVisibility,
        listingVisibility: noticeListingVisibility,
      });
      setNoticeTitle("");
      setNoticeBody("");
      setNoticePinned(false);
      setNoticeAudienceVisibility("all_society");
      setNoticeListingVisibility("published");
      setFeedback({
        type: "success",
        message: "Notice saved.",
      });
      adminNoticesFeed.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || "Failed to create notice.",
      });
    }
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
              <h2 className="mb-4 text-base font-bold text-[#18222B]">
                Maintenance Ticket Assignment
              </h2>
              {tickets.length === 0 ? (
                <p className="text-sm text-[#5A6872]">No tickets available.</p>
              ) : (
                <div className="space-y-3">
                  {sortTicketsByRecent(tickets).map((ticket) => (
                    <div
                      key={ticket._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#18222B]">
                            {ticket.title}
                          </span>
                          <StatusBadge status={ticket.status} />
                        </div>
                        <p className="mt-1 text-xs text-[#5A6872]">
                          {ticket.category} • Flat{" "}
                          {ticket.flatId?.flatNumber || "—"}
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
                        {["Open", "Assigned"].includes(ticket.status) && (
                          <select
                            value={ticket.assignedTo?._id || ""}
                            onChange={(e) =>
                              handleAssignTechnician(ticket._id, e.target.value)
                            }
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
          )}

          {activeSection === "amenities" && (
            <div className="grid gap-6 lg:grid-cols-3">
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
                    placeholder="Amenity name (e.g., Tennis Court)"
                    className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                    required
                  />
                  <input
                    type="text"
                    value={amenityDescription}
                    onChange={(e) => setAmenityDescription(e.target.value)}
                    placeholder="Description / location"
                    className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5A6872]">
                        Open Hour (0-23)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={openHour}
                        onChange={(e) => setOpenHour(e.target.value)}
                        className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5A6872]">
                        Close Hour (1-24)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={closeHour}
                        onChange={(e) => setCloseHour(e.target.value)}
                        className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                        required
                      />
                    </div>
                  </div>

                  {/* Two independent visibility options for Amenities */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5A6872]">
                        Audience Visibility
                      </label>
                      <select
                        value={amenityAudienceVisibility}
                        onChange={(e) =>
                          setAmenityAudienceVisibility(e.target.value)
                        }
                        className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm"
                      >
                        {AMENITY_AUDIENCE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5A6872]">
                        Listing Visibility
                      </label>
                      <select
                        value={amenityListingVisibility}
                        onChange={(e) =>
                          setAmenityListingVisibility(e.target.value)
                        }
                        className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm"
                      >
                        {AMENITY_LISTING_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    Create Amenity
                  </button>
                </form>
              </section>

              <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5 lg:col-span-2">
                <h2 className="mb-4 text-base font-bold text-[#18222B]">
                  Managed Amenities ({amenities.length})
                </h2>
                {amenities.length === 0 ? (
                  <p className="text-sm text-[#5A6872]">
                    No amenities configured yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {amenities.map((amenity) => (
                      <div
                        key={amenity._id}
                        className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-[#18222B]">
                              {amenity.name}
                            </h3>
                            <p className="text-xs text-[#5A6872]">
                              {amenity.openHour}:00 – {amenity.closeHour}:00 •{" "}
                              {amenity.slotDurationMins}m slots • Max{" "}
                              {amenity.maxBookingsPerFlatPerWeek}/week
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={amenity.audienceVisibility} />
                            <StatusBadge status={amenity.listingVisibility} />
                          </div>
                        </div>

                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold uppercase text-[#5A6872]">
                              Audience Visibility
                            </label>
                            <select
                              value={amenity.audienceVisibility}
                              onChange={(e) =>
                                handleAmenityVisibilityChange(amenity._id, {
                                  audienceVisibility: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium"
                            >
                              {AMENITY_AUDIENCE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-semibold uppercase text-[#5A6872]">
                              Listing Visibility
                            </label>
                            <select
                              value={amenity.listingVisibility}
                              onChange={(e) =>
                                handleAmenityVisibilityChange(amenity._id, {
                                  listingVisibility: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium"
                            >
                              {AMENITY_LISTING_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeSection === "notices" && (
            <div className="grid gap-6 lg:grid-cols-3">
              <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
                <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
                  <Bell className="h-4 w-4 text-[#D96B43]" />
                  Publish Society Notice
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
                    rows={3}
                    value={noticeBody}
                    onChange={(e) => setNoticeBody(e.target.value)}
                    placeholder="Announcement details..."
                    className="w-full rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm"
                    required
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5A6872]">
                        Category
                      </label>
                      <select
                        value={noticeCategory}
                        onChange={(e) => setNoticeCategory(e.target.value)}
                        className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-xs font-medium"
                      >
                        <option value="General">General</option>
                        <option value="Maintenance">Maintenance</option>
                        <option value="Emergency">Emergency</option>
                      </select>
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#18222B]">
                        <input
                          type="checkbox"
                          checked={noticePinned}
                          onChange={(e) => setNoticePinned(e.target.checked)}
                        />
                        Pin to top
                      </label>
                    </div>
                  </div>

                  {/* Two independent visibility options for Notices */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5A6872]">
                      Audience Visibility
                    </label>
                    <select
                      value={noticeAudienceVisibility}
                      onChange={(e) =>
                        setNoticeAudienceVisibility(e.target.value)
                      }
                      className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm"
                    >
                      {NOTICE_AUDIENCE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5A6872]">
                      Listing Visibility
                    </label>
                    <select
                      value={noticeListingVisibility}
                      onChange={(e) =>
                        setNoticeListingVisibility(e.target.value)
                      }
                      className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm"
                    >
                      {NOTICE_LISTING_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
                    style={{ backgroundColor: "var(--brand-secondary)" }}
                  >
                    Save Notice
                  </button>
                </form>
              </section>

              <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5 lg:col-span-2">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="text-base font-bold text-[#18222B]">
                    Notices Feed & Visibility Controls
                  </h2>
                  <SearchBar
                    value={noticeSearch}
                    onChange={setNoticeSearch}
                    placeholder="Search notices, category, status..."
                    ariaLabel="Search admin notices"
                  />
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
                    <div className="space-y-3">
                      {adminNoticesFeed.items.map((notice) => (
                      <article
                        key={notice._id}
                        className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#18222B]">
                              {notice.pinned && (
                                <Pin className="h-3.5 w-3.5 text-[#D96B43]" />
                              )}
                              {notice.title}
                            </h3>
                            <p className="mt-1 text-xs text-[#5A6872]">
                              {notice.body}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <StatusBadge status={notice.category} />
                            <StatusBadge status={notice.listingVisibility} />
                            <button
                              type="button"
                              onClick={() => handleDeleteNotice(notice._id)}
                              aria-label={`Delete notice ${notice.title}`}
                              className="rounded p-1 text-[#B91C1C] hover:bg-[#FEE2E2]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 grid gap-3 sm:grid-cols-3">
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold uppercase text-[#5A6872]">
                              Audience Visibility
                            </label>
                            <select
                              value={notice.audienceVisibility}
                              onChange={(e) =>
                                handleNoticeVisibilityChange(notice._id, {
                                  audienceVisibility: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium"
                            >
                              {NOTICE_AUDIENCE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-semibold uppercase text-[#5A6872]">
                              Listing Visibility
                            </label>
                            <select
                              value={notice.listingVisibility}
                              onChange={(e) =>
                                handleNoticeVisibilityChange(notice._id, {
                                  listingVisibility: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium"
                            >
                              {NOTICE_LISTING_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-end">
                            <button
                              type="button"
                              onClick={() =>
                                handleNoticeVisibilityChange(notice._id, {
                                  pinned: !notice.pinned,
                                })
                              }
                              className="w-full rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E3A4C] hover:bg-[#F1ECE4]"
                            >
                              {notice.pinned ? "Unpin Notice" : "Pin Notice"}
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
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
            </div>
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
