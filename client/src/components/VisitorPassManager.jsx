/**
 * Decoupled visitor pass management component rendered inside GuardGate.
 * Owns 6-digit pass lookup (GET /api/visitors/lookup/:passCode), manual check-in/out
 * verification (POST /api/visitors/verify), and the shared VisitorPassTable view.
 */
import { useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
import apiClient from "../api/client";
import { extractErrorMessage } from "../hooks/useAutoDismissMessage";
import { useServerFeed } from "../hooks/useServerFeed";
import DottedLoader from "./DottedLoader";
import SearchBar from "./SearchBar";
import StatusBadge from "./StatusBadge";

export default function VisitorPassManager({
  mode = "verify",
  onActiveCountChange,
  onFeedback,
  onClearFeedback,
}) {
  const [passCode, setPassCode] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [lookedUpPass, setLookedUpPass] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);

  const activeFeed = useServerFeed({
    endpoint: "/visitors",
    itemsKey: "passes",
    extraParams: { scope: "active" },
    pageSize: 5,
    enabled: mode === "verify",
    errorMessage: "Unable to load active visitors.",
    onError: (message) => onFeedback?.({ type: "error", message }),
    onCountsChange: (nextCounts) => {
      if (typeof nextCounts?.activeVisitorsCount === "number") {
        onActiveCountChange?.(nextCounts.activeVisitorsCount);
      }
    },
  });

  const historyFeed = useServerFeed({
    endpoint: "/visitors",
    itemsKey: "passes",
    search: historySearch,
    extraParams: { scope: "history" },
    pageSize: 5,
    enabled: mode === "history",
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
      if (mode === "history") {
        historyFeed.refresh();
      } else {
        activeFeed.refresh();
      }
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Failed to verify visitor pass."),
      });
    }
  };

  if (mode === "history") {
    return (
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-bold text-[#18222B]">
            All Visitor Passes
          </h2>
          <SearchBar
            value={historySearch}
            onChange={setHistorySearch}
            placeholder="Search visitor, flat, code, status..."
            ariaLabel="Search all visitor passes"
          />
        </div>
        {historyFeed.isInitialLoading && historyFeed.items.length === 0 ? (
          <DottedLoader label="Loading visitor passes..." />
        ) : historyFeed.items.length === 0 ? (
          <p className="text-sm text-[#5A6872]">
            {historyFeed.hasActiveSearch
              ? "No visitor passes match your search."
              : "No visitor passes found."}
          </p>
        ) : (
          <>
            <VisitorPassTable
              passes={historyFeed.items}
              onVerifyPass={handleVerifyPass}
              showCheckOut
            />
            {(historyFeed.hasMore || historyFeed.isLoadingMore) && (
              <div ref={historyFeed.sentinelRef}>
                <DottedLoader />
              </div>
            )}
          </>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-6">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-[#18222B]">
          <ShieldCheck className="h-5 w-5 text-[#D96B43]" />
          Lookup 6-Digit Visitor Pass
        </h2>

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
            />
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <h2 className="mb-4 text-base font-bold text-[#18222B]">
          Active Visitors Inside ({activeVisitorsCount})
        </h2>

        {activeFeed.isInitialLoading && activeFeed.items.length === 0 ? (
          <DottedLoader label="Loading active visitors..." />
        ) : activeFeed.items.length === 0 ? (
          <p className="text-sm text-[#5A6872]">
            No visitors currently checked in.
          </p>
        ) : (
          <>
            <VisitorPassTable
              passes={activeFeed.items}
              onVerifyPass={handleVerifyPass}
              showCheckOut={false}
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
}

/**
 * Shared responsive table for fetched, active, and historical visitor passes,
 * using solid terracotta Check In and solid slate Check Out buttons.
 */
export function VisitorPassTable({ passes, onVerifyPass, showCheckOut = true }) {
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
            <th
              scope="col"
              className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Flat
            </th>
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
            <th
              scope="col"
              className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
            >
              Action
            </th>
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
                <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#18222B]">
                  {pass.flatId?.flatNumber || "—"}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-[#D96B43]">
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
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {isExpected || isCheckedIn ? (
                    <button
                      type="button"
                      onClick={() => onVerifyPass(pass.passCode)}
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
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
