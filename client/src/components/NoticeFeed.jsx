/**
 * Shared read-only society Notices feed used by Resident, Technician, and Guard views.
 * Renders pinned indicators, category pills, audience scope badges, and author/timestamps.
 */
import { Bell, Pin } from "lucide-react";
import StatusBadge from "./StatusBadge";

const AUDIENCE_LABELS = {
  all_society: "All Society",
  all_residents: "All Residents",
  residents_and_staff: "Residents & Staff",
  admins_only: "Admins Only",
};

export default function NoticeFeed({
  notices = [],
  subtitle = "Published society announcements",
}) {
  return (
    <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#18222B]">
          <Bell className="h-4 w-4 text-[#D96B43]" />
          Society Notices
        </h2>
        <span className="text-xs font-medium text-[#5A6872]">{subtitle}</span>
      </div>

      {notices.length === 0 ? (
        <p className="text-sm text-[#5A6872]">
          No published notices available right now.
        </p>
      ) : (
        <div className="space-y-3">
          {notices.map((notice) => (
            <article
              key={notice._id}
              className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#18222B]">
                  {notice.pinned && (
                    <Pin className="h-3.5 w-3.5 text-[#D96B43]" />
                  )}
                  {notice.title}
                </h3>
                <div className="flex items-center gap-2">
                  {notice.audienceVisibility && (
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1E3A4C]">
                      {AUDIENCE_LABELS[notice.audienceVisibility] ||
                        notice.audienceVisibility}
                    </span>
                  )}
                  {notice.category && <StatusBadge status={notice.category} />}
                </div>
              </div>
              <p className="mt-2 text-sm text-[#5A6872]">{notice.body}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#5A6872]">
                {notice.createdBy?.name && (
                  <span>By {notice.createdBy.name}</span>
                )}
                {notice.createdAt && (
                  <span>
                    • Posted {new Date(notice.createdAt).toLocaleString()}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
