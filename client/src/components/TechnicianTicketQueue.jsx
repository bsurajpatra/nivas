/**
 * Tabular technician maintenance queue & repair history component rendered inside
 * TechnicianDashboard. Owns Assigned -> In Progress -> Resolved workflow actions,
 * a dedicated Complete Fix modal for resolution notes/photos, and timeline inspection.
 */
import { useEffect, useState } from "react";
import { CheckCircle2, Eye, Play, Upload, Wrench, X } from "lucide-react";
import apiClient from "../api/client";
import { env } from "../config/env";
import { extractErrorMessage } from "../hooks/useAutoDismissMessage";
import { useServerFeed } from "../hooks/useServerFeed";
import DottedLoader from "./DottedLoader";
import SearchBar from "./SearchBar";
import StatusBadge from "./StatusBadge";
import TicketModal from "./TicketModal";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function TechnicianTicketQueue({
  mode = "queue",
  onActiveCountChange,
  onFeedback,
  onClearFeedback,
}) {
  const normalizedMode = mode === "queue" ? "queue" : "history";
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [previewTicket, setPreviewTicket] = useState(null);
  const [resolvingTicket, setResolvingTicket] = useState(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [resolvedImage, setResolvedImage] = useState(null);
  const [submittingFix, setSubmittingFix] = useState(false);
  const [searchByMode, setSearchByMode] = useState({ queue: "", history: "" });

  const activeSearch = searchByMode[normalizedMode] || "";
  const setActiveSearch = (value) =>
    setSearchByMode((prev) => ({ ...prev, [normalizedMode]: value }));

  const {
    items: displayedTickets,
    counts,
    isInitialLoading,
    isLoadingMore,
    hasMore,
    hasActiveSearch,
    sentinelRef,
    refresh,
  } = useServerFeed({
    endpoint: "/tickets",
    itemsKey: "tickets",
    search: activeSearch,
    extraParams: { scope: normalizedMode },
    pageSize: 5,
    errorMessage: "Unable to load assigned tickets.",
    onError: (message) => onFeedback?.({ type: "error", message }),
    onCountsChange: (nextCounts) => {
      if (typeof nextCounts?.activeCount === "number") {
        onActiveCountChange?.(nextCounts.activeCount);
      }
    },
  });

  const activeQueueCount =
    typeof counts?.activeCount === "number"
      ? counts.activeCount
      : displayedTickets.length;
  const headingLabel =
    normalizedMode === "queue"
      ? `Active Queue (${activeQueueCount})`
      : "Completed History";

  // Close the Complete Fix or Image Preview modal on Escape key press.
  useEffect(() => {
    if (!resolvingTicket && !previewTicket) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (previewTicket) {
        setPreviewTicket(null);
        return;
      }
      setResolvingTicket(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [resolvingTicket, previewTicket]);

  const openResolveModal = (ticket) => {
    setResolvingTicket(ticket);
    setResolutionNote("");
    setResolvedImage(null);
  };

  const handleStartWork = async (ticketId) => {
    onClearFeedback?.();
    try {
      await apiClient.patch(`/tickets/${ticketId}/status`, {
        status: "In Progress",
        note: "Technician started repair work",
      });
      onFeedback?.({
        type: "success",
        message: "Ticket moved to In Progress.",
      });
      refresh();
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Could not start ticket."),
      });
    }
  };

  const handleResolvedImageChange = (event) => {
    const file = event.target.files?.[0];
    onClearFeedback?.();
    if (!file) {
      setResolvedImage(null);
      return;
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      onFeedback?.({
        type: "error",
        message: "Only JPEG, PNG, or WebP images are allowed.",
      });
      event.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      onFeedback?.({
        type: "error",
        message: "Completion photo must be 5 MB or smaller.",
      });
      event.target.value = "";
      return;
    }
    setResolvedImage(file);
  };

  const handleCompleteFixSubmit = async (event) => {
    event.preventDefault();
    if (!resolvingTicket) return;
    onClearFeedback?.();

    const formData = new FormData();
    formData.append("status", "Resolved");
    if (resolutionNote.trim()) {
      formData.append("note", resolutionNote.trim());
    }
    if (resolvedImage) {
      formData.append("resolvedImage", resolvedImage);
    }

    try {
      setSubmittingFix(true);
      await apiClient.patch(`/tickets/${resolvingTicket._id}/status`, formData);
      setResolvingTicket(null);
      setResolutionNote("");
      setResolvedImage(null);
      onFeedback?.({
        type: "success",
        message: "Ticket marked as Resolved.",
      });
      refresh();
    } catch (err) {
      onFeedback?.({
        type: "error",
        message: extractErrorMessage(err, "Could not complete fix."),
      });
    } finally {
      setSubmittingFix(false);
    }
  };

  return (
    <>
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#18222B]">
            {normalizedMode === "queue" ? (
              <Wrench className="h-4 w-4 text-[#D96B43]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-[#D96B43]" />
            )}
            {headingLabel}
          </h2>
          <SearchBar
            value={activeSearch}
            onChange={setActiveSearch}
            placeholder={
              normalizedMode === "queue"
                ? "Search ID, active queue, flat, status..."
                : "Search ID, completed history, flat, status..."
            }
            ariaLabel={
              normalizedMode === "queue"
                ? "Search active ticket queue"
                : "Search completed ticket history"
            }
          />
        </div>

        {isInitialLoading && displayedTickets.length === 0 ? (
          <DottedLoader label="Loading tickets..." />
        ) : displayedTickets.length === 0 ? (
          <p className="text-sm text-[#5A6872]">
            {hasActiveSearch
              ? "No tickets match your search."
              : normalizedMode === "queue"
                ? "No active tickets currently assigned to you."
                : "No completed repairs recorded yet."}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-[#E2DBD0]">
            <table className="min-w-full divide-y divide-[#E2DBD0] text-left text-sm">
              <thead className="bg-[#FAF8F4]">
                <tr>
                  <th
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                  >
                    Ticket ID
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                  >
                    Title
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                  >
                    Category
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
                    Details
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                  >
                    Updated
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DBD0] bg-white">
                {displayedTickets.map((ticket) => (
                  <tr
                    key={ticket._id}
                    className="transition hover:bg-[#FAF8F4]/75"
                  >
                    <td
                      className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-[#1E3A4C]"
                      title={ticket._id}
                    >
                      {ticket._id
                        ? `#${String(ticket._id).slice(-6).toUpperCase()}`
                        : "—"}
                    </td>
                    <td className="max-w-xs px-4 py-3 font-semibold text-[#18222B]">
                      {ticket.title}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#5A6872]">
                      {ticket.category}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#18222B]">
                      {ticket.flatId?.flatNumber || "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {ticket.description ||
                      ticket.issueImageUrl ||
                      ticket.resolvedImageUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewTicket(ticket)}
                          aria-label={`View description and images for ${ticket.title}`}
                          title="View description & images"
                          className="inline-flex items-center justify-center rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] p-2 text-[#1E3A4C] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="text-xs text-[#5A6872]">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                      {ticket.updatedAt || ticket.createdAt
                        ? new Date(
                            ticket.updatedAt || ticket.createdAt
                          ).toLocaleString()
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTicket(ticket)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#1E3A4C] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A4C]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View Timeline</span>
                        </button>

                        {ticket.status === "Assigned" && (
                          <button
                            type="button"
                            onClick={() => handleStartWork(ticket._id)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
                            style={{ backgroundColor: "var(--brand-primary)" }}
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Start Work</span>
                          </button>
                        )}

                        {ticket.status === "In Progress" && (
                          <button
                            type="button"
                            onClick={() => openResolveModal(ticket)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A4C]"
                            style={{ backgroundColor: "var(--brand-secondary)" }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Complete Fix</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(hasMore || isLoadingMore) && (
            <div ref={sentinelRef}>
              <DottedLoader />
            </div>
          )}
        </>
        )}
      </section>

      {/* Complete Fix Modal for In Progress tickets */}
      {resolvingTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="complete-fix-title"
          onClick={() => setResolvingTicket(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border p-6 shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3
                  id="complete-fix-title"
                  className="text-lg font-bold text-[#18222B]"
                >
                  Complete Fix
                </h3>
                <p className="text-xs text-[#5A6872]">
                  {resolvingTicket.title} • Flat{" "}
                  {resolvingTicket.flatId?.flatNumber || "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResolvingTicket(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCompleteFixSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Resolution Note
                </label>
                <textarea
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Describe the completed repair..."
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Completion Photo (optional, JPEG/PNG/WebP up to 5 MB)
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3 text-sm text-[#5A6872] hover:border-[#D96B43]">
                  <Upload className="h-4 w-4 text-[#D96B43]" />
                  <span>
                    {resolvedImage
                      ? resolvedImage.name
                      : "Attach completion photo..."}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleResolvedImageChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResolvingTicket(null)}
                  className="rounded-xl border border-[#E2DBD0] px-4 py-2 text-sm font-semibold text-[#5A6872] hover:bg-[#F1ECE4]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingFix}
                  className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:opacity-60"
                  style={{ backgroundColor: "var(--brand-secondary)" }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{submittingFix ? "Saving..." : "Submit Fix"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <TicketModal
        isOpen={Boolean(selectedTicket)}
        mode="inspect"
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
      />

      {/* Ticket Description & Images Modal */}
      {previewTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ticket-image-preview-title"
          onClick={() => setPreviewTicket(null)}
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
                  id="ticket-image-preview-title"
                  className="text-base font-bold text-[#18222B]"
                >
                  {previewTicket.title}
                </h3>
                <p className="text-xs text-[#5A6872]">
                  {previewTicket._id
                    ? `#${String(previewTicket._id).slice(-6).toUpperCase()} • `
                    : ""}
                  Flat {previewTicket.flatId?.flatNumber || "—"} •{" "}
                  {previewTicket.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTicket(null)}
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
                {previewTicket.description || "No description provided."}
              </p>
            </div>

            {previewTicket.issueImageUrl || previewTicket.resolvedImageUrl ? (
              <div
                className={`grid gap-4 ${
                  previewTicket.issueImageUrl && previewTicket.resolvedImageUrl
                    ? "sm:grid-cols-2"
                    : ""
                }`}
              >
                {previewTicket.issueImageUrl && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                      Reported Issue Photo
                    </p>
                    <img
                      src={`${env.apiBaseUrl}${previewTicket.issueImageUrl}`}
                      alt={`Issue for ${previewTicket.title}`}
                      className="max-h-[65vh] w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] object-contain"
                    />
                  </div>
                )}

                {previewTicket.resolvedImageUrl && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#15803D]">
                      Resolution Photo
                    </p>
                    <img
                      src={`${env.apiBaseUrl}${previewTicket.resolvedImageUrl}`}
                      alt={`Resolution for ${previewTicket.title}`}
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
      )}
    </>
  );
}
