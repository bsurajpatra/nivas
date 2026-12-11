/**
 * Shared tabular maintenance ticket list used across Resident, Technician, and
 * Admin portals. Handles server-paginated infinite scroll (DottedLoader),
 * Ticket ID formatting (#XXXXXX), Details modal trigger, Status pill, and
 * role-specific action controls via renderActions.
 */
import { useState } from "react";
import { Eye } from "lucide-react";
import DottedLoader from "./DottedLoader";
import StatusBadge from "./StatusBadge";
import TicketDetailsModal from "./TicketDetailsModal";

export default function TicketTable({
  tickets = [],
  showFlat = false,
  isInitialLoading = false,
  isLoadingMore = false,
  hasMore = false,
  sentinelRef = null,
  emptyMessage = "No tickets available.",
  loadingLabel = "Loading maintenance tickets...",
  onInspectTimeline,
  renderActions,
}) {
  const [previewTicket, setPreviewTicket] = useState(null);

  return (
    <>
      {isInitialLoading && tickets.length === 0 ? (
        <DottedLoader label={loadingLabel} />
      ) : tickets.length === 0 ? (
        <p className="text-sm text-[#5A6872]">{emptyMessage}</p>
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
                {tickets.map((ticket) => (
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
                    {showFlat && (
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#18222B]">
                        {ticket.flatId?.flatNumber || "Society"}
                      </td>
                    )}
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
                        {onInspectTimeline && (
                          <button
                            type="button"
                            onClick={() => onInspectTimeline(ticket)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#1E3A4C] transition hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A4C]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View Timeline</span>
                          </button>
                        )}
                        {renderActions?.(ticket)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(hasMore || isLoadingMore) && sentinelRef && (
            <div ref={sentinelRef}>
              <DottedLoader />
            </div>
          )}
        </>
      )}

      <TicketDetailsModal
        ticket={previewTicket}
        onClose={() => setPreviewTicket(null)}
      />
    </>
  );
}
