/**
 * Modal supporting two modes:
 * 1) Create Ticket: submits title, category, description, and optional issueImage upload.
 * 2) Inspect Ticket: displays status timeline, technician note, and optional Verify Fix action.
 */
import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Upload,
  X,
} from "lucide-react";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import FeedbackBanner from "./FeedbackBanner";
import StatusBadge from "./StatusBadge";

const CATEGORIES = [
  "Plumbing",
  "Electrical",
  "Carpentry",
  "Common Area",
  "Other",
];
const TICKET_WORKFLOW_STAGES = [
  { status: "Open", actorHint: "Resident" },
  { status: "Assigned", actorHint: "Admin" },
  { status: "In Progress", actorHint: "Technician" },
  { status: "Resolved", actorHint: "Technician" },
  { status: "Verified", actorHint: "Resident" },
];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function TicketModal({
  isOpen,
  mode = "create",
  ticket = null,
  isAdmin = false,
  flats = [],
  technicians = [],
  onClose,
  onSubmitCreate,
  onVerifyFix,
}) {
  const defaultCategory = isAdmin ? "Common Area" : CATEGORIES[0];
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(defaultCategory);
  const [description, setDescription] = useState("");
  const [flatId, setFlatId] = useState("");
  const [technicianId, setTechnicianId] = useState("");
  const [issueImage, setIssueImage] = useState(null);
  const [errorFeedback, setErrorFeedback, clearErrorFeedback] =
    useAutoDismissMessage(5000);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && mode === "create") {
      setTitle("");
      setCategory(isAdmin ? "Common Area" : CATEGORIES[0]);
      setDescription("");
      setFlatId("");
      setTechnicianId("");
      setIssueImage(null);
      clearErrorFeedback();
    }
  }, [isOpen, mode, isAdmin, clearErrorFeedback]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    clearErrorFeedback();
    if (!file) {
      setIssueImage(null);
      return;
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setErrorFeedback({
        type: "error",
        message: "Only JPEG, PNG, or WebP images are allowed.",
      });
      event.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorFeedback({
        type: "error",
        message: "Image must be 5 MB or smaller.",
      });
      event.target.value = "";
      return;
    }
    setIssueImage(file);
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();
    if (!title.trim() || !description.trim()) {
      setErrorFeedback({
        type: "error",
        message: "Title and description are required.",
      });
      return;
    }

    const formData = new FormData();
    formData.append("title", title.trim());
    formData.append("category", category);
    formData.append("description", description.trim());
    if (isAdmin) {
      if (flatId) {
        formData.append("flatId", flatId);
      }
      if (technicianId) {
        formData.append("technicianId", technicianId);
      }
    }
    if (issueImage) {
      formData.append("issueImage", issueImage);
    }

    try {
      setSubmitting(true);
      await onSubmitCreate(formData);
      setTitle("");
      setDescription("");
      setFlatId("");
      setTechnicianId("");
      setIssueImage(null);
      onClose();
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to submit ticket."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Build chronological timeline entries from backend timeline array or timestamp fallbacks.
  const timelineEntries =
    Array.isArray(ticket?.timeline) && ticket.timeline.length > 0
      ? ticket.timeline
      : ticket
        ? [
            {
              status: ticket.status,
              note: "Current ticket status",
              timestamp: ticket.updatedAt || ticket.createdAt,
            },
          ]
        : [];

  const resolvedNote =
    ticket?.resolutionNote ||
    timelineEntries.find((entry) => entry.status === "Resolved")?.note ||
    "";

  const currentStageIndex = TICKET_WORKFLOW_STAGES.findIndex(
    (stage) => stage.status === ticket?.status
  );

  // Build ordered workflow stages enriched with recorded timeline timestamps and notes.
  const flowchartStages = TICKET_WORKFLOW_STAGES.map((stage, idx) => {
    const stageEntries = timelineEntries.filter(
      (entry) => entry.status === stage.status
    );
    const latestEntry = stageEntries[stageEntries.length - 1] || null;
    const isFinalVerified = ticket?.status === "Verified";
    const isCompleted =
      currentStageIndex >= 0 &&
      (idx < currentStageIndex || (isFinalVerified && idx === currentStageIndex));
    const isCurrent =
      currentStageIndex >= 0 && idx === currentStageIndex && !isFinalVerified;

    return {
      ...stage,
      entries: stageEntries,
      latestEntry,
      state: isCompleted ? "completed" : isCurrent ? "current" : "pending",
    };
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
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
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#18222B]">
            {mode === "create" ? "Raise Maintenance Ticket" : ticket?.title || "Ticket Details"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#5A6872] hover:bg-[#F1ECE4]"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === "create" ? (
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <FeedbackBanner
              feedback={errorFeedback}
              onDismiss={clearErrorFeedback}
            />

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Kitchen sink pipe leak"
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            {isAdmin && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                    <option value="">Society / Common Area</option>
                    {flats.map((flat) => (
                      <option key={flat._id} value={flat._id}>
                        Block {flat.block} • Flat {flat.flatNumber}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                    Assign Technician (optional)
                  </label>
                  <select
                    value={technicianId}
                    onChange={(e) => setTechnicianId(e.target.value)}
                    aria-label="Assign Technician"
                    className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                  >
                    <option value="">Leave Unassigned (Open)</option>
                    {technicians.map((tech) => (
                      <option key={tech._id} value={tech._id}>
                        {tech.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isAdmin
                    ? "Describe the society or maintenance issue..."
                    : "Describe the issue and flat access details..."
                }
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Issue Photo (optional, JPEG/PNG/WebP up to 5 MB)
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#E2DBD0] bg-[#FAF8F4] px-4 py-3 text-sm text-[#5A6872] hover:border-[#D96B43]">
                <Upload className="h-4 w-4 text-[#D96B43]" />
                <span>{issueImage ? issueImage.name : "Choose issue image..."}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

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
                className="rounded-xl px-5 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                {submitting ? "Submitting..." : "Submit Ticket"}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={ticket?.status} />
              {ticket?.category && (
                <span className="rounded-full bg-[#F1ECE4] px-2.5 py-0.5 text-xs font-medium text-[#5A6872]">
                  {ticket.category}
                </span>
              )}
            </div>

            <p className="text-sm text-[#18222B]">{ticket?.description}</p>

            {resolvedNote && (
              <div className="rounded-xl bg-[#FAF8F4] p-3 text-sm text-[#18222B]">
                <span className="font-semibold">Technician Note: </span>
                {resolvedNote}
              </div>
            )}

            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Status Workflow Flowchart
              </p>

              {/* Compact horizontal progression overview */}
              <div className="mb-4 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2.5">
                {flowchartStages.map((stage, idx) => {
                  const pillStyles =
                    stage.state === "completed"
                      ? {
                          backgroundColor: "var(--status-success-bg)",
                          color: "var(--status-success-fg)",
                        }
                      : stage.state === "current"
                        ? {
                            backgroundColor: "var(--brand-primary)",
                            color: "#FFFFFF",
                          }
                        : {
                            backgroundColor: "#FFFFFF",
                            color: "var(--text-secondary)",
                          };

                  return (
                    <div key={stage.status} className="flex items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-[#E2DBD0] px-2.5 py-1 text-[11px] font-bold"
                        style={pillStyles}
                      >
                        {stage.state === "completed" && (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {stage.state === "current" && (
                          <Clock className="h-3 w-3" />
                        )}
                        {stage.status}
                      </span>
                      {idx < flowchartStages.length - 1 && (
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 text-[#5A6872]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Connected step-by-step flowchart nodes with timestamps & notes */}
              <div className="flex flex-col items-stretch">
                {flowchartStages.map((stage, idx) => {
                  const isCompleted = stage.state === "completed";
                  const isCurrent = stage.state === "current";
                  const latestDate =
                    stage.latestEntry?.timestamp || stage.latestEntry?.at;

                  return (
                    <div key={stage.status} className="flex flex-col items-stretch">
                      <div
                        className={`rounded-xl border p-3.5 transition ${
                          isCurrent
                            ? "border-[#D96B43] bg-[#FAF8F4] ring-2 ring-[#D96B43]/20"
                            : isCompleted
                              ? "border-[#BBF7D0] bg-[#DCFCE7]/35"
                              : "border-dashed border-[#E2DBD0] bg-[#FAF8F4]/50 opacity-75"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {isCompleted ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
                            ) : isCurrent ? (
                              <Clock className="h-4 w-4 shrink-0 text-[#D96B43]" />
                            ) : (
                              <Circle className="h-4 w-4 shrink-0 text-[#5A6872]" />
                            )}
                            <span className="text-sm font-bold text-[#18222B]">
                              {stage.status}
                            </span>
                            <span className="rounded-full bg-[#F1ECE4] px-2 py-0.5 text-[11px] font-semibold text-[#1E3A4C]">
                              {stage.actorHint}
                            </span>
                          </div>

                          <span className="text-xs font-medium text-[#5A6872]">
                            {latestDate
                              ? new Date(latestDate).toLocaleString()
                              : isCurrent
                                ? "Active Stage"
                                : "Pending"}
                          </span>
                        </div>

                        {stage.entries.length > 0 && (
                          <div className="mt-2 space-y-1 pl-6">
                            {stage.entries.map((entry, entryIdx) => {
                              const entryDate = entry.timestamp || entry.at;
                              return (
                                <p
                                  key={`${stage.status}-note-${entryIdx}`}
                                  className="text-xs text-[#5A6872]"
                                >
                                  {entry.note || `Moved to ${stage.status}`}
                                  {stage.entries.length > 1 && entryDate
                                    ? ` (${new Date(entryDate).toLocaleString()})`
                                    : ""}
                                </p>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {idx < flowchartStages.length - 1 && (
                        <div className="flex justify-center py-1" aria-hidden="true">
                          <ArrowDown
                            className={`h-4 w-4 ${
                              isCompleted ? "text-[#15803D]" : "text-[#5A6872]/60"
                            }`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {onVerifyFix && ticket?.status === "Resolved" && (
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => onVerifyFix(ticket._id)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white"
                  style={{ backgroundColor: "var(--brand-secondary)" }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Verify Fix
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
