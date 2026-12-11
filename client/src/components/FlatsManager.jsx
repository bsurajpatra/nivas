/**
 * Admin Society Flats page component.
 * Lists and filters apartment units with server-side pagination + infinite scroll,
 * and supports Single / Bulk / CSV flat creation and editing via FlatModal.
 */
import { useState } from "react";
import { Plus, Settings2 } from "lucide-react";
import apiClient from "../api/client";
import { useServerFeed } from "../hooks/useServerFeed";
import DottedLoader from "./DottedLoader";
import FlatModal, { OCCUPANCY_STATUS_OPTIONS } from "./FlatModal";
import SearchBar from "./SearchBar";
import StatusBadge from "./StatusBadge";

export default function FlatsManager({
  onDataMutated,
  onFeedback,
  onClearFeedback,
}) {
  const [flatSearch, setFlatSearch] = useState("");
  const [flatOccupancyFilter, setFlatOccupancyFilter] = useState("");
  const [flatActiveFilter, setFlatActiveFilter] = useState("active");

  const [isFlatCreateOpen, setIsFlatCreateOpen] = useState(false);
  const [editingFlat, setEditingFlat] = useState(null);

  const flatsFeed = useServerFeed({
    endpoint: "/auth/flats",
    itemsKey: "flats",
    search: flatSearch,
    extraParams: {
      status: flatActiveFilter,
      ...(flatOccupancyFilter ? { occupancyStatus: flatOccupancyFilter } : {}),
    },
    pageSize: 5,
    errorMessage: "Unable to load society flats.",
    onError: (message) => onFeedback?.({ type: "error", message }),
  });

  const handleCreateSingleFlat = async (payload) => {
    onClearFeedback?.();
    await apiClient.post("/auth/flats", payload);
    onFeedback?.({
      type: "success",
      message: `Flat ${payload.flatNumber} created.`,
    });
    flatsFeed.refresh();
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
    flatsFeed.refresh();
    onDataMutated?.();
  };

  const handleUpdateFlat = async (flatId, payload) => {
    onClearFeedback?.();
    await apiClient.patch(`/auth/flats/${flatId}`, payload);
    onFeedback?.({
      type: "success",
      message: "Flat details updated.",
    });
    flatsFeed.refresh();
    onDataMutated?.();
  };

  const totalFlatsCount =
    typeof flatsFeed.counts?.totalCount === "number"
      ? flatsFeed.counts.totalCount
      : flatsFeed.items.length;

  return (
    <>
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="shrink-0 text-base font-bold text-[#18222B]">
            Society Flats ({totalFlatsCount})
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

        {flatsFeed.isInitialLoading && flatsFeed.items.length === 0 ? (
          <DottedLoader label="Loading society flats..." />
        ) : flatsFeed.items.length === 0 ? (
          <p className="text-sm text-[#5A6872]">
            No flats match your current filters. Use{" "}
            <strong>Add / Import Flats</strong> to set up apartment units.
          </p>
        ) : (
          <>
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
                      Occupant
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
                  {flatsFeed.items.map((flat) => {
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
                          {flat.ownerId?.name || flat.ownerName || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                          {activeResidents.length === 0
                            ? "Unassigned"
                            : activeResidents
                                .map(
                                  (resident) =>
                                    `${resident.name}${
                                      resident.invitePending ? " (Pending)" : ""
                                    }`
                                )
                                .join(", ")}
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
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {(flatsFeed.hasMore || flatsFeed.isLoadingMore) && (
              <div ref={flatsFeed.sentinelRef}>
                <DottedLoader />
              </div>
            )}
          </>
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
    </>
  );
}
