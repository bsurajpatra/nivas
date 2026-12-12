/**
 * Root router wiring authentication and role-protected dashboards for
 * resident, admin, technician, and guard accounts.
 */
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import DeactivatedAccountModal from "./components/DeactivatedAccountModal";
import Login from "./pages/Login";
import ResetPassword from "./pages/ResetPassword";
import ResidentDashboard from "./pages/ResidentDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import TechnicianDashboard from "./pages/TechnicianDashboard";
import GuardGate from "./pages/GuardGate";
import MockPaymentGateway from "./pages/MockPaymentGateway";
import Profile from "./pages/Profile";

const ROLE_HOME_ROUTE = {
  resident: "/resident",
  admin: "/admin",
  technician: "/technician",
  guard: "/guard",
};

function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    const fallbackRoute = ROLE_HOME_ROUTE[user?.role] || "/login";
    return <Navigate to={fallbackRoute} replace />;
  }

  return children;
}

function HomeRedirect() {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={ROLE_HOME_ROUTE[user?.role] || "/login"} replace />;
}

function GlobalDeactivatedNotice() {
  const { deactivatedMessage, clearDeactivatedNotice } = useAuth();
  return (
    <DeactivatedAccountModal
      message={deactivatedMessage}
      onAcknowledge={clearDeactivatedNotice}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <GlobalDeactivatedNotice />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route
            path="/resident"
            element={
              <ProtectedRoute allowedRoles={["resident"]}>
                <ResidentDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/technician"
            element={
              <ProtectedRoute allowedRoles={["technician"]}>
                <TechnicianDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/guard"
            element={
              <ProtectedRoute allowedRoles={["guard"]}>
                <GuardGate />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute
                allowedRoles={["resident", "admin", "technician", "guard"]}
              >
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payment-gateway"
            element={
              <ProtectedRoute allowedRoles={["resident", "admin"]}>
                <MockPaymentGateway />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
