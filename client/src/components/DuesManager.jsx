/**
 * Admin Society Dues ledger page component.
 * Displays aggregate collection totals, filter & search controls, a clean billing
 * table with inline amount editing, status toggles, payment reminders, deletion
 * for unpaid records, and server-paginated infinite scroll via useServerFeed.
 */
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Check,
  CheckCircle2,
  History,
  Mail,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  X,
} from "lucide-react";
import apiClient from "../api/client";
import { extractErrorMessage } from "../hooks/useAutoDismissMessage";
import { useServerFeed } from "../hooks/useServerFeed";
import DottedLoader from "./DottedLoader";
import GenerateDuesModal from "./GenerateDuesModal";
import SearchBar from "./SearchBar";
import StatusBadge from "./StatusBadge";

const DUE_STATUS_FILTERS = ["Pending", "Overdue", "Paid"];
const TXN_STATUS_FILTERS = ["Success", "Failed", "Initiated"];

function formatDateTimeShort(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateShort(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getCurrentBillingMonth() {
  return new Date().toISOString().slice(0, 7);
}

export default function DuesManager({
  isAdmin = true,
  flatRequired = false,
  flats = [],
  onDataMutated,
  onFeedback,
  onClearFeedback,
}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultMonth = isAdmin ? getCurrentBillingMonth() : "";
  const [dueSearch, setDueSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState(defaultMonth);
  const [blockFilter, setBlockFilter] = useState("");
  const [txnStatusFilter, setTxnStatusFilter] = useState("");

  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [filteredSummary, setFilteredSummary] = useState(null);
  const [monthlyAmount, setMonthlyAmount] = useState(3500);
  const [isEditingMonthlyAmount, setIsEditingMonthlyAmount] = useState(false);
  const [monthlyAmountInput, setMonthlyAmountInput] = useState("3500");
  const [savingMonthlyAmount, setSavingMonthlyAmount] = useState(false);

  const [editingDueId, setEditingDueId] = useState(null);
  const [editingAmount, setEditingAmount] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyDueId, setBusyDueId] = useState(null);

  const blocks = useMemo(() => {
    return [...new Set(flats.map((f) => f.block).filter(Boolean))].sort();
  }, [flats]);

  const duesFeed = useServerFeed({
    endpoint: "/dues",
    itemsKey: "dues",
    search: isAdmin ? dueSearch : "",
    extraParams: {
      ...(isAdmin && statusFilter ? { status: statusFilter } : {}),
      ...(monthFilter ? { billingMonth: monthFilter } : {}),
      ...(isAdmin && blockFilter ? { block: blockFilter } : {}),
    },
    pageSize: 5,
    enabled: !flatRequired,
    errorMessage: "Unable to load maintenance dues.",
    onError: (message) => onFeedback?.({ type: "error", message }),
    onDataChange: (data) => {
      setFilteredSummary(isAdmin ? data?.filteredSummary || null : null);
      if (typeof data?.monthlyAmount === "number") {
        setMonthlyAmount(data.monthlyAmount);
      }
    },
  });

  const transactionsFeed = useServerFeed({
    endpoint: "/dues/transactions",
    itemsKey: "transactions",
    extraParams: {
      ...(txnStatusFilter ? { status: txnStatusFilter } : {}),
    },
    pageSize: 5,
    enabled: !isAdmin && !flatRequired,
    errorMessage: "Unable to load payment transaction log.",
    onError: (message) => onFeedback?.({ type: "error", message }),
  });

  const paymentStatusParam = searchParams.get("paymentStatus");
  const paymentSessionParam = searchParams.get("session");

  useEffect(() => {
    if (isAdmin || !paymentStatusParam) return;

    if (paymentStatusParam === "success") {
      onFeedback?.({
        type: "success",
        message: `Payment successful${
          paymentSessionParam ? ` (${paymentSessionParam})` : ""
        }. Confirmation receipt has been emailed.`,
      });
    } else if (paymentStatusParam === "failed") {
      onFeedback?.({
        type: "error",
        message: `Payment failed or cancelled${
          paymentSessionParam ? ` (${paymentSessionParam})` : ""
        }. Review the transaction log below and retry.`,
      });
    }

    duesFeed.refresh();
    transactionsFeed.refresh();
    onDataMutated?.();

    setSearchParams(
      (prev) => {
        const updated = new URLSearchParams(prev);
        updated.delete("paymentStatus");
        updated.delete("session");
        return updated;
      },
      { replace: true }
    );
  }, [
    isAdmin,
    paymentStatusParam,
    paymentSessionParam,
    onFeedback,
    onDataMutated,
    setSearchParams,
    duesFeed.refresh,
    transactionsFeed.refresh,
  ]);

  const handleSaveMonthlyAmount = async () => {
    onClearFeedback?.();
    const numericAmount = Number(monthlyAmountInput);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      onFeedback?.({
        type: "error",
        message: "Enter a valid non-negative monthly amount.",
      });
      return;
    }

    try {
      setSavingMonthlyAmount(true);
      const { data } = await apiClient.patch("/dues/settings", {
        monthlyAmount: numericAmount,
      });
      const updatedAmount =
        typeof data?.monthlyAmount === "number"
          ? data.monthlyAmount
          : numericAmount;
      setMonthlyAmount(updatedAmount);
      setIsEditingMonthlyAmount(false);
      onFeedback?.({
        type: "success",
        message: `Default monthly due amount updated to ₹${updatedAmount}.`,
      });
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Failed to update monthly amount."),
      });
    } finally {
      setSavingMonthlyAmount(false);
    }
  };

  const refreshDuesAndParent = () => {
    duesFeed.refresh();
    if (!isAdmin) {
      transactionsFeed.refresh();
    }
    onDataMutated?.();
  };

  const handlePayNowRedirect = async (dueId) => {
    onClearFeedback?.();
    try {
      setBusyDueId(dueId);
      const { data } = await apiClient.post(`/dues/${dueId}/checkout`);
      if (data?.gatewayUrl) {
        navigate(data.gatewayUrl);
        return;
      }
      onFeedback?.({
        type: "error",
        message: "Unable to initiate payment gateway session.",
      });
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Failed to open payment gateway."),
      });
    } finally {
      setBusyDueId(null);
    }
  };

  const handleGenerateDues = async (payload) => {
    onClearFeedback?.();
    const { data } = await apiClient.post("/dues/generate", payload);
    const noticeMsg = data.noticeCreated
      ? " and published a notice to residents."
      : ".";
    onFeedback?.({
      type: "success",
      message: `Generated ${data.createdCount} new due(s) for ${data.billingMonth}${noticeMsg}`,
    });
    await refreshDuesAndParent();
  };

  const handleMarkPaid = async (dueId) => {
    onClearFeedback?.();
    try {
      setBusyDueId(dueId);
      await apiClient.patch(`/dues/${dueId}/pay`);
      onFeedback?.({
        type: "success",
        message: isAdmin
          ? "Due marked as paid."
          : "Maintenance due paid successfully.",
      });
      await refreshDuesAndParent();
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(
          err,
          isAdmin ? "Failed to update due status." : "Payment failed."
        ),
      });
    } finally {
      setBusyDueId(null);
    }
  };

  const handleToggleOverdue = async (due) => {
    onClearFeedback?.();
    const nextStatus = due.status === "Overdue" ? "Pending" : "Overdue";
    try {
      setBusyDueId(due._id);
      await apiClient.patch(`/dues/${due._id}`, { status: nextStatus });
      onFeedback?.({
        type: "success",
        message: `Due marked as ${nextStatus}.`,
      });
      await refreshDuesAndParent();
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Failed to update due status."),
      });
    } finally {
      setBusyDueId(null);
    }
  };

  const handleSaveAmount = async (dueId) => {
    onClearFeedback?.();
    const numericAmount = Number(editingAmount);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      onFeedback?.({
        type: "error",
        message: "Enter a valid non-negative due amount.",
      });
      return;
    }

    try {
      setBusyDueId(dueId);
      await apiClient.patch(`/dues/${dueId}`, { amount: numericAmount });
      setEditingDueId(null);
      onFeedback?.({ type: "success", message: "Due amount updated." });
      await refreshDuesAndParent();
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Failed to update due amount."),
      });
    } finally {
      setBusyDueId(null);
    }
  };

  const handleSendReminder = async (dueId) => {
    onClearFeedback?.();
    try {
      setBusyDueId(dueId);
      const { data } = await apiClient.post(`/dues/${dueId}/remind`);
      onFeedback?.({
        type: "success",
        message: data?.message || "Payment reminder queued.",
      });
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Failed to send reminder."),
      });
    } finally {
      setBusyDueId(null);
    }
  };

  const handleDeleteDue = async (dueId) => {
    onClearFeedback?.();
    try {
      setBusyDueId(dueId);
      await apiClient.delete(`/dues/${dueId}`);
      setConfirmDeleteId(null);
      onFeedback?.({ type: "success", message: "Unpaid due deleted." });
      await refreshDuesAndParent();
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Failed to delete due."),
      });
    } finally {
      setBusyDueId(null);
    }
  };

  const hasFilters = Boolean(
    (isAdmin && (statusFilter || blockFilter || dueSearch)) ||
      monthFilter !== defaultMonth
  );

  if (flatRequired) {
    return (
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-[#18222B]">
          <Receipt className="h-4 w-4 text-[#D96B43]" />
          Monthly Maintenance Dues
        </h2>
        <p className="text-sm text-[#5A6872]">
          A flat assignment is required before you can view or pay monthly
          maintenance dues.
        </p>
      </section>
    );
  }

  return (
    <>
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="flex shrink-0 items-center gap-2 text-base font-bold text-[#18222B]">
            <Receipt className="h-4 w-4 text-[#D96B43]" />
            {isAdmin ? "Society Dues" : "Monthly Maintenance Dues"}
          </h2>

          {isAdmin && (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center">
              <SearchBar
                value={dueSearch}
                onChange={setDueSearch}
                placeholder="Search flat, block, month, ref..."
                ariaLabel="Search maintenance dues"
                className="sm:w-56 lg:w-64"
              />
              <button
                type="button"
                onClick={() => setIsGenerateOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:brightness-95 sm:text-sm"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Plus className="h-4 w-4" />
                Generate Dues
              </button>
            </div>
          )}
        </div>

        {!isAdmin ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F5] px-4 py-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
                Monthly Amount
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#18222B]">
                ₹{monthlyAmount}
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
                  Billing Month
                </label>
                <input
                  type="month"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  aria-label="Filter by billing month"
                  className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
                />
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => setMonthFilter(defaultMonth)}
                  className="rounded-lg border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#5A6872] transition hover:border-[#D96B43] hover:text-[#D96B43]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div
              className={`mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 ${
                filteredSummary ? "lg:grid-cols-4" : "lg:grid-cols-1"
              }`}
            >
              <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
                    Monthly Amount
                  </p>
                  {!isEditingMonthlyAmount && (
                    <button
                      type="button"
                      onClick={() => {
                        setMonthlyAmountInput(String(monthlyAmount));
                        setIsEditingMonthlyAmount(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D96B43] hover:underline"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                  )}
                </div>

                {isEditingMonthlyAmount ? (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={monthlyAmountInput}
                      onChange={(e) => setMonthlyAmountInput(e.target.value)}
                      aria-label="Default monthly maintenance amount"
                      className="w-28 rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1 text-sm font-bold text-[#18222B] outline-none focus:border-[#D96B43]"
                    />
                    <button
                      type="button"
                      disabled={savingMonthlyAmount}
                      onClick={handleSaveMonthlyAmount}
                      title="Save monthly amount"
                      aria-label="Save monthly amount"
                      className="rounded-md bg-[#15803D] p-1.5 text-white hover:brightness-95 disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingMonthlyAmount(false)}
                      title="Cancel"
                      aria-label="Cancel monthly amount edit"
                      className="rounded-md border border-[#E2DBD0] bg-white p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <p className="mt-0.5 text-lg font-bold text-[#18222B]">
                    ₹{monthlyAmount}
                  </p>
                )}
              </div>

              {filteredSummary && (
                <>
                  <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
                      Collected (Paid)
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-[#15803D]">
                      ₹{filteredSummary.totalPaid || 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
                      Pending
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-[#B45309]">
                      ₹{filteredSummary.totalPending || 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
                      Overdue
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-[#B91C1C]">
                      ₹{filteredSummary.totalOverdue || 0}
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="mb-4 flex flex-wrap items-end gap-2.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F5] p-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by due status"
                  className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
                >
                  <option value="">All Statuses</option>
                  {DUE_STATUS_FILTERS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
                  Billing Month
                </label>
                <input
                  type="month"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  aria-label="Filter by billing month"
                  className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
                />
              </div>

              {blocks.length > 0 && (
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
                    Block
                  </label>
                  <select
                    value={blockFilter}
                    onChange={(e) => setBlockFilter(e.target.value)}
                    aria-label="Filter by flat block"
                    className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
                  >
                    <option value="">All Blocks</option>
                    {blocks.map((blockCode) => (
                      <option key={blockCode} value={blockCode}>
                        Block {blockCode}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("");
                    setMonthFilter(defaultMonth);
                    setBlockFilter("");
                    setDueSearch("");
                  }}
                  className="rounded-lg border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#5A6872] transition hover:border-[#D96B43] hover:text-[#D96B43]"
                >
                  Clear
                </button>
              )}
            </div>
          </>
        )}

        {duesFeed.isInitialLoading && duesFeed.items.length === 0 ? (
          <DottedLoader label="Loading society dues..." />
        ) : duesFeed.items.length === 0 ? (
          <p className="text-sm text-[#5A6872]">
            No dues match your current filters.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-[#E2DBD0]">
              <table className="min-w-full divide-y divide-[#E2DBD0] text-left text-sm">
                <thead className="bg-[#FAF8F4]">
                  <tr>
                    {isAdmin && (
                      <>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                          Block & Flat
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                          Occupant
                        </th>
                      </>
                    )}
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Billing Month
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Amount
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Status
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Payment Details
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DBD0] bg-white">
                  {duesFeed.items.map((due) => {
                    const isPaid = String(due.status).toLowerCase() === "paid";
                    const isBusy = busyDueId === due._id;
                    const isEditing = editingDueId === due._id;
                    const isConfirmingDelete = confirmDeleteId === due._id;
                    const occupantText =
                      Array.isArray(due.occupants) && due.occupants.length > 0
                        ? due.occupants.map((o) => o.name).join(", ")
                        : "Unassigned";

                    return (
                      <tr
                        key={due._id}
                        className="transition hover:bg-[#FAF8F4]/75"
                      >
                        {isAdmin && (
                          <>
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#18222B]">
                              {due.flatId?.block
                                ? `Block ${due.flatId.block} • ${due.flatId.flatNumber}`
                                : due.flatId?.flatNumber || "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                              {occupantText}
                            </td>
                          </>
                        )}
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#18222B]">
                          {due.billingMonth}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#18222B]">
                          {isAdmin && isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={editingAmount}
                                onChange={(e) =>
                                  setEditingAmount(e.target.value)
                                }
                                aria-label="Edit due amount"
                                className="w-24 rounded-lg border border-[#E2DBD0] bg-white px-2 py-1 text-xs outline-none focus:border-[#D96B43]"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSaveAmount(due._id)}
                                title="Save amount"
                                className="rounded-md bg-[#15803D] p-1 text-white hover:brightness-95"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDueId(null)}
                                title="Cancel"
                                className="rounded-md border border-[#E2DBD0] p-1 text-[#5A6872] hover:bg-[#F1ECE4]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            `₹${due.amount}`
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge status={due.status} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                          {isPaid ? (
                            <div>
                              <p className="font-medium text-[#18222B]">
                                Paid {formatDateShort(due.paidAt)}
                              </p>
                              {due.transactionRef && (
                                <p className="font-mono text-[11px] text-[#5A6872]">
                                  {due.transactionRef}
                                </p>
                              )}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {isPaid ? (
                            <span className="text-xs font-medium text-[#5A6872]">
                              Settled
                            </span>
                          ) : !isAdmin ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handlePayNowRedirect(due._id)}
                              className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95 disabled:opacity-60"
                              style={{
                                backgroundColor: "var(--brand-primary)",
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {isBusy ? "Redirecting..." : "Pay Now"}
                            </button>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleMarkPaid(due._id)}
                                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white transition hover:brightness-95 disabled:opacity-60"
                                style={{
                                  backgroundColor: "var(--brand-secondary)",
                                }}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Mark Paid
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleOverdue(due)}
                                title={
                                  due.status === "Overdue"
                                    ? "Move back to Pending"
                                    : "Mark as Overdue"
                                }
                                className="rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2 py-1.5 text-xs font-semibold text-[#18222B] transition hover:bg-[#F1ECE4] disabled:opacity-60"
                              >
                                {due.status === "Overdue"
                                  ? "Set Pending"
                                  : "Overdue"}
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSendReminder(due._id)}
                                title="Send payment reminder email"
                                aria-label="Send reminder email"
                                className="rounded-lg border border-[#E2DBD0] bg-white p-1.5 text-[#1E3A4C] transition hover:bg-[#FAF8F4] disabled:opacity-60"
                              >
                                <Mail className="h-3.5 w-3.5" />
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setEditingDueId(due._id);
                                  setEditingAmount(String(due.amount));
                                }}
                                title="Edit amount"
                                aria-label="Edit due amount"
                                className="rounded-lg border border-[#E2DBD0] bg-white p-1.5 text-[#5A6872] transition hover:bg-[#FAF8F4] disabled:opacity-60"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>

                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDeleteDue(due._id)}
                                    className="rounded-lg bg-[#B91C1C] px-2 py-1 text-xs font-semibold text-white hover:brightness-95"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-lg border border-[#E2DBD0] px-2 py-1 text-xs font-medium text-[#5A6872] hover:bg-[#F1ECE4]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setEditingDueId(null);
                                    setConfirmDeleteId(due._id);
                                  }}
                                  title="Delete unpaid due"
                                  aria-label="Delete unpaid due"
                                  className="rounded-lg border border-[#E2DBD0] bg-white p-1.5 text-[#B91C1C] transition hover:bg-[#FEE2E2] disabled:opacity-60"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {(duesFeed.hasMore || duesFeed.isLoadingMore) && (
              <div ref={duesFeed.sentinelRef}>
                <DottedLoader />
              </div>
            )}
          </>
        )}
      </section>

      {!isAdmin && (
        <section className="mt-5 rounded-2xl border border-[#E2DBD0] bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-[#18222B]">
                <History className="h-4 w-4 text-[#D96B43]" />
                Payment Transaction Log
              </h3>
              <p className="text-xs text-[#5A6872]">
                All payment gateway attempts, successes, and failure reasons for
                your flat.
              </p>
            </div>

            <select
              value={txnStatusFilter}
              onChange={(e) => setTxnStatusFilter(e.target.value)}
              aria-label="Filter transaction log by status"
              className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
            >
              <option value="">All Attempts</option>
              {TXN_STATUS_FILTERS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {transactionsFeed.isInitialLoading &&
          transactionsFeed.items.length === 0 ? (
            <DottedLoader label="Loading transaction log..." />
          ) : transactionsFeed.items.length === 0 ? (
            <p className="text-sm text-[#5A6872]">
              No payment gateway transactions recorded yet.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-[#E2DBD0]">
                <table className="min-w-full divide-y divide-[#E2DBD0] text-left text-sm">
                  <thead className="bg-[#FAF8F4]">
                    <tr>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                        Date & Time
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                        Billing Month
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                        Amount
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                        Method
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                        Status
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                        Reference / Remarks
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DBD0] bg-white">
                    {transactionsFeed.items.map((txn) => (
                      <tr
                        key={txn._id}
                        className="transition hover:bg-[#FAF8F4]/75"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                          {formatDateTimeShort(txn.completedAt || txn.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#18222B]">
                          {txn.billingMonth}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#18222B]">
                          ₹{txn.amount}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                          {txn.paymentMethod || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge status={txn.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-[#5A6872]">
                          <p className="font-mono text-[11px] text-[#18222B]">
                            {txn.transactionRef || txn.gatewaySessionId}
                          </p>
                          {txn.failureReason && (
                            <p className="mt-0.5 text-[11px] text-[#B91C1C]">
                              {txn.failureReason}
                            </p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(transactionsFeed.hasMore ||
                transactionsFeed.isLoadingMore) && (
                <div ref={transactionsFeed.sentinelRef}>
                  <DottedLoader />
                </div>
              )}
            </>
          )}
        </section>
      )}

      {isAdmin && (
        <GenerateDuesModal
          isOpen={isGenerateOpen}
          flats={flats}
          defaultAmount={monthlyAmount}
          onClose={() => setIsGenerateOpen(false)}
          onGenerate={handleGenerateDues}
        />
      )}
    </>
  );
}
