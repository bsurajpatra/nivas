/**
 * Shared notice attachment renderer supporting uploaded images (JPEG/PNG/WebP)
 * and PDF circulars via env.apiBaseUrl.
 */
import { ExternalLink, FileText } from "lucide-react";
import { env } from "../config/env";

export function isPdfAttachment(notice) {
  if (!notice?.attachmentUrl) return false;
  return (
    notice.attachmentMimeType === "application/pdf" ||
    String(notice.attachmentUrl).toLowerCase().endsWith(".pdf")
  );
}

export default function NoticeAttachment({ notice }) {
  if (!notice?.attachmentUrl) return null;

  const fileUrl = `${env.apiBaseUrl}${notice.attachmentUrl}`;
  const isPdf = isPdfAttachment(notice);
  const label = notice.attachmentName || (isPdf ? "Notice PDF" : "Notice Image");

  return (
    <div className="mt-4 space-y-2 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
          <FileText className="h-3.5 w-3.5 text-[#D96B43]" />
          {isPdf ? "Attached PDF" : "Attached Image"}
          {notice.attachmentName ? ` • ${notice.attachmentName}` : ""}
        </span>
        <a
          href={fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A4C] hover:underline"
        >
          <span>{isPdf ? "Open / Download PDF" : "Open Full Image"}</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {isPdf ? (
        <iframe
          src={fileUrl}
          title={label}
          className="h-72 w-full rounded-lg border border-[#E2DBD0] bg-white"
        />
      ) : (
        <img
          src={fileUrl}
          alt={label}
          className="max-h-80 w-full rounded-lg border border-[#E2DBD0] bg-white object-contain"
        />
      )}
    </div>
  );
}
