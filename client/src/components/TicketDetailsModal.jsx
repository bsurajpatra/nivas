/**
 * Shared accessible modal displaying a maintenance ticket's full description
 * alongside its reported issue photo and resolution photo (when uploaded).
 */
import { useEffect } from "react";
import { X } from "lucide-react";
import { env } from "../config/env";

export default function TicketDetailsModal({ ticket, onClose }) {
  useEffect(() => {
    if (!ticket) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [ticket, onClose]);

  if (!ticket) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-details-modal-title"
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
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3
              id="ticket-details-modal-title"
              className="text-base font-bold text-[#18222B]"
            >
              {ticket.title}
            </h3>
            <p className="text-xs text-[#5A6872]">
              {ticket._id
                ? `#${String(ticket._id).slice(-6).toUpperCase()} • `
                : ""}
              {ticket.flatId?.flatNumber
                ? `Flat ${ticket.flatId.flatNumber} • `
                : "Society / Common Area • "}
              {ticket.category}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket details"
            className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
            Description
          </p>
          <p className="whitespace-pre-wrap text-sm text-[#18222B]">
            {ticket.description || "No description provided."}
          </p>
        </div>

        {ticket.issueImageUrl || ticket.resolvedImageUrl ? (
          <div
            className={`grid gap-4 ${
              ticket.issueImageUrl && ticket.resolvedImageUrl
                ? "sm:grid-cols-2"
                : ""
            }`}
          >
            {ticket.issueImageUrl && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Reported Issue Photo
                </p>
                <img
                  src={`${env.apiBaseUrl}${ticket.issueImageUrl}`}
                  alt={`Issue for ${ticket.title}`}
                  className="max-h-[65vh] w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] object-contain"
                />
              </div>
            )}

            {ticket.resolvedImageUrl && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#15803D]">
                  Resolution Photo
                </p>
                <img
                  src={`${env.apiBaseUrl}${ticket.resolvedImageUrl}`}
                  alt={`Resolution for ${ticket.title}`}
                  className="max-h-[65vh] w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] object-contain"
                />
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-[#5A6872]">
            No photos uploaded for this ticket.
          </p>
        )}
      </div>
    </div>
  );
}
