/**
 * Tabular society Notices feed shared across Resident, Technician, and Guard views.
 * Uses server-side pagination + search via useServerFeed with infinite-scroll
 * DottedLoader and persistent Mark-as-Read updates.
 */
import { useEffect, useState } from "react";
import { Bell, Check, CheckCheck, Eye, Paperclip, Pin, X } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import { useServerFeed } from "../hooks/useServerFeed";
import DottedLoader from "./DottedLoader";
import FeedbackBanner from "./FeedbackBanner";
import NoticeAttachment, { isPdfAttachment } from "./NoticeAttachment";
import SearchBar from "./SearchBar";
import StatusBadge from "./StatusBadge";

const AUDIENCE_LABELS = {
  all_society: "All Society",
  all_residents: "All Residents",
  residents_and_staff: "Residents & Staff",
  admins_only: "Admins Only",
};

export default function NoticeFeed({ onUnreadCountChange }) {
  const { user } = useAuth();
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [markingId, setMarkingId] = useState(null);
  const [feedback, setFeedback, clearFeedback] = useAutoDismissMessage(5000);

  const {
    items: notices,
    setItems: setNotices,
    counts,
    setCounts,
    isInitialLoading,
    isLoadingMore,
    hasMore,
    hasActiveSearch,
    sentinelRef,
  } = useServerFeed({
    endpoint: "/notices",
    itemsKey: "notices",
    search: searchQuery,
    pageSize: 5,
    errorMessage: "Unable to load notices.",
    onError: (message) => setFeedback({ type: "error", message }),
    onCountsChange: (nextCounts) => {
      if (typeof nextCounts?.unreadCount === "number") {
        onUnreadCountChange?.(nextCounts.unreadCount);
      }
    },
  });

  // Close the notice detail modal on Escape key press.
  useEffect(() => {
    if (!selectedNotice) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setSelectedNotice(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedNotice]);

  const checkIsRead = (notice) => {
    if (typeof notice?.isRead === "boolean") return notice.isRead;
    return (
      Array.isArray(notice?.readBy) &&
      notice.readBy.some((uid) => String(uid) === String(user?.id))
    );
  };

  const unreadCount =
    typeof counts?.unreadCount === "number"
      ? counts.unreadCount
      : notices.filter((notice) => !checkIsRead(notice)).length;

  const handleMarkAsRead = async (notice) => {
    clearFeedback();
    const wasUnread = !checkIsRead(notice);
    try {
      setMarkingId(notice._id);
      const { data } = await apiClient.patch(`/notices/${notice._id}/read`);
      const updated = data?.notice || { ...notice, isRead: true };
      setNotices((prev) =>
        prev.map((item) => (item._id === updated._id ? updated : item))
      );
      if (wasUnread) {
        const nextUnread = Math.max(0, unreadCount - 1);
        setCounts((prev) => ({ ...prev, unreadCount: nextUnread }));
        onUnreadCountChange?.(nextUnread);
      }
      if (selectedNotice?._id === notice._id) {
        setSelectedNotice(updated);
      }
      setFeedback({ type: "success", message: "Notice marked as read." });
    } catch (err) {
      setFeedback({
        type: "error",
        message: extractErrorMessage(err, "Unable to mark notice as read."),
      });
    } finally {
      setMarkingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#18222B]">
          <Bell className="h-4 w-4 text-[#D96B43]" />
          <span>
            {unreadCount > 0
              ? `Society Notices (${unreadCount} unread)`
              : "Society Notices"}
          </span>
        </h2>
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search notices, category, details..."
          ariaLabel="Search notices"
        />
      </div>

      <FeedbackBanner
        floating
        feedback={feedback}
        onDismiss={clearFeedback}
      />

      {isInitialLoading && notices.length === 0 ? (
        <DottedLoader label="Loading notices..." />
      ) : notices.length === 0 ? (
        <p className="text-sm text-[#5A6872]">
          {hasActiveSearch
            ? "No notices match your search."
            : "No published notices available right now."}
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
                    Audience
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]"
                  >
                    Posted
                  </th>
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
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DBD0] bg-white">
                {notices.map((notice) => {
                  const isRead = checkIsRead(notice);
                  return (
                    <tr
                      key={notice._id}
                      className={`transition hover:bg-[#FAF8F4]/75 ${isRead ? "opacity-85" : ""
                        }`}
                    >
                      <td className="px-4 py-3 font-semibold text-[#18222B]">
                        <div className="flex items-center gap-2">
                          {notice.pinned && (
                            <Pin
                              className="h-3.5 w-3.5 shrink-0 text-[#D96B43]"
                              aria-label="Pinned notice"
                            />
                          )}
                          <span>{notice.title}</span>
                          {notice.attachmentUrl && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F1ECE4] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#1E3A4C]">
                              <Paperclip className="h-3 w-3" />
                              {isPdfAttachment(notice) ? "PDF" : "Image"}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge status={notice.category || "General"} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#1E3A4C]">
                        {AUDIENCE_LABELS[notice.audienceVisibility] ||
                          notice.audienceVisibility ||
                          "All Society"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5A6872]">
                        {notice.createdAt
                          ? new Date(notice.createdAt).toLocaleDateString()
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                          style={{
                            backgroundColor: isRead
                              ? "var(--status-success-bg)"
                              : "var(--status-warn-bg)",
                            color: isRead
                              ? "var(--status-success-fg)"
                              : "var(--status-warn-fg)",
                          }}
                        >
                          {isRead ? "Read" : "Unread"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedNotice(notice)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A4C]"
                            style={{ backgroundColor: "var(--brand-secondary)" }}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>

                          {isRead ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold text-[#5A6872]">
                              <CheckCheck className="h-3.5 w-3.5 text-[#15803D]" />
                              <span>Read</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={markingId === notice._id}
                              onClick={() => handleMarkAsRead(notice)}
                              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
                              style={{ backgroundColor: "var(--brand-primary)" }}
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>
                                {markingId === notice._id
                                  ? "Saving..."
                                  : "Mark as Read"}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Notice Detail Modal */}
      {selectedNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notice-detail-title"
          onClick={() => setSelectedNotice(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-6 shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  {selectedNotice.pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE7DC] px-2.5 py-0.5 text-xs font-semibold text-[#C25A34]">
                      <Pin className="h-3 w-3" />
                      Pinned
                    </span>
                  )}
                  <StatusBadge status={selectedNotice.category || "General"} />
                  <span className="rounded-full bg-[#F1ECE4] px-2.5 py-0.5 text-xs font-semibold text-[#1E3A4C]">
                    {AUDIENCE_LABELS[selectedNotice.audienceVisibility] ||
                      selectedNotice.audienceVisibility ||
                      "All Society"}
                  </span>
                </div>
                <h3
                  id="notice-detail-title"
                  className="text-lg font-bold text-[#18222B]"
                >
                  {selectedNotice.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                aria-label="Close notice details"
                className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 text-sm leading-relaxed text-[#18222B] whitespace-pre-wrap">
              {selectedNotice.body}
            </div>

            <NoticeAttachment notice={selectedNotice} />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5A6872]">
              <div>
                {selectedNotice.createdBy?.name && (
                  <span>By {selectedNotice.createdBy.name}</span>
                )}
                {selectedNotice.createdBy?.name && selectedNotice.createdAt && " • "}
                {selectedNotice.createdAt && (
                  <span>
                    Posted {new Date(selectedNotice.createdAt).toLocaleString()}
                  </span>
                )}
              </div>

              {!checkIsRead(selectedNotice) && (
                <button
                  type="button"
                  disabled={markingId === selectedNotice._id}
                  onClick={() => handleMarkAsRead(selectedNotice)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-95 disabled:opacity-60"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {markingId === selectedNotice._id
                      ? "Saving..."
                      : "Mark as Read"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
