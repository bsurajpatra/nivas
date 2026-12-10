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

export default function GuardGate() {
  const [activeSection, setActiveSection] = useState("verify");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [passes, setPasses] = useState([]);
  const [notices, setNotices] = useState([]);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  const activeVisitorsCount = passes.filter(
    (p) => p.status === "Checked In"
  ).length;
  const unreadNoticesCount = notices.filter((n) => !n.isRead).length;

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

  const loadGateData = useCallback(async () => {
    const [passesRes, noticesRes] = await Promise.allSettled([
      apiClient.get("/visitors"),
      apiClient.get("/notices"),
    ]);

    if (passesRes.status === "fulfilled") {
      setPasses(passesRes.value.data?.passes || []);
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
      setNotices(noticesRes.value.data?.notices || []);
    } else if (passesRes.status === "fulfilled") {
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
    loadGateData();
  }, [loadGateData]);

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

          {(activeSection === "verify" || activeSection === "history") && (
            <VisitorPassManager
              mode={activeSection}
              passes={passes}
              onRefreshPasses={loadGateData}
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
