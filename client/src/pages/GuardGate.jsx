/**
 * Gate security shell paired with the accessible Sidebar & mobile drawer.
 * Coordinates navigation, data loading, and feedback across the decoupled
 * VisitorPassManager, NoticeFeed, and ProfilePanel components.
 */
import { useCallback, useEffect, useState } from "react";
import { Bell, ClipboardList, ShieldCheck } from "lucide-react";
import FeedbackBanner from "../components/FeedbackBanner";
import Navbar from "../components/Navbar";
import NoticeFeed from "../components/NoticeFeed";
import ProfilePanel from "../components/ProfilePanel";
import Sidebar from "../components/Sidebar";
import VisitorPassManager from "../components/VisitorPassManager";
import apiClient from "../api/client";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { usePersistentSection } from "../hooks/usePersistentSection";

const GUARD_SECTIONS = ["verify", "history", "notices", "profile"];

export default function GuardGate() {
  const [activeSection, setActiveSection] = usePersistentSection(
    "verify",
    GUARD_SECTIONS
  );
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [activeVisitorsCount, setActiveVisitorsCount] = useState(0);
  const [unreadNoticesCount, setUnreadNoticesCount] = useState(0);
  const [flats, setFlats] = useState([]);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  const navItems = [
    {
      id: "verify",
      label: "Gate Verification",
      icon: ShieldCheck,
      badgeCount: activeVisitorsCount,
    },
    { id: "history", label: "All Passes Log", icon: ClipboardList },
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
  useDocumentTitle(`${activeLabel} — Gate`, activeVisitorsCount);

  const loadGateCounts = useCallback(async () => {
    const [passesRes, noticesRes, flatsRes] = await Promise.allSettled([
      apiClient.get("/visitors", { params: { page: 1, limit: 1 } }),
      apiClient.get("/notices", { params: { page: 1, limit: 1 } }),
      apiClient.get("/auth/flats"),
    ]);

    if (passesRes.status === "fulfilled") {
      setActiveVisitorsCount(
        passesRes.value.data?.counts?.activeVisitorsCount || 0
      );
    } else {
      setFeedback({
        type: "error",
        message: extractErrorMessage(
          passesRes.reason,
          "Unable to load visitor passes."
        ),
      });
    }

    if (noticesRes.status === "fulfilled") {
      setUnreadNoticesCount(noticesRes.value.data?.counts?.unreadCount || 0);
    } else if (passesRes.status === "fulfilled") {
      setFeedback({
        type: "error",
        message: extractErrorMessage(
          noticesRes.reason,
          "Unable to load notices."
        ),
      });
    }

    if (flatsRes.status === "fulfilled") {
      setFlats(flatsRes.value.data?.flats || []);
    }
  }, [setFeedback]);

  useEffect(() => {
    loadGateCounts();
  }, [loadGateCounts]);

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

          {(activeSection === "verify" || activeSection === "history") && (
            <VisitorPassManager
              mode={activeSection}
              flats={flats}
              onActiveCountChange={setActiveVisitorsCount}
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
