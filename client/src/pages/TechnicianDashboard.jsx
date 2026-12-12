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
import { usePersistentSection } from "../hooks/usePersistentSection";

const TECHNICIAN_SECTIONS = ["queue", "completed", "notices", "profile"];

export default function TechnicianDashboard() {
  const [activeSection, setActiveSection] = usePersistentSection(
    "queue",
    TECHNICIAN_SECTIONS
  );
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [activeTicketsCount, setActiveTicketsCount] = useState(0);
  const [unreadNoticesCount, setUnreadNoticesCount] = useState(0);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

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

  const loadSummaryCounts = useCallback(async () => {
    const [ticketsRes, noticesRes] = await Promise.allSettled([
      apiClient.get("/tickets", { params: { page: 1, limit: 1 } }),
      apiClient.get("/notices", { params: { page: 1, limit: 1 } }),
    ]);

    if (ticketsRes.status === "fulfilled") {
      setActiveTicketsCount(ticketsRes.value.data?.counts?.activeCount || 0);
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
      setUnreadNoticesCount(noticesRes.value.data?.counts?.unreadCount || 0);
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
    loadSummaryCounts();
  }, [loadSummaryCounts]);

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

        <FeedbackBanner floating feedback={feedback} onDismiss={clearFeedback} />

        <main className="w-full flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">

          {(activeSection === "queue" || activeSection === "completed") && (
            <TechnicianTicketQueue
              mode={activeSection}
              onActiveCountChange={setActiveTicketsCount}
              onFeedback={setFeedback}
              onClearFeedback={clearFeedback}
            />
          )}

          {activeSection === "notices" && (
            <NoticeFeed onUnreadCountChange={setUnreadNoticesCount} />
          )}

          {activeSection === "profile" && <ProfilePanel />}
        </main>
      </div>
    </div>
  );
}
