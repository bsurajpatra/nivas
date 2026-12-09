/**
 * Reusable Profile & Security panel rendered inside any role dashboard's Profile tab.
 * Supports profile avatar photo upload (avatarUrl resolved via env.apiBaseUrl),
 * editable Name & Phone, read-only Email, and Change Password.
 */
import { useEffect, useState } from "react";
import {
  Camera,
  Home,
  KeyRound,
  Mail,
  Phone,
  Save,
  Trash2,
  User,
} from "lucide-react";
import PasswordInput from "./PasswordInput";
import apiClient from "../api/client";
import { env } from "../config/env";
import { useAuth } from "../context/AuthContext";

const ROLE_LABELS = {
  resident: "Resident",
  admin: "Admin",
  technician: "Technician",
  guard: "Guard",
};

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function ProfilePanel() {
  const { user, updateUser, refreshProfile } = useAuth();

  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [profileFeedback, setProfileFeedback] = useState({
    type: "",
    message: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordFeedback, setPasswordFeedback] = useState({
    type: "",
    message: "",
  });
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    refreshProfile()
      .then((freshUser) => {
        if (freshUser) {
          setName(freshUser.name || "");
          setPhone(freshUser.phone || "");
        }
      })
      .catch(() => {});
  }, [refreshProfile]);

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];
    setProfileFeedback({ type: "", message: "" });
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setProfileFeedback({
        type: "error",
        message: "Only JPEG, PNG, or WebP images are allowed for profile photos.",
      });
      event.target.value = "";
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setProfileFeedback({
        type: "error",
        message: "Profile photo must be 5 MB or smaller.",
      });
      event.target.value = "";
      return;
    }

    const formData = new FormData();
    formData.append("avatar", file);

    try {
      setUploadingAvatar(true);
      const { data } = await apiClient.patch("/auth/avatar", formData);
      if (data?.user) {
        updateUser(data.user);
      }
      setProfileFeedback({
        type: "success",
        message: "Profile photo updated.",
      });
    } catch (err) {
      setProfileFeedback({
        type: "error",
        message:
          err.response?.data?.message || "Failed to upload profile photo.",
      });
    } finally {
      setUploadingAvatar(false);
      event.target.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    setProfileFeedback({ type: "", message: "" });
    try {
      setUploadingAvatar(true);
      const { data } = await apiClient.delete("/auth/avatar");
      if (data?.user) {
        updateUser(data.user);
      }
      setProfileFeedback({
        type: "success",
        message: "Profile photo removed. Restored default avatar.",
      });
    } catch (err) {
      setProfileFeedback({
        type: "error",
        message:
          err.response?.data?.message || "Failed to remove profile photo.",
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    setProfileFeedback({ type: "", message: "" });

    if (!name.trim()) {
      setProfileFeedback({ type: "error", message: "Name is required." });
      return;
    }

    try {
      setSavingProfile(true);
      const { data } = await apiClient.patch("/auth/profile", {
        name: name.trim(),
        phone: phone.trim(),
      });
      if (data?.user) {
        updateUser(data.user);
        setName(data.user.name || "");
        setPhone(data.user.phone || "");
      }
      setProfileFeedback({
        type: "success",
        message: "Profile details updated.",
      });
    } catch (err) {
      setProfileFeedback({
        type: "error",
        message:
          err.response?.data?.message || "Failed to update profile details.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    setPasswordFeedback({ type: "", message: "" });

    if (newPassword.length < 6) {
      setPasswordFeedback({
        type: "error",
        message: "New password must be at least 6 characters.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        message: "New password and confirmation do not match.",
      });
      return;
    }

    try {
      setSavingPassword(true);
      await apiClient.patch("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({
        type: "success",
        message: "Password changed successfully.",
      });
    } catch (err) {
      setPasswordFeedback({
        type: "error",
        message:
          err.response?.data?.message || "Unable to change password.",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const flatLabel = user?.flatId?.flatNumber
    ? `Block ${user.flatId.block || ""} • Flat ${user.flatId.flatNumber}`.trim()
    : null;

  const avatarSrc = user?.avatarUrl
    ? `${env.apiBaseUrl}${user.avatarUrl}`
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <div className="flex items-center gap-4">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={`${user?.name || "User"} profile photo`}
              className="h-14 w-14 rounded-full object-cover ring-2 ring-[#E2DBD0]"
            />
          ) : (
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold text-white"
              style={{ backgroundColor: "var(--brand-secondary)" }}
            >
              {(user?.name || "N").charAt(0).toUpperCase()}
            </div>
          )}

          <div>
            <h2 className="text-base font-bold text-[#18222B]">
              {user?.name || "Nivas User"}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5A6872]">
              <span className="rounded-full bg-[#F1ECE4] px-2.5 py-0.5 font-semibold text-[#1E3A4C]">
                {ROLE_LABELS[user?.role] || user?.role}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2 text-xs font-semibold text-[#1E3A4C] transition hover:bg-[#F1ECE4]">
            <Camera className="h-4 w-4 text-[#D96B43]" />
            <span>
              {uploadingAvatar
                ? "Updating..."
                : avatarSrc
                  ? "Change Photo"
                  : "Upload Photo"}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              disabled={uploadingAvatar}
              className="hidden"
            />
          </label>

          {avatarSrc && (
            <button
              type="button"
              onClick={handleRemoveAvatar}
              disabled={uploadingAvatar}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition hover:brightness-95 disabled:opacity-60"
              style={{
                backgroundColor: "var(--status-danger-bg)",
                borderColor: "#FCA5A5",
                color: "var(--status-danger-fg)",
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove Photo</span>
            </button>
          )}
        </div>
      </div>

      {/* Highlighted flat residence card when the user is linked to a flat */}
      {user?.flatId?.flatNumber && (
        <section
          className="flex items-center gap-3.5 rounded-2xl border border-[#E2DBD0] border-l-4 bg-white p-5"
          style={{ borderLeftColor: "var(--brand-primary)" }}
        >
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <Home className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#5A6872]">
              Assigned Residence
            </p>
            <p className="text-base font-bold text-[#18222B]">
              {flatLabel}
            </p>
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Details Form */}
        <section className="rounded-2xl border border-[#E2DBD0] bg-white p-6">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
            <User className="h-4 w-4 text-[#D96B43]" />
            Profile Details
          </h2>

          {profileFeedback.message && (
            <div
              role="status"
              className="mb-4 rounded-xl px-4 py-2.5 text-sm font-medium"
              style={{
                backgroundColor:
                  profileFeedback.type === "error"
                    ? "var(--status-danger-bg)"
                    : "var(--status-success-bg)",
                color:
                  profileFeedback.type === "error"
                    ? "var(--status-danger-fg)"
                    : "var(--status-success-fg)",
              }}
            >
              {profileFeedback.message}
            </div>
          )}

          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6872]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6872]" />
                <input
                  type="email"
                  value={user?.email || ""}
                  readOnly
                  disabled
                  className="w-full cursor-not-allowed rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] py-2.5 pl-10 pr-3.5 text-sm text-[#5A6872]"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#5A6872]">
                Email is used as your sign-in identifier.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Phone Number
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6872]" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  maxLength={20}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#D96B43]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white transition disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <Save className="h-4 w-4" />
              <span>{savingProfile ? "Saving..." : "Save Profile"}</span>
            </button>
          </form>
        </section>

        {/* Change Password Form */}
        <section className="rounded-2xl border border-[#E2DBD0] bg-white p-6">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#18222B]">
            <KeyRound className="h-4 w-4 text-[#D96B43]" />
            Change Password
          </h2>

          {passwordFeedback.message && (
            <div
              role="status"
              className="mb-4 rounded-xl px-4 py-2.5 text-sm font-medium"
              style={{
                backgroundColor:
                  passwordFeedback.type === "error"
                    ? "var(--status-danger-bg)"
                    : "var(--status-success-bg)",
                color:
                  passwordFeedback.type === "error"
                    ? "var(--status-danger-fg)"
                    : "var(--status-success-fg)",
              }}
            >
              {passwordFeedback.message}
            </div>
          )}

              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                    Current Password
                  </label>
                  <PasswordInput
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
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
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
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
              disabled={savingPassword}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white transition disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-secondary)" }}
            >
              <KeyRound className="h-4 w-4" />
              <span>{savingPassword ? "Updating..." : "Update Password"}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
