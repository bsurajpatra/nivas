/**
 * Admin Residents & Staff directory page component.
 * Supports inviting Residents (linked to a flat) and Maintenance/Security Staff
 * (no flat needed), resending portal activation invites, filtering by role/status,
 * and updating/deactivating member accounts.
 */
import { useState } from "react";
import { RefreshCw, Settings2, UserPlus } from "lucide-react";
import apiClient from "../api/client";
import { extractErrorMessage } from "../hooks/useAutoDismissMessage";
import { useServerFeed } from "../hooks/useServerFeed";
import DottedLoader from "./DottedLoader";
import MemberInviteModal from "./MemberInviteModal";
import SearchBar from "./SearchBar";
import StatusBadge from "./StatusBadge";

const ROLE_LABELS = {
  resident: "Resident",
  technician: "Technician",
  guard: "Guard",
  admin: "Admin",
};

const STAFF_ASSIGNMENT_LABELS = {
  technician: "Maintenance",
  guard: "Security",
  admin: "Administration",
};

export default function MembersManager({
  onDataMutated,
  onFeedback,
  onClearFeedback,
}) {
  const [memberSearch, setMemberSearch] = useState("");
  const [memberRoleFilter, setMemberRoleFilter] = useState("");
  const [memberStatusFilter, setMemberStatusFilter] = useState("");

  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);

  const membersFeed = useServerFeed({
    endpoint: "/auth/members",
    itemsKey: "members",
    search: memberSearch,
    extraParams: {
      ...(memberRoleFilter ? { role: memberRoleFilter } : {}),
      ...(memberStatusFilter ? { status: memberStatusFilter } : {}),
    },
    pageSize: 10,
    errorMessage: "Unable to load society members.",
    onError: (message) => onFeedback?.({ type: "error", message }),
  });

  const handleInviteMember = async (payload) => {
    onClearFeedback?.();
    const { data } = await apiClient.post("/auth/members/invite", payload);
    onFeedback?.({
      type: "success",
      message: data?.message || `Portal invite sent to ${payload.email}.`,
    });
    membersFeed.refresh();
    onDataMutated?.();
  };

  const handleUpdateMember = async (memberId, payload) => {
    onClearFeedback?.();
    await apiClient.patch(`/auth/members/${memberId}`, payload);
    onFeedback?.({
      type: "success",
      message: "Member account updated.",
    });
    membersFeed.refresh();
    onDataMutated?.();
  };

  const handleResendInvite = async (member) => {
    onClearFeedback?.();
    try {
      const { data } = await apiClient.post(
        `/auth/members/${member._id}/resend-invite`
      );
      onFeedback?.({
        type: "success",
        message: data?.message || `Invite re-sent to ${member.email}.`,
      });
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Failed to resend invite."),
      });
    }
  };

  const totalMembersCount =
    typeof membersFeed.counts?.totalCount === "number"
      ? membersFeed.counts.totalCount
      : membersFeed.items.length;

  return (
    <>
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="shrink-0 text-base font-bold text-[#18222B]">
            Residents & Staff ({totalMembersCount})
          </h2>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center">
            <SearchBar
              value={memberSearch}
              onChange={setMemberSearch}
              placeholder="Search name, email, role, flat..."
              ariaLabel="Search society members"
              className="sm:w-56 lg:w-64"
            />
            <button
              type="button"
              onClick={() => setIsInviteOpen(true)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:brightness-95 sm:text-sm"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <UserPlus className="h-4 w-4" />
              Invite Member
            </button>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-end gap-2.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F5] p-3">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
              Role
            </label>
            <select
              value={memberRoleFilter}
              onChange={(e) => setMemberRoleFilter(e.target.value)}
              aria-label="Filter by member role"
              className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
            >
              <option value="">All Roles</option>
              <option value="resident">Resident</option>
              <option value="technician">Technician</option>
              <option value="guard">Guard</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
              Account Status
            </label>
            <select
              value={memberStatusFilter}
              onChange={(e) => setMemberStatusFilter(e.target.value)}
              aria-label="Filter by account status"
              className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="invited">Invite Pending</option>
              <option value="inactive">Deactivated</option>
            </select>
          </div>

          {(memberRoleFilter || memberStatusFilter || memberSearch) && (
            <button
              type="button"
              onClick={() => {
                setMemberRoleFilter("");
                setMemberStatusFilter("");
                setMemberSearch("");
              }}
              className="rounded-lg border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#5A6872] transition hover:border-[#D96B43] hover:text-[#D96B43]"
            >
              Clear
            </button>
          )}
        </div>

        {membersFeed.isInitialLoading && membersFeed.items.length === 0 ? (
          <DottedLoader label="Loading members..." />
        ) : membersFeed.items.length === 0 ? (
          <p className="text-sm text-[#5A6872]">
            No member accounts match your filters.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-[#E2DBD0]">
              <table className="min-w-full divide-y divide-[#E2DBD0] text-left text-sm">
                <thead className="bg-[#FAF8F4]">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Name
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Email
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Phone
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Role
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Flat
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Department
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Status
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DBD0] bg-white">
                  {membersFeed.items.map((member) => {
                    const accountStatus =
                      member.isActive === false
                        ? "Deactivated"
                        : member.invitePending
                          ? "Invite Pending"
                          : "Active";

                    const flatText = member.flatId?.flatNumber
                      ? `Block ${member.flatId.block} • ${member.flatId.flatNumber}${
                          member.residencyType
                            ? ` (${member.residencyType})`
                            : ""
                        }`
                      : "—";

                    const departmentText =
                      member.role === "resident"
                        ? "—"
                        : member.department ||
                          STAFF_ASSIGNMENT_LABELS[member.role] ||
                          "—";

                    return (
                      <tr
                        key={member._id}
                        className="transition hover:bg-[#FAF8F4]/75"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#18222B]">
                          {member.name}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#18222B]">
                          {member.email}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                          {member.phone || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#18222B]">
                          {ROLE_LABELS[member.role] || member.role}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                          {flatText}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                          {departmentText}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge status={accountStatus} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {member.invitePending &&
                              member.isActive !== false && (
                                <button
                                  type="button"
                                  onClick={() => handleResendInvite(member)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold text-[#18222B] transition hover:bg-[#F1ECE4]"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  Resend
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => setEditingMember(member)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white transition hover:brightness-95"
                              style={{
                                backgroundColor: "var(--brand-secondary)",
                              }}
                            >
                              <Settings2 className="h-3.5 w-3.5" />
                              Manage
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {(membersFeed.hasMore || membersFeed.isLoadingMore) && (
              <div ref={membersFeed.sentinelRef}>
                <DottedLoader />
              </div>
            )}
          </>
        )}
      </section>

      <MemberInviteModal
        isOpen={isInviteOpen || Boolean(editingMember)}
        mode={editingMember ? "edit" : "invite"}
        member={editingMember}
        defaultRole="resident"
        onClose={() => {
          setIsInviteOpen(false);
          setEditingMember(null);
        }}
        onInviteMember={handleInviteMember}
        onUpdateMember={handleUpdateMember}
      />
    </>
  );
}
