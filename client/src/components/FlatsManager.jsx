/**
 * Admin Society Flats page component.
 * Lists and filters apartment units (without sqFt), supports Single / Bulk / CSV
 * flat creation and editing via FlatModal, and lets admins invite residents
 * directly into a selected flat via MemberInviteModal.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Settings2, Users } from "lucide-react";
import apiClient from "../api/client";
import { extractErrorMessage } from "../hooks/useAutoDismissMessage";
import DottedLoader from "./DottedLoader";
import FlatAssignmentModal from "./FlatAssignmentModal";
import FlatModal, { OCCUPANCY_STATUS_OPTIONS } from "./FlatModal";
import SearchBar, { matchesSearchQuery } from "./SearchBar";
import StatusBadge from "./StatusBadge";

export default function FlatsManager({
  onDataMutated,
  onFeedback,
  onClearFeedback,
}) {
  const [allFlats, setAllFlats] = useState([]);
  const [loadingFlats, setLoadingFlats] = useState(true);
  const [flatSearch, setFlatSearch] = useState("");
  const [flatOccupancyFilter, setFlatOccupancyFilter] = useState("");
  const [flatActiveFilter, setFlatActiveFilter] = useState("active");

  const [isFlatCreateOpen, setIsFlatCreateOpen] = useState(false);
  const [editingFlat, setEditingFlat] = useState(null);
  const [assigningFlat, setAssigningFlat] = useState(null);

  const loadFlats = useCallback(async () => {
    try {
      setLoadingFlats(true);
      const { data } = await apiClient.get("/auth/flats", {
        params: { includeInactive: "true" },
      });
      setAllFlats(data?.flats || []);
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Unable to load society flats."),
      });
    } finally {
      setLoadingFlats(false);
    }
  }, [onFeedback]);

  useEffect(() => {
    loadFlats();
  }, [loadFlats]);

  const filteredFlats = useMemo(() => {
    return allFlats.filter((flat) => {
      if (flatActiveFilter === "active" && flat.isActive === false) {
        return false;
      }
      if (flatActiveFilter === "inactive" && flat.isActive !== false) {
        return false;
      }
      if (
        flatOccupancyFilter &&
        flat.occupancyStatus !== flatOccupancyFilter
      ) {
        return false;
      }
      if (flatSearch.trim()) {
        const residentText = (flat.residents || [])
          .map((r) => `${r.name} ${r.email}`)
          .join(" ");
        return matchesSearchQuery(flatSearch, [
          flat.block,
          flat.flatNumber,
          flat.ownerName,
          flat.occupancyStatus,
          residentText,
        ]);
      }
      return true;
    });
  }, [allFlats, flatActiveFilter, flatOccupancyFilter, flatSearch]);

  const handleCreateSingleFlat = async (payload) => {
    onClearFeedback?.();
    await apiClient.post("/auth/flats", payload);
    onFeedback?.({
      type: "success",
      message: `Flat ${payload.flatNumber} created.`,
    });
    await loadFlats();
    onDataMutated?.();
  };

  const handleCreateBulkFlats = async (payload) => {
    onClearFeedback?.();
    const { data } = await apiClient.post("/auth/flats/bulk", payload);
    onFeedback?.({
      type: "success",
      message: `Added ${data.createdCount || 0} flat(s)${
        data.skippedCount ? ` (${data.skippedCount} existing skipped)` : ""
      }.`,
    });
    await loadFlats();
    onDataMutated?.();
  };

  const handleUpdateFlat = async (flatId, payload) => {
    onClearFeedback?.();
    await apiClient.patch(`/auth/flats/${flatId}`, payload);
    onFeedback?.({
      type: "success",
      message: "Flat details updated.",
    });
    await loadFlats();
    onDataMutated?.();
  };

  return (
    <>
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="shrink-0 text-base font-bold text-[#18222B]">
            Society Flats ({allFlats.length})
          </h2>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center">
            <SearchBar
              value={flatSearch}
              onChange={setFlatSearch}
              placeholder="Search block, flat, owner, resident..."
              ariaLabel="Search society flats"
              className="sm:w-56 lg:w-64"
            />
            <button
              type="button"
              onClick={() => setIsFlatCreateOpen(true)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-95 sm:text-sm"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <Plus className="h-4 w-4" />
              Add / Import Flats
            </button>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-end gap-2.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F5] p-3">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
              Occupancy
            </label>
            <select
              value={flatOccupancyFilter}
              onChange={(e) => setFlatOccupancyFilter(e.target.value)}
              aria-label="Filter by flat occupancy"
              className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
            >
              <option value="">All Occupancies</option>
              {OCCUPANCY_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
              Unit Status
            </label>
            <select
              value={flatActiveFilter}
              onChange={(e) => setFlatActiveFilter(e.target.value)}
              aria-label="Filter by unit active status"
              className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
            >
              <option value="active">Active Units</option>
              <option value="inactive">Inactive / Retired</option>
              <option value="all">All Units</option>
            </select>
          </div>

          {(flatOccupancyFilter ||
            flatActiveFilter !== "active" ||
            flatSearch) && (
            <button
              type="button"
              onClick={() => {
                setFlatOccupancyFilter("");
                setFlatActiveFilter("active");
                setFlatSearch("");
              }}
              className="rounded-lg border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#5A6872] transition hover:border-[#D96B43] hover:text-[#D96B43]"
            >
              Clear
            </button>
          )}
        </div>

        {loadingFlats ? (
          <DottedLoader label="Loading society flats..." />
        ) : filteredFlats.length === 0 ? (
          <p className="text-sm text-[#5A6872]">
            No flats match your current filters. Use{" "}
            <strong>Add / Import Flats</strong> to set up apartment units.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E2DBD0]">
            <table className="min-w-full divide-y divide-[#E2DBD0] text-left text-sm">
              <thead className="bg-[#FAF8F4]">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                    Block & Flat
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                    Owner
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                    Linked Residents
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                    Occupancy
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
                {filteredFlats.map((flat) => {
                  const activeResidents = (flat.residents || []).filter(
                    (r) => r.isActive !== false
                  );
                  return (
                    <tr
                      key={flat._id}
                      className="transition hover:bg-[#FAF8F4]/75"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#18222B]">
                        Block {flat.block} • {flat.flatNumber}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                        {flat.ownerName || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {activeResidents.length === 0 ? (
                          <span className="text-[#5A6872]">
                            No resident linked
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {activeResidents.map((resident) => (
                              <span
                                key={resident._id}
                                title={resident.email}
                                className="inline-flex items-center gap-1 rounded-full border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-medium text-[#18222B]"
                              >
                                {resident.name}
                                {resident.invitePending && (
                                  <span className="text-[#B45309]">
                                    (Pending)
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge
                          status={flat.occupancyStatus || "Vacant"}
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge
                          status={
                            flat.isActive === false ? "Inactive" : "Active"
                          }
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {flat.isActive !== false && (
                            <button
                              type="button"
                              onClick={() => setAssigningFlat(flat)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white transition hover:brightness-95"
                              style={{
                                backgroundColor: "var(--brand-primary)",
                              }}
                            >
                              <Users className="h-3.5 w-3.5" />
                              Assign
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingFlat(flat)}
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
        )}
      </section>

      <FlatModal
        isOpen={isFlatCreateOpen || Boolean(editingFlat)}
        mode={editingFlat ? "edit" : "create"}
        flat={editingFlat}
        onClose={() => {
          setIsFlatCreateOpen(false);
          setEditingFlat(null);
        }}
        onCreateSingle={handleCreateSingleFlat}
        onCreateBulk={handleCreateBulkFlats}
        onUpdateFlat={handleUpdateFlat}
      />

      <FlatAssignmentModal
        isOpen={Boolean(assigningFlat)}
        flat={assigningFlat}
        onClose={() => setAssigningFlat(null)}
        onChanged={async () => {
          await loadFlats();
          onDataMutated?.();
        }}
      />
    </>
  );
}
