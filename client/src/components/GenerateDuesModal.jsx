/**
 * Admin modal for generating monthly maintenance dues for all active flats,
 * occupied flats only, or a specific block, with optional email dispatch.
 */
import { useEffect, useMemo, useState } from "react";
import { Receipt, X } from "lucide-react";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import FeedbackBanner from "./FeedbackBanner";

export default function GenerateDuesModal({
  isOpen,
  flats = [],
  defaultAmount = 3500,
  onClose,
  onGenerate,
}) {
  const [billingMonth, setBillingMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [amount, setAmount] = useState(String(defaultAmount));
  const [targetScope, setTargetScope] = useState("all_active");
  const [block, setBlock] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorFeedback, setErrorFeedback, clearErrorFeedback] =
    useAutoDismissMessage(5000);

  const activeFlats = useMemo(
    () => flats.filter((f) => f.isActive !== false),
    [flats]
  );

  const blocks = useMemo(() => {
    return [...new Set(activeFlats.map((f) => f.block).filter(Boolean))].sort();
  }, [activeFlats]);

  useEffect(() => {
    if (!isOpen) return undefined;
    clearErrorFeedback();
    setBillingMonth(new Date().toISOString().slice(0, 7));
    setAmount(String(defaultAmount ?? 3500));
    setTargetScope("all_active");
    setBlock(blocks[0] || "");

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, blocks, defaultAmount, onClose, clearErrorFeedback]);

  const targetedCount = useMemo(() => {
    if (targetScope === "occupied_only") {
      return activeFlats.filter((f) => f.occupancyStatus !== "Vacant").length;
    }
    if (targetScope === "block") {
      return activeFlats.filter((f) => f.block === block).length;
    }
    return activeFlats.length;
  }, [activeFlats, targetScope, block]);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();

    const numericAmount = Number(amount);
    if (!billingMonth || !/^\d{4}-\d{2}$/.test(billingMonth)) {
      setErrorFeedback({
        type: "error",
        message: "Select a valid billing month.",
      });
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setErrorFeedback({
        type: "error",
        message: "Enter a valid non-negative due amount.",
      });
      return;
    }
    if (targetScope === "block" && !block) {
      setErrorFeedback({
        type: "error",
        message: "Select a block to generate dues.",
      });
      return;
    }

    try {
      setSubmitting(true);
      await onGenerate({
        billingMonth,
        amount: numericAmount,
        targetScope,
        ...(targetScope === "block" ? { block } : {}),
      });
      onClose?.();
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to generate monthly dues."),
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
      aria-labelledby="generate-dues-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3
            id="generate-dues-title"
            className="flex items-center gap-2 text-lg font-bold text-[#18222B]"
          >
            <Receipt className="h-5 w-5 text-[#D96B43]" />
            Generate Monthly Dues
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

        <FeedbackBanner
          feedback={errorFeedback}
          onDismiss={clearErrorFeedback}
          className="mb-4"
        />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Billing Month
              </label>
              <input
                type="month"
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Amount (₹)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="3500"
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
              Target Units
            </label>
            <select
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value)}
              className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
            >
              <option value="all_active">All Active Flats</option>
              <option value="occupied_only">
                Occupied Flats Only (Skip Vacant)
              </option>
              <option value="block">Specific Block</option>
            </select>
          </div>

          {targetScope === "block" && (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Select Block
              </label>
              <select
                value={block}
                onChange={(e) => setBlock(e.target.value)}
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              >
                {blocks.length === 0 ? (
                  <option value="">No active blocks available</option>
                ) : (
                  blocks.map((blockCode) => (
                    <option key={blockCode} value={blockCode}>
                      Block {blockCode}
                    </option>
                  ))
                )}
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
              disabled={submitting || targetedCount === 0}
              className="rounded-xl px-5 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              {submitting ? "Generating..." : "Generate Dues"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
