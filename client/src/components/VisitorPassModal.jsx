/**
 * Modal for residents and admins to generate a 6-digit visitor gate pass (24-hour
 * default validity) with Escape/backdrop dismissal and 5-second inline error feedback.
 */
import { useEffect, useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import FeedbackBanner from "./FeedbackBanner";

export const VISITOR_TYPES = ["Guest", "Delivery", "Cab", "Service", "Other"];

export default function VisitorPassModal({
  isOpen,
  isAdmin = false,
  flats = [],
  onClose,
  onSubmit,
}) {
  const [visitorName, setVisitorName] = useState("");
  const [visitorType, setVisitorType] = useState(VISITOR_TYPES[0]);
  const [flatId, setFlatId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorFeedback, setErrorFeedback, clearErrorFeedback] =
    useAutoDismissMessage(5000);

  useEffect(() => {
    if (!isOpen) return undefined;
    setVisitorName("");
    setVisitorType(VISITOR_TYPES[0]);
    setFlatId("");
    clearErrorFeedback();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, clearErrorFeedback]);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();
    if (!visitorName.trim()) {
      setErrorFeedback({
        type: "error",
        message: "Visitor name is required.",
      });
      return;
    }

    try {
      setSubmitting(true);
      await onSubmit({
        visitorName: visitorName.trim(),
        visitorType,
        ...(isAdmin && flatId ? { flatId } : {}),
      });
      setVisitorName("");
      setVisitorType(VISITOR_TYPES[0]);
      setFlatId("");
      onClose?.();
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to create visitor pass."),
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
      aria-labelledby="visitor-pass-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3
            id="visitor-pass-modal-title"
            className="flex items-center gap-2 text-lg font-bold text-[#18222B]"
          >
            <ShieldCheck className="h-5 w-5 text-[#D96B43]" />
            Create Visitor Pass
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
              Visitor Name
            </label>
            <input
              type="text"
              value={visitorName}
              onChange={(e) => setVisitorName(e.target.value)}
              placeholder="e.g., Rohan Verma"
              className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
              Visitor Type
            </label>
            <select
              value={visitorType}
              onChange={(e) => setVisitorType(e.target.value)}
              className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
            >
              {VISITOR_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          {isAdmin && (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Location / Flat
              </label>
              <select
                value={flatId}
                onChange={(e) => setFlatId(e.target.value)}
                aria-label="Location or Flat"
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
              >
                <option value="">Society / Admin Office (My Visitor)</option>
                {flats.map((flat) => (
                  <option key={flat._id} value={flat._id}>
                    Block {flat.block} • Flat {flat.flatNumber}
                  </option>
                ))}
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
              className="rounded-xl px-5 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              {submitting ? "Generating..." : "Generate 6-Digit Pass"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
