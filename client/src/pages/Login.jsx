/**
 * Sign-in page authenticating seeded Resident, Admin, Technician, and Guard accounts
 * against /auth/login, plus an inline Forgot Password flow backed by /auth/forgot-password.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Lock, Mail, Send } from "lucide-react";
import PasswordInput from "../components/PasswordInput";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

const ROLE_HOME_ROUTE = {
  resident: "/resident",
  admin: "/admin",
  technician: "/technician",
  guard: "/guard",
};

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [isForgotMode, setIsForgotMode] = useState(false);
  useDocumentTitle(isForgotMode ? "Forgot Password" : "Sign In");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccessMessage("");
    try {
      setSubmitting(true);
      const user = await login(email.trim(), password);
      const target = ROLE_HOME_ROUTE[user?.role] || "/resident";
      navigate(target, { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to sign in. Check your credentials and backend connection."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccessMessage("");
    if (!email.trim()) {
      setError("Please enter your account email address.");
      return;
    }

    try {
      setSubmitting(true);
      const { data } = await apiClient.post("/auth/forgot-password", {
        email: email.trim(),
      });
      setSuccessMessage(
        data?.message ||
          "If an account with that email exists, a password reset link has been sent."
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to process password reset request."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMode = (nextForgot) => {
    setIsForgotMode(nextForgot);
    setError("");
    setSuccessMessage("");
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div
        className="w-full max-w-md rounded-3xl border p-8 shadow-sm"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/logo.png"
            alt="Nivas logo"
            className="mb-3 h-16 w-16 rounded-full object-cover ring-4 ring-[#F1ECE4]"
          />
          <h1 className="text-2xl font-bold tracking-tight text-[#18222B]">
            {isForgotMode ? "Reset Your Password" : "Welcome to Nivas"}
          </h1>
          <p className="mt-1 text-sm text-[#5A6872]">
            {isForgotMode
              ? "Enter your email to receive a password reset link"
              : "Residential Community Operations Portal"}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl px-4 py-3 text-sm font-medium"
            style={{
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger-fg)",
            }}
          >
            {error}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mb-4 rounded-xl px-4 py-3 text-sm font-medium"
            style={{
              backgroundColor: "var(--status-success-bg)",
              color: "var(--status-success-fg)",
            }}
          >
            {successMessage}
          </div>
        )}

        {isForgotMode ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6872]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@nivas.app"
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white transition disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? "Sending link..." : "Send Reset Link"}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleMode(false)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2DBD0] py-2.5 text-sm font-semibold text-[#1E3A4C] transition hover:bg-[#F1ECE4]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Sign In</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6872]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@nivas.app"
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => toggleMode(true)}
                  className="text-xs font-semibold text-[#D96B43] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
                >
                  Forgot password?
                </button>
              </div>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                leftIcon={Lock}
                autoComplete="current-password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white transition disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <span>{submitting ? "Signing in..." : "Sign In"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
