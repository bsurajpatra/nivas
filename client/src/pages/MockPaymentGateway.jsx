/**
 * Simulated payment gateway checkout page for resident maintenance dues.
 * Displays billing/flat details for an Initiated gateway session, lets the user
 * choose a payment method and simulate Success or Failure, logs the outcome via
 * the backend, and redirects back to the Maintenance Dues portal view.
 */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Smartphone,
  XCircle,
} from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import { extractErrorMessage } from "../hooks/useAutoDismissMessage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import DottedLoader from "../components/DottedLoader";
import StatusBadge from "../components/StatusBadge";

const PAYMENT_METHOD_OPTIONS = [
  { id: "UPI", label: "UPI (GPay / PhonePe)", icon: Smartphone },
  { id: "Card", label: "Debit / Credit Card", icon: CreditCard },
  { id: "NetBanking", label: "Net Banking", icon: Building2 },
];

const FAILURE_REASONS = [
  "Payment declined by issuing bank",
  "Bank server timeout",
  "Insufficient funds",
  "UPI mandate expired",
  "Payment cancelled by user",
];

export default function MockPaymentGateway() {
  useDocumentTitle("NivasPay Checkout — Mock Gateway");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const sessionId = searchParams.get("session") || "";
  const fallbackPortal =
    user?.role === "admin" ? "/admin?tab=dues" : "/resident?tab=dues";

  const [transaction, setTransaction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [failureReason, setFailureReason] = useState(FAILURE_REASONS[0]);
  const [processingOutcome, setProcessingOutcome] = useState("");

  useEffect(() => {
    let active = true;
    if (!sessionId) {
      setError("Missing payment gateway session ID.");
      setLoading(false);
      return undefined;
    }

    (async () => {
      try {
        setLoading(true);
        const { data } = await apiClient.get(
          `/dues/transactions/${encodeURIComponent(sessionId)}`
        );
        if (active) {
          setTransaction(data?.transaction || null);
        }
      } catch (err) {
        if (active) {
          setError(
            extractErrorMessage(err, "Unable to load payment gateway session.")
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [sessionId]);

  const handleComplete = async (outcome, customReason = "") => {
    if (!sessionId || processingOutcome) return;
    setError("");
    try {
      setProcessingOutcome(outcome);
      const { data } = await apiClient.post(
        `/dues/transactions/${encodeURIComponent(sessionId)}/complete`,
        {
          outcome,
          paymentMethod,
          ...(outcome === "failure"
            ? { failureReason: customReason || failureReason }
            : {}),
        }
      );
      navigate(data?.redirectUrl || fallbackPortal, { replace: true });
    } catch (err) {
      const serverRedirect = err.response?.data?.redirectUrl;
      if (serverRedirect) {
        navigate(serverRedirect, { replace: true });
        return;
      }
      setError(extractErrorMessage(err, "Gateway transaction failed."));
      setProcessingOutcome("");
    }
  };

  const flatLabel = transaction?.flatId?.block
    ? `Block ${transaction.flatId.block} • Flat ${transaction.flatId.flatNumber}`
    : transaction?.flatId?.flatNumber || "—";

  const alreadyCompleted =
    transaction && transaction.status && transaction.status !== "Initiated";

  return (
    <div
      className="min-h-screen px-4 py-10"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E2DBD0] bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center justify-between border-b border-[#E2DBD0] pb-4">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: "var(--brand-secondary)" }}
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#18222B]">
                NivasPay Checkout
              </h1>
              <p className="flex items-center gap-1 text-xs text-[#5A6872]">
                <Lock className="h-3 w-3" />
                Mock Payment Gateway Sandbox
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(fallbackPortal)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A6872] hover:text-[#18222B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
        </div>

        {loading ? (
          <DottedLoader label="Loading checkout session..." />
        ) : error && !transaction ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#B91C1C]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{error}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate(fallbackPortal)}
              className="w-full rounded-xl border border-[#E2DBD0] px-4 py-2.5 text-sm font-semibold text-[#18222B] hover:bg-[#FAF8F4]"
            >
              Return to Maintenance Dues
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Order Summary
                </span>
                <StatusBadge status={transaction?.status || "Initiated"} />
              </div>

              <div className="space-y-1.5 text-xs text-[#5A6872]">
                <div className="flex justify-between gap-2">
                  <span>Merchant</span>
                  <span className="font-semibold text-[#18222B]">
                    Nivas Housing Society
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Unit</span>
                  <span className="font-semibold text-[#18222B]">
                    {flatLabel}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Billing Month</span>
                  <span className="font-semibold text-[#18222B]">
                    {transaction?.billingMonth}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Session ID</span>
                  <span className="font-mono text-[11px] text-[#18222B]">
                    {transaction?.gatewaySessionId}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex items-baseline justify-between border-t border-[#E2DBD0] pt-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Amount Payable
                </span>
                <span className="text-2xl font-bold text-[#18222B]">
                  ₹{transaction?.amount ?? 0}
                </span>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                {error}
              </div>
            )}

            {alreadyCompleted ? (
              <div className="space-y-3">
                <p className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3 text-xs text-[#5A6872]">
                  This session already ended with status{" "}
                  <strong>{transaction.status}</strong>
                  {transaction.transactionRef
                    ? ` (Ref: ${transaction.transactionRef})`
                    : ""}
                  .
                  {transaction.failureReason
                    ? ` Reason: ${transaction.failureReason}`
                    : ""}
                </p>
                <button
                  type="button"
                  onClick={() => navigate(fallbackPortal, { replace: true })}
                  className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-white"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  Return to Maintenance Dues
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                    Select Payment Method
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {PAYMENT_METHOD_OPTIONS.map(({ id, label, icon: Icon }) => {
                      const active = paymentMethod === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPaymentMethod(id)}
                          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                            active
                              ? "border-[#D96B43] bg-[#FCE7DC]/40 text-[#18222B]"
                              : "border-[#E2DBD0] bg-white text-[#5A6872] hover:bg-[#FAF8F4]"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 text-[#D96B43]" />
                          {id}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F5] p-4">
                  <p className="text-xs font-semibold text-[#18222B]">
                    Simulate Gateway Outcome
                  </p>

                  <button
                    type="button"
                    disabled={Boolean(processingOutcome)}
                    onClick={() => handleComplete("success")}
                    className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-95 disabled:opacity-60"
                    style={{ backgroundColor: "var(--brand-secondary)" }}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {processingOutcome === "success"
                      ? "Processing Payment..."
                      : `Pay ₹${transaction?.amount ?? 0} (Simulate Success)`}
                  </button>

                  <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                    <select
                      value={failureReason}
                      onChange={(e) => setFailureReason(e.target.value)}
                      aria-label="Failure reason"
                      className="flex-1 rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
                    >
                      {FAILURE_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {reason}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={Boolean(processingOutcome)}
                      onClick={() => handleComplete("failure")}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-xs font-bold text-[#B91C1C] transition hover:bg-[#FEE2E2] disabled:opacity-60"
                    >
                      <XCircle className="h-4 w-4" />
                      {processingOutcome === "failure"
                        ? "Recording Failure..."
                        : "Simulate Failure"}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={Boolean(processingOutcome)}
                  onClick={() =>
                    handleComplete("failure", "Payment cancelled by user")
                  }
                  className="w-full rounded-xl border border-[#E2DBD0] px-4 py-2 text-xs font-semibold text-[#5A6872] hover:bg-[#FAF8F4] disabled:opacity-60"
                >
                  Cancel & Return to Maintenance Dues
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
