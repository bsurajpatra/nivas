/**
 * Public password reset page wired to /reset-password?token=...
 * Submits the single-use token and new password to POST /api/auth/reset-password.
 * Error alerts automatically dismiss after 5 seconds.
 */
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, KeyRound } from "lucide-react";
import FeedbackBanner from "../components/FeedbackBanner";
import PasswordInput from "../components/PasswordInput";
import apiClient from "../api/client";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const isInvite = searchParams.get("invite") === "1";
  useDocumentTitle(isInvite ? "Activate Account" : "Reset Password");
  const token = (searchParams.get("token") || "").trim();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorFeedback, setErrorFeedback, clearErrorFeedback] =
    useAutoDismissMessage(5000);
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();
    setSuccessMessage("");

    if (!token) {
      setErrorFeedback({
        type: "error",
        message: "Reset token is missing from the URL. Request a new link.",
      });
      return;
    }

    if (newPassword.length < 6) {
      setErrorFeedback({
        type: "error",
        message: "New password must be at least 6 characters.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorFeedback({
        type: "error",
        message: "Passwords do not match.",
      });
      return;
    }

    try {
      setSubmitting(true);
      const { data } = await apiClient.post("/auth/reset-password", {
        token,
        newPassword,
      });
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMessage(
        data?.message || "Password reset successfully. You can now sign in."
      );
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(
          err,
          "Reset failed. The link may be invalid or expired."
        ),
      });
    } finally {
      setSubmitting(false);
    }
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
            {isInvite ? "Activate Your Account" : "Set New Password"}
          </h1>
          <p className="mt-1 text-sm text-[#5A6872]">
            {isInvite
              ? "Choose a password to activate your Nivas portal account"
              : "Choose a new password for your Nivas account"}
          </p>
        </div>

        {!token && !successMessage && (
          <div
            role="alert"
            className="mb-4 rounded-xl px-4 py-3 text-sm font-medium"
            style={{
              backgroundColor: "var(--status-warn-bg)",
              color: "var(--status-warn-fg)",
            }}
          >
            No reset token was found in this link. Please request a fresh reset
            email from Sign In.
          </div>
        )}

        <FeedbackBanner
          feedback={errorFeedback}
          onDismiss={clearErrorFeedback}
          className="mb-4"
        />

        {successMessage ? (
          <div className="space-y-4">
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium"
              style={{
                backgroundColor: "var(--status-success-bg)",
                color: "var(--status-success-fg)",
              }}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>

            <Link
              to="/login"
              className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white"
              style={{ backgroundColor: "var(--brand-secondary)" }}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Go to Sign In</span>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                New Password
              </label>
              <PasswordInput
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                minLength={6}
                autoComplete="new-password"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Confirm New Password
              </label>
              <PasswordInput
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                minLength={6}
                autoComplete="new-password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !token}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white transition disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <KeyRound className="h-4 w-4" />
              <span>{submitting ? "Resetting..." : "Reset Password"}</span>
            </button>

            <Link
              to="/login"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2DBD0] py-2.5 text-sm font-semibold text-[#1E3A4C] transition hover:bg-[#F1ECE4]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Sign In</span>
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
