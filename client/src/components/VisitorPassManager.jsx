/**
 * Shared visitor pass management component reused across GuardGate,
 * ResidentDashboard, and AdminDashboard:
 * - mode="verify"   (Guard): 6-digit gate lookup + Active Visitors Inside table
 * - mode="history"  (Guard): All Visitor Passes log with search, filters, and Check In/Out
 * - mode="resident" (Resident): Issued Visitor Passes for own flat + Create Visitor Pass modal
 * - mode="admin"    (Admin): All Visitors, My Visitors, Gate Verification, filters, & Create modal
 */
import { useState } from "react";
import { ArrowLeft, Plus, Search, ShieldCheck } from "lucide-react";
import apiClient from "../api/client";
import { extractErrorMessage } from "../hooks/useAutoDismissMessage";
import { useServerFeed } from "../hooks/useServerFeed";
import DottedLoader from "./DottedLoader";
import SearchBar from "./SearchBar";
import StatusBadge from "./StatusBadge";
import VisitorFilters, {
  INITIAL_VISITOR_FILTERS,
  buildVisitorFilterParams,
  hasActiveVisitorFilters,
} from "./VisitorFilters";
import VisitorPassModal from "./VisitorPassModal";

export default function VisitorPassManager({
  mode = "verify",
  flats = [],
  flatRequired = false,
  onActiveCountChange,
  onFeedback,
  onClearFeedback,
}) {
  const [adminVerifyOpen, setAdminVerifyOpen] = useState(false);
  const [passCode, setPassCode] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [listFilters, setListFilters] = useState(INITIAL_VISITOR_FILTERS);
  const [activeFilters, setActiveFilters] = useState(INITIAL_VISITOR_FILTERS);
  const [lookedUpPass, setLookedUpPass] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const isFlatBlocked = mode === "resident" && flatRequired;

  const isVerifyView =
    mode === "verify" || (mode === "admin" && adminVerifyOpen);
  const isListView =
    mode === "history" ||
    (mode === "resident" && !isFlatBlocked) ||
    (mode === "admin" && !adminVerifyOpen);

  const listScope =
    mode === "admin" && listFilters.scope === "mine" ? "mine" : "history";
  const showFlatFilter = mode === "history" || mode === "admin";

  const activeFeed = useServerFeed({
    endpoint: "/visitors",
    itemsKey: "passes",
    extraParams: {
      scope: "active",
      ...buildVisitorFilterParams(activeFilters, {
        includeStatus: false,
        includeFlat: true,
      }),
    },
    pageSize: 5,
    enabled: isVerifyView,
    errorMessage: "Unable to load active visitors.",
    onError: (message) => onFeedback?.({ type: "error", message }),
    onCountsChange: (nextCounts) => {
      if (typeof nextCounts?.activeVisitorsCount === "number") {
        onActiveCountChange?.(nextCounts.activeVisitorsCount);
      }
    },
  });

  const listFeed = useServerFeed({
    endpoint: "/visitors",
    itemsKey: "passes",
    search: listSearch,
    extraParams: {
      scope: listScope,
      ...buildVisitorFilterParams(listFilters, {
        includeStatus: true,
        includeFlat: showFlatFilter,
      }),
    },
    pageSize: 5,
    enabled: isListView,
    errorMessage: "Unable to load visitor passes.",
    onError: (message) => onFeedback?.({ type: "error", message }),
    onCountsChange: (nextCounts) => {
      if (typeof nextCounts?.activeVisitorsCount === "number") {
        onActiveCountChange?.(nextCounts.activeVisitorsCount);
      }
    },
  });

  const activeVisitorsCount =
    typeof activeFeed.counts?.activeVisitorsCount === "number"
      ? activeFeed.counts.activeVisitorsCount
      : activeFeed.items.length;

  const handleLookupPass = async (event) => {
    event.preventDefault();
    const cleaned = passCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setLookedUpPass(null);
      onFeedback?.({
        type: "error",
        message: "Enter a valid 6-digit visitor code.",
      });
      return;
    }

    onClearFeedback?.();
    try {
      setLookingUp(true);
      const { data } = await apiClient.get(`/visitors/lookup/${cleaned}`);
      setLookedUpPass(data?.pass || null);
    } catch (err) {
      setLookedUpPass(null);
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Visitor pass not found."),
      });
    } finally {
      setLookingUp(false);
    }
  };

  const handleVerifyPass = async (codeToVerify) => {
    const cleaned = String(codeToVerify || "").trim();
    if (!/^\d{6}$/.test(cleaned)) {
      onFeedback?.({
        type: "error",
        message: "Enter a valid 6-digit visitor code.",
      });
      return;
    }

    onClearFeedback?.();
    try {
      const { data } = await apiClient.post("/visitors/verify", {
        passCode: cleaned,
      });
      if (data?.pass && lookedUpPass?.passCode === data.pass.passCode) {
        setLookedUpPass(data.pass);
      }
      onFeedback?.({
        type: "success",
        message:
          data?.action === "checked_in"
            ? `Visitor ${cleaned} checked in.`
            : `Visitor ${cleaned} checked out.`,
      });
      if (isVerifyView) {
        activeFeed.refresh();
      } else {
        listFeed.refresh();
      }
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Failed to verify visitor pass."),
      });
    }
  };

  const handleCreateVisitorPass = async (payload) => {
    onClearFeedback?.();
    await apiClient.post("/visitors", payload);
    onFeedback?.({
      type: "success",
      message: "6-digit visitor pass generated (valid for 24 hours).",
    });
    if (isListView) {
      listFeed.refresh();
    } else if (mode === "admin") {
      setAdminVerifyOpen(false);
      setListFilters((prev) => ({ ...prev, scope: "mine" }));
    }
  };

  const renderVerifyContent = () => (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#18222B]">
            <ShieldCheck className="h-5 w-5 text-[#D96B43]" />
            Lookup 6-Digit Visitor Pass
          </h2>
          {mode === "admin" && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAdminVerifyOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2 text-xs font-bold text-[#18222B] transition hover:bg-[#F1ECE4]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Visitor Passes
              </button>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold text-white transition hover:brightness-95"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Plus className="h-4 w-4" />
                Create Visitor Pass
              </button>
            </div>
          )}
        </div>

        <form
          onSubmit={handleLookupPass}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={passCode}
            onChange={(e) => setPassCode(e.target.value.replace(/\D/g, ""))}
            placeholder="Enter 6-digit code"
            className="flex-1 rounded-xl border border-[#E2DBD0] px-4 py-3 font-mono text-lg tracking-widest outline-none focus:border-[#D96B43]"
          />
          <button
            type="submit"
            disabled={lookingUp}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white transition hover:brightness-95 disabled:opacity-60"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <Search className="h-4 w-4" />
            {lookingUp ? "Fetching..." : "Fetch Details"}
          </button>
        </form>

        {lookedUpPass && (
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#5A6872]">
                Fetched Visitor Pass
              </h3>
              <button
                type="button"
                onClick={() => {
                  setLookedUpPass(null);
                  setPassCode("");
                }}
                className="text-xs font-semibold text-[#5A6872] hover:text-[#18222B] hover:underline"
              >
                Clear
              </button>
            </div>
            <VisitorPassTable
              passes={[lookedUpPass]}
              onVerifyPass={handleVerifyPass}
              showCheckOut
              showFlat
              showActions
            />
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <h2 className="mb-4 text-base font-bold text-[#18222B]">
          Active Visitors Inside ({activeVisitorsCount})
        </h2>

        <VisitorFilters
          filters={activeFilters}
          onChange={setActiveFilters}
          showStatus={false}
          showFlatFilter
          flats={flats}
        />

        {activeFeed.isInitialLoading && activeFeed.items.length === 0 ? (
          <DottedLoader label="Loading active visitors..." />
        ) : activeFeed.items.length === 0 ? (
          <p className="text-sm text-[#5A6872]">
            {hasActiveVisitorFilters(activeFilters, {
              includeStatus: false,
              includeFlat: true,
            })
              ? "No active visitors match your filters."
              : "No visitors currently checked in."}
          </p>
        ) : (
          <>
            <VisitorPassTable
              passes={activeFeed.items}
              onVerifyPass={handleVerifyPass}
              showCheckOut={false}
              showFlat
              showActions
            />
            {(activeFeed.hasMore || activeFeed.isLoadingMore) && (
              <div ref={activeFeed.sentinelRef}>
                <DottedLoader />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );

  const renderListContent = () => {
    const isAdminMine = mode === "admin" && listFilters.scope === "mine";
    const heading =
      mode === "resident"
        ? "Issued Visitor Passes"
        : isAdminMine
          ? "My Visitor Passes"
          : "All Visitor Passes";

    const hasFilters = hasActiveVisitorFilters(listFilters, {
      includeScope: mode === "admin",
      includeStatus: true,
      includeFlat: showFlatFilter,
    });

    const emptyMessage =
      listFeed.hasActiveSearch || hasFilters
        ? "No visitor passes match your filters or search."
        : mode === "resident" || isAdminMine
          ? "No visitor passes generated yet."
          : "No visitor passes found.";

    return (
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="shrink-0 text-base font-bold text-[#18222B]">
            {heading}
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center">
            <SearchBar
              value={listSearch}
              onChange={setListSearch}
              placeholder={
                mode === "resident"
                  ? "Search visitor, type, code, status..."
                  : "Search visitor, flat, code, status..."
              }
              ariaLabel="Search visitor passes"
              className="sm:w-56 lg:w-64"
            />
            {mode === "admin" && (
              <>
                <button
                  type="button"
                  onClick={() => setAdminVerifyOpen(true)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-95 sm:text-sm"
                  style={{ backgroundColor: "var(--brand-secondary)" }}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Gate Verification
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-95 sm:text-sm"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  <Plus className="h-4 w-4" />
                  Create Visitor Pass
                </button>
              </>
            )}
            {mode === "resident" && (
              <button
                type="button"
                disabled={isFlatBlocked}
                onClick={() => setIsCreateModalOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Plus className="h-4 w-4" />
                Create Visitor Pass
              </button>
            )}
          </div>
        </div>

        <VisitorFilters
          filters={listFilters}
          onChange={setListFilters}
          showScopeFilter={mode === "admin"}
          showStatus
          showFlatFilter={showFlatFilter}
          flats={flats}
        />

        {isFlatBlocked ? (
          <p className="text-sm text-[#5A6872]">
            A flat assignment is required before you can issue or track visitor
            passes. Contact your society administrator.
          </p>
        ) : listFeed.isInitialLoading && listFeed.items.length === 0 ? (
          <DottedLoader label="Loading visitor passes..." />
        ) : listFeed.items.length === 0 ? (
          <p className="text-sm text-[#5A6872]">{emptyMessage}</p>
        ) : (
          <>
            <VisitorPassTable
              passes={listFeed.items}
              onVerifyPass={mode === "resident" ? undefined : handleVerifyPass}
              showCheckOut
              showFlat={mode !== "resident"}
              showActions={mode !== "resident"}
            />
            {(listFeed.hasMore || listFeed.isLoadingMore) && (
              <div ref={listFeed.sentinelRef}>
                <DottedLoader />
              </div>
            )}
          </>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-4">
      {isVerifyView ? renderVerifyContent() : renderListContent()}

      {(mode === "resident" || mode === "admin") && (
        <VisitorPassModal
          isOpen={isCreateModalOpen}
          isAdmin={mode === "admin"}
          flats={flats}
          onClose={() => setIsCreateModalOpen(false)}
          onSubmit={handleCreateVisitorPass}
        />
      )}
    </div>
  );
}

/**
 * Shared responsive table for fetched, active, and historical visitor passes,
 * using solid terracotta Check In and solid slate Check Out buttons.
 */
export function VisitorPassTable({
  passes,
  onVerifyPass,
  showCheckOut = true,
  showFlat = true,
  showActions = true,
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#E2DBD0]">
      <table className="min-w-full divide-y divide-[#E2DBD0] text-left text-sm">
        <thead className="bg-[#FAF8F4]">
          <tr>
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Visitor
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Type
            </th>
            {showFlat && (
              <th
                scope="col"
                className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
              >
                Flat
              </th>
            )}
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Code
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Check-In
            </th>
            {showCheckOut && (
              <th
                scope="col"
                className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
              >
                Check-Out
              </th>
            )}
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Status
            </th>
            {showActions && (
              <th
                scope="col"
                className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
              >
                Action
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2DBD0] bg-white">
          {passes.map((pass) => {
            const isExpected = pass.status === "Expected";
            const isCheckedIn = pass.status === "Checked In";
            return (
              <tr
                key={pass._id}
                className="transition hover:bg-[#FAF8F4]/75"
              >
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#18222B]">
                  {pass.visitorName}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                  {pass.visitorType}
                </td>
                {showFlat && (
                  <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#18222B]">
                    {pass.flatId?.flatNumber || "Society / Admin"}
                  </td>
                )}
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold tracking-wider text-[#D96B43]">
                  {pass.passCode}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                  {pass.checkInAt
                    ? new Date(pass.checkInAt).toLocaleString()
                    : "—"}
                </td>
                {showCheckOut && (
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                    {pass.checkOutAt
                      ? new Date(pass.checkOutAt).toLocaleString()
                      : "—"}
                  </td>
                )}
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={pass.status} />
                </td>
                {showActions && (
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {isExpected || isCheckedIn ? (
                      <button
                        type="button"
                        onClick={() => onVerifyPass?.(pass.passCode)}
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
                        style={{
                          backgroundColor: isExpected
                            ? "var(--brand-primary)"
                            : "var(--brand-secondary)",
                        }}
                      >
                        {isExpected ? "Check In" : "Check Out"}
                      </button>
                    ) : (
                      <span className="text-xs text-[#5A6872]">—</span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
