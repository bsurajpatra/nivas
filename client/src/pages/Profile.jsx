/**
 * Standalone /profile route wrapper rendering ProfilePanel inside the app shell.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Navbar from "../components/Navbar";
import ProfilePanel from "../components/ProfilePanel";
import Sidebar from "../components/Sidebar";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

const ROLE_HOME_ROUTE = {
  resident: "/resident",
  admin: "/admin",
  technician: "/technician",
  guard: "/guard",
};

export default function Profile() {
  useDocumentTitle("Profile");

  const navigate = useNavigate();
  const { user } = useAuth();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const dashboardRoute = ROLE_HOME_ROUTE[user?.role] || "/resident";
  const navItems = [{ id: "back", label: "Back to Dashboard", icon: ArrowLeft }];

  const handleSidebarSelect = (itemId) => {
    if (itemId === "back") {
      navigate(dashboardRoute);
    }
  };

  return (
    <div className="flex min-h-screen">
      <Sidebar
        navItems={navItems}
        activeItem="profile"
        onSelectItem={handleSidebarSelect}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          title="Profile"
          isMobileMenuOpen={isMobileMenuOpen}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6">
          <ProfilePanel />
        </main>
      </div>
    </div>
  );
}
