/**
 * Modal rendered from the Flats page for assigning members to a flat, updating
 * their residencyType (Owner / Tenant / Family), unassigning, or inviting a new
 * resident directly into that flat.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Mail, Trash2, UserPlus, Users, X } from "lucide-react";
import apiClient from "../api/client";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import DottedLoader from "./DottedLoader";
import FeedbackBanner from "./FeedbackBanner";

const RESIDENCY_TYPES = ["Owner", "Tenant", "Family"];

export default function FlatAssignmentModal({
  isOpen,
  flat,
  onClose,
  onChanged,
}) {
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  // Assign existing member form
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [assignResidencyType, setAssignResidencyType] = useState("Owner");
  const [assigning, setAssigning] = useState(false);

  // Invite new resident directly to this flat
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteResidencyType, setInviteResidencyType] = useState("Owner");
  const [inviting, setInviting] = useState(false);

  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  const fetchMembers = useCallback(async () => {
    try {
      setLoadingMembers(true);
      const { data } = await apiClient.get("/auth/members");
      setMembers(data?.members || []);
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(err, "Unable to load members."),
      });
    } finally {
      setLoadingMembers(false);
    }
  }, [setFeedback]);

  useEffect(() => {
    if (!isOpen || !flat) return undefined;
    clearFeedback();
    setSelectedMemberId("");
    setAssignResidencyType("Owner");
    setShowInviteForm(false);
    setInviteName("");
    setInviteEmail("");
    setInvitePhone("");
    setInviteResidencyType("Owner");
    fetchMembers();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, flat, onClose, clearFeedback, fetchMembers]);

  const assignedMembers = useMemo(() => {
    if (!flat) return [];
    return members.filter(
      (m) =>
        m.isActive !== false &&
        String(m.flatId?._id || m.flatId || "") === String(flat._id)
    );
  }, [members, flat]);

  const assignableMembers = useMemo(() => {
    if (!flat) return [];
    return members.filter(
      (m) =>
        m.isActive !== false &&
        String(m.flatId?._id || m.flatId || "") !== String(flat._id)
    );
  }, [members, flat]);

  if (!isOpen || !flat) return null;

  const handleAssignExisting = async (event) => {
    event.preventDefault();
    clearFeedback();
    if (!selectedMemberId) {
      setFeedback({ type: "error", message: "Select a member to assign." });
      return;
    }

    try {
      setAssigning(true);
      await apiClient.patch(`/auth/members/${selectedMemberId}`, {
        flatId: flat._id,
        residencyType: assignResidencyType,
      });
      setSelectedMemberId("");
      setFeedback({
        type: "success",
        message: `Member assigned to Block ${flat.block} • ${flat.flatNumber}.`,
      });
      await fetchMembers();
      onChanged?.();
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to assign member."),
      });
    } finally {
      setAssigning(false);
    }
  };

  const handleResidencyTypeChange = async (memberId, nextType) => {
    clearFeedback();
    try {
      await apiClient.patch(`/auth/members/${memberId}`, {
        flatId: flat._id,
        residencyType: nextType,
      });
      setFeedback({
        type: "success",
        message: "Residency type updated.",
      });
      await fetchMembers();
      onChanged?.();
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to update residency type."),
      });
    }
  };

  const handleUnassign = async (member) => {
    clearFeedback();
    try {
      await apiClient.patch(`/auth/members/${member._id}`, {
        flatId: null,
        residencyType: "",
      });
      setFeedback({
        type: "success",
        message: `${member.name} unassigned from ${flat.flatNumber}.`,
      });
      await fetchMembers();
      onChanged?.();
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to unassign member."),
      });
    }
  };

  const handleInviteNewResident = async (event) => {
    event.preventDefault();
    clearFeedback();
    if (!inviteName.trim() || !inviteEmail.trim()) {
      setFeedback({
        type: "error",
        message: "Name and email are required to invite a resident.",
      });
      return;
    }

    try {
      setInviting(true);
      const { data } = await apiClient.post("/auth/members/invite", {
        name: inviteName.trim(),
        email: inviteEmail.trim().toLowerCase(),
        phone: invitePhone.trim(),
        role: "resident",
        flatId: flat._id,
        residencyType: inviteResidencyType,
      });
      setInviteName("");
      setInviteEmail("");
      setInvitePhone("");
      setShowInviteForm(false);
      setFeedback({
        type: "success",
        message: data?.message || `Invite sent to ${inviteEmail.trim()}.`,
      });
      await fetchMembers();
      onChanged?.();
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to invite resident."),
      });
    } finally {
      setInviting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="flat-assignment-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3
              id="flat-assignment-title"
              className="flex items-center gap-2 text-lg font-bold text-[#18222B]"
            >
              <Users className="h-5 w-5 text-[#D96B43]" />
              Flat Residents & Assignment
            </h3>
            <p className="text-xs text-[#5A6872]">
              Block {flat.block} • Flat {flat.flatNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <FeedbackBanner
          feedback={feedback}
          onDismiss={clearFeedback}
          className="mb-4"
        />

        <div className="space-y-5">
          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#5A6872]">
              Assigned Members ({assignedMembers.length})
            </h4>

            {loadingMembers ? (
              <DottedLoader label="Loading flat assignments..." />
            ) : assignedMembers.length === 0 ? (
              <p className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3 text-sm text-[#5A6872]">
                No members currently assigned to this flat.
              </p>
            ) : (
              <div className="space-y-2">
                {assignedMembers.map((member) => (
                  <div
                    key={member._id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18222B]">
                        {member.name}{" "}
                        <span className="text-xs font-normal capitalize text-[#5A6872]">
                          ({member.role})
                        </span>
                      </p>
                      <p className="text-xs text-[#5A6872]">{member.email}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={member.residencyType || "Owner"}
                        onChange={(e) =>
                          handleResidencyTypeChange(member._id, e.target.value)
                        }
                        aria-label={`Residency type for ${member.name}`}
                        className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
                      >
                        {RESIDENCY_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleUnassign(member)}
                        aria-label={`Unassign ${member.name}`}
                        title="Unassign from flat"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Unassign
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAssignExisting}
            className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
          >
            <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-[#5A6872]">
              Assign Existing Member
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  aria-label="Select member to assign"
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm outline-none focus:border-[#D96B43]"
                  required
                >
                  <option value="" disabled>
                    Select member...
                  </option>
                  {assignableMembers.map((member) => (
                    <option key={member._id} value={member._id}>
                      {member.name} ({member.role}
                      {member.flatId?.flatNumber
                        ? ` • ${member.flatId.flatNumber}`
                        : " • Unassigned"}
                      )
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={assignResidencyType}
                onChange={(e) => setAssignResidencyType(e.target.value)}
                aria-label="Residency type"
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm outline-none focus:border-[#D96B43]"
              >
                {RESIDENCY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowInviteForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D96B43] hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {showInviteForm
                  ? "Hide New Resident Invite"
                  : "Invite New Resident Instead"}
              </button>

              <button
                type="submit"
                disabled={assigning}
                className="rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:brightness-95 disabled:opacity-60"
                style={{ backgroundColor: "var(--brand-secondary)" }}
              >
                {assigning ? "Assigning..." : "Assign to Flat"}
              </button>
            </div>
          </form>

          {showInviteForm && (
            <form
              onSubmit={handleInviteNewResident}
              className="space-y-3 rounded-xl border border-[#E2DBD0] bg-white p-4"
            >
              <h4 className="text-xs font-bold uppercase tracking-wide text-[#5A6872]">
                Invite New Resident to {flat.flatNumber}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Full Name"
                  className="rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="Email Address"
                  className="rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
                <input
                  type="tel"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="rounded-xl border border-[#E2DBD0] px-3 py-2 text-sm outline-none focus:border-[#D96B43]"
                />
                <select
                  value={inviteResidencyType}
                  onChange={(e) => setInviteResidencyType(e.target.value)}
                  className="rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm outline-none focus:border-[#D96B43]"
                >
                  {RESIDENCY_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={inviting}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:brightness-95 disabled:opacity-60"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  <Mail className="h-3.5 w-3.5" />
                  {inviting ? "Sending Invite..." : "Create & Send Invite"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
