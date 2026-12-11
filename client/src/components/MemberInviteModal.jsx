/**
 * Admin modal to invite/create or edit Resident and Staff member accounts.
 * Manages member profile data (Role, Name, Email, Phone, Department, Status)
 * only — flat assignment and residency type are handled on the Flats page.
 */
import { useEffect, useState } from "react";
import { Mail, UserPlus, X } from "lucide-react";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import FeedbackBanner from "./FeedbackBanner";

const ROLE_OPTIONS = [
  { id: "resident", label: "Resident" },
  { id: "technician", label: "Technician (Maintenance)" },
  { id: "guard", label: "Guard (Security)" },
  { id: "admin", label: "Admin" },
];

const DEPARTMENTS_BY_ROLE = {
  technician: [
    "General Maintenance",
    "Plumbing",
    "Electrical",
    "Carpentry",
    "Housekeeping",
  ],
  guard: ["Main Gate", "Patrol & CCTV", "Visitor Desk"],
  admin: [
    "Society Administration",
    "Finance & Dues",
    "Facility Management",
    "Operations",
  ],
};

export default function MemberInviteModal({
  isOpen,
  mode = "invite",
  member = null,
  defaultRole = "resident",
  onClose,
  onInviteMember,
  onUpdateMember,
}) {
  const [role, setRole] = useState(defaultRole);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorFeedback, setErrorFeedback, clearErrorFeedback] =
    useAutoDismissMessage(5000);

  useEffect(() => {
    if (!isOpen) return undefined;
    clearErrorFeedback();

    if (mode === "edit" && member) {
      setRole(member.role || "resident");
      setName(member.name || "");
      setEmail(member.email || "");
      setPhone(member.phone || "");
      setDepartment(member.department || "");
      setIsActive(member.isActive !== false);
    } else {
      setRole(defaultRole || "resident");
      setName("");
      setEmail("");
      setPhone("");
      setDepartment("");
      setIsActive(true);
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, mode, member, defaultRole, onClose, clearErrorFeedback]);

  if (!isOpen) return null;

  const isResident = role === "resident";
  const departmentOptions = DEPARTMENTS_BY_ROLE[role] || [];

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();

    if (!name.trim()) {
      setErrorFeedback({ type: "error", message: "Full name is required." });
      return;
    }

    if (!email.trim()) {
      setErrorFeedback({
        type: "error",
        message: "Email address is required.",
      });
      return;
    }

    try {
      setSubmitting(true);
      if (mode === "edit" && member) {
        await onUpdateMember(member._id, {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          role,
          isActive,
          ...(!isResident ? { department } : {}),
        });
      } else {
        await onInviteMember({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          role,
          ...(!isResident ? { department } : {}),
        });
      }
      onClose?.();
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(err, "Unable to save member account."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-invite-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3
            id="member-invite-modal-title"
            className="flex items-center gap-2 text-lg font-bold text-[#18222B]"
          >
            <UserPlus className="h-5 w-5 text-[#D96B43]" />
            {mode === "edit"
              ? `Manage ${member?.name || "Member"}`
              : "Invite Resident or Staff"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <FeedbackBanner
            feedback={errorFeedback}
            onDismiss={clearErrorFeedback}
          />

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
              Full Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Rohan Mehta"
              className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="member@example.com"
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Phone (optional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g., +91 98765 43210"
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
              />
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-4 ${
              !isResident ? "sm:grid-cols-2" : ""
            }`}
          >
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Role
              </label>
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value;
                  setRole(nextRole);
                  const allowedDepts = DEPARTMENTS_BY_ROLE[nextRole] || [];
                  if (!allowedDepts.includes(department)) {
                    setDepartment("");
                  }
                }}
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
              >
                {ROLE_OPTIONS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            {!isResident && (
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Department
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                >
                  <option value="">Select department (optional)...</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {mode === "edit" && (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Account Status
              </label>
              <select
                value={isActive ? "active" : "inactive"}
                onChange={(e) => setIsActive(e.target.value === "active")}
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
              >
                <option value="active">Active</option>
                <option value="inactive">Deactivated (Revoke Access)</option>
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E2DBD0] px-4 py-2 text-sm font-medium text-[#5A6872] hover:bg-[#F1ECE4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              {mode === "invite" && <Mail className="h-4 w-4" />}
              {submitting
                ? mode === "invite"
                  ? "Sending Invite..."
                  : "Saving..."
                : mode === "invite"
                  ? "Create & Send Invite"
                  : "Save Member"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
