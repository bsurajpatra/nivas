/**
 * Technician portal shell paired with the accessible Sidebar & mobile drawer.
 * Coordinates navigation, data loading, and feedback across the decoupled
 * TechnicianTicketQueue, NoticeFeed, and ProfilePanel components.
 */
import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCircle2, Wrench } from "lucide-react";
import FeedbackBanner from "../components/FeedbackBanner";
import Navbar from "../components/Navbar";
import NoticeFeed from "../components/NoticeFeed";
import ProfilePanel from "../components/ProfilePanel";
import Sidebar from "../components/Sidebar";
import TechnicianTicketQueue from "../components/TechnicianTicketQueue";
import apiClient from "../api/client";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function TechnicianDashboard() {
  const [activeSection, setActiveSection] = useState("queue");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [tickets, setTickets] = useState([]);
  const [notices, setNotices] = useState([]);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  const activeTicketsCount = tickets.filter((t) =>
    ["Assigned", "In Progress"].includes(t.status)
  ).length;
  const completedTicketsCount = tickets.filter((t) =>
    ["Resolved", "Verified"].includes(t.status)
  ).length;
  const unreadNoticesCount = notices.filter((n) => !n.isRead).length;

  const navItems = [
    {
      id: "queue",
      label: "Active Queue",
      icon: Wrench,
      badgeCount: activeTicketsCount,
    },
    {
      id: "completed",
      label: "Completed History",
      icon: CheckCircle2,
      badgeCount: completedTicketsCount,
    },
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
  useDocumentTitle(`${activeLabel} — Technician`, activeTicketsCount);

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
        message: extractErrorMessage(
          ticketsRes.reason,
          "Unable to load assigned tickets."
        ),
      });
    }

    if (noticesRes.status === "fulfilled") {
      setNotices(noticesRes.value.data?.notices || []);
    } else if (ticketsRes.status === "fulfilled") {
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
    loadData();
  }, [loadData]);

  const handleNoticeRead = (updatedNotice) => {
    setNotices((prev) =>
      prev.map((n) => (n._id === updatedNotice._id ? updatedNotice : n))
    );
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

          {(activeSection === "queue" || activeSection === "completed") && (
            <TechnicianTicketQueue
              mode={activeSection}
              tickets={tickets}
              onRefreshTickets={loadData}
              onFeedback={setFeedback}
              onClearFeedback={clearFeedback}
            />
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
