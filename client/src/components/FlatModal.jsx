/**
 * Admin modal for managing society flats without sqFt complexity:
 * - Single Flat add/edit (Block, Flat Number, Owner Name, Occupancy Status, Active state)
 * - Bulk Floor/Unit Generator (e.g., Block C floors 1..5, 4 units/floor)
 * - CSV Batch Import (upload .csv or paste rows: block,flatNumber,ownerName,occupancyStatus)
 */
import { useEffect, useMemo, useState } from "react";
import { Building2, FileSpreadsheet, Layers, Plus, Upload, X } from "lucide-react";
import {
  extractErrorMessage,
  useAutoDismissMessage,
} from "../hooks/useAutoDismissMessage";
import FeedbackBanner from "./FeedbackBanner";

export const OCCUPANCY_STATUS_OPTIONS = [
  "Vacant",
  "Owner Occupied",
  "Tenant Occupied",
];

const SAMPLE_CSV = `block,flatNumber,ownerName,occupancyStatus
C,C-101,Meera Nair,Owner Occupied
C,C-102,,Vacant
C,C-201,Karan Rao,Tenant Occupied`;

function parseFlatsCsv(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const firstParts = lines[0].split(",").map((p) => p.trim().toLowerCase());
  const hasHeader =
    firstParts.includes("block") &&
    (firstParts.includes("flatnumber") || firstParts.includes("flat"));
  const startIndex = hasHeader ? 1 : 0;

  return lines.slice(startIndex).map((line) => {
    const [block = "", flatNumber = "", ownerName = "", occupancyStatus = ""] =
      line.split(",").map((part) => part.trim());
    return {
      block,
      flatNumber,
      ownerName,
      occupancyStatus: OCCUPANCY_STATUS_OPTIONS.includes(occupancyStatus)
        ? occupancyStatus
        : ownerName
          ? "Owner Occupied"
          : "Vacant",
    };
  });
}

export default function FlatModal({
  isOpen,
  mode = "create",
  flat = null,
  onClose,
  onCreateSingle,
  onCreateBulk,
  onUpdateFlat,
}) {
  const [createTab, setCreateTab] = useState("single");

  // Single / Edit fields
  const [block, setBlock] = useState("");
  const [flatNumber, setFlatNumber] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [occupancyStatus, setOccupancyStatus] = useState("Vacant");
  const [isActive, setIsActive] = useState(true);

  // Bulk generator fields
  const [bulkBlock, setBulkBlock] = useState("A");
  const [startFloor, setStartFloor] = useState("1");
  const [endFloor, setEndFloor] = useState("5");
  const [unitsPerFloor, setUnitsPerFloor] = useState("4");
  const [bulkStatus, setBulkStatus] = useState("Vacant");

  // CSV fields
  const [csvText, setCsvText] = useState("");
  const [csvFileName, setCsvFileName] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorFeedback, setErrorFeedback, clearErrorFeedback] =
    useAutoDismissMessage(5000);

  useEffect(() => {
    if (!isOpen) return undefined;
    clearErrorFeedback();
    if (mode === "edit" && flat) {
      setBlock(flat.block || "");
      setFlatNumber(flat.flatNumber || "");
      setOwnerName(flat.ownerName || "");
      setOccupancyStatus(flat.occupancyStatus || "Vacant");
      setIsActive(flat.isActive !== false);
    } else {
      setCreateTab("single");
      setBlock("");
      setFlatNumber("");
      setOwnerName("");
      setOccupancyStatus("Vacant");
      setIsActive(true);
      setBulkBlock("A");
      setStartFloor("1");
      setEndFloor("5");
      setUnitsPerFloor("4");
      setBulkStatus("Vacant");
      setCsvText("");
      setCsvFileName("");
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, mode, flat, onClose, clearErrorFeedback]);

  const bulkPreview = useMemo(() => {
    const cleanBlock = bulkBlock.trim();
    const first = Number(startFloor);
    const last = Number(endFloor);
    const units = Number(unitsPerFloor);
    if (
      !cleanBlock ||
      !Number.isInteger(first) ||
      !Number.isInteger(last) ||
      !Number.isInteger(units) ||
      first < 0 ||
      last < first ||
      units < 1
    ) {
      return null;
    }
    const count = (last - first + 1) * units;
    const firstCode = `${cleanBlock}-${first}01`;
    const lastCode = `${cleanBlock}-${last}${String(units).padStart(2, "0")}`;
    return { count, firstCode, lastCode };
  }, [bulkBlock, startFloor, endFloor, unitsPerFloor]);

  const parsedCsvRows = useMemo(() => parseFlatsCsv(csvText), [csvText]);

  if (!isOpen) return null;

  const handleCsvFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    const content = await file.text();
    setCsvText(content);
  };

  const handleSingleOrEditSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();
    if (!block.trim() || !flatNumber.trim()) {
      setErrorFeedback({
        type: "error",
        message: "Block and flat number are required.",
      });
      return;
    }

    try {
      setSubmitting(true);
      if (mode === "edit" && flat) {
        await onUpdateFlat(flat._id, {
          block: block.trim(),
          flatNumber: flatNumber.trim(),
          ownerName: ownerName.trim(),
          occupancyStatus,
          isActive,
        });
      } else {
        await onCreateSingle({
          block: block.trim(),
          flatNumber: flatNumber.trim(),
          ownerName: ownerName.trim(),
          occupancyStatus,
        });
      }
      onClose?.();
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(err, "Unable to save flat details."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();
    if (!bulkPreview || bulkPreview.count < 1) {
      setErrorFeedback({
        type: "error",
        message: "Enter a valid block, floor range, and units per floor.",
      });
      return;
    }

    try {
      setSubmitting(true);
      await onCreateBulk({
        block: bulkBlock.trim(),
        startFloor: Number(startFloor),
        endFloor: Number(endFloor),
        unitsPerFloor: Number(unitsPerFloor),
        occupancyStatus: bulkStatus,
      });
      onClose?.();
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to generate flats."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCsvSubmit = async (event) => {
    event.preventDefault();
    clearErrorFeedback();
    if (parsedCsvRows.length === 0) {
      setErrorFeedback({
        type: "error",
        message: "Upload a CSV file or paste at least one flat row.",
      });
      return;
    }

    try {
      setSubmitting(true);
      await onCreateBulk({ flats: parsedCsvRows });
      onClose?.();
    } catch (err) {
      setErrorFeedback({
        type: "error",
        message: extractErrorMessage(err, "Failed to import CSV flats."),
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
      aria-labelledby="flat-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3
            id="flat-modal-title"
            className="flex items-center gap-2 text-lg font-bold text-[#18222B]"
          >
            <Building2 className="h-5 w-5 text-[#D96B43]" />
            {mode === "edit"
              ? `Manage Flat ${flat?.flatNumber || ""}`
              : "Add Society Flats"}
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

        {mode === "create" && (
          <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-1">
            {[
              { id: "single", label: "Single Flat", icon: Plus },
              { id: "bulk", label: "Bulk Generate", icon: Layers },
              { id: "csv", label: "CSV Import", icon: FileSpreadsheet },
            ].map(({ id, label, icon: Icon }) => {
              const active = createTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    clearErrorFeedback();
                    setCreateTab(id);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
                    active
                      ? "bg-[#18222B] text-white shadow-sm"
                      : "text-[#18222B] hover:bg-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        )}

        <FeedbackBanner
          feedback={errorFeedback}
          onDismiss={clearErrorFeedback}
          className="mb-4"
        />

        {(mode === "edit" || createTab === "single") && (
          <form onSubmit={handleSingleOrEditSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Block
                </label>
                <input
                  type="text"
                  value={block}
                  onChange={(e) => setBlock(e.target.value)}
                  placeholder="e.g., A"
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Flat Number
                </label>
                <input
                  type="text"
                  value={flatNumber}
                  onChange={(e) => setFlatNumber(e.target.value)}
                  placeholder="e.g., A-101"
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Owner Name (optional)
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Leave blank if unit is currently vacant"
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Occupancy Status
                </label>
                <select
                  value={occupancyStatus}
                  onChange={(e) => setOccupancyStatus(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                >
                  {OCCUPANCY_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              {mode === "edit" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                    Unit Status
                  </label>
                  <select
                    value={isActive ? "active" : "inactive"}
                    onChange={(e) => setIsActive(e.target.value === "active")}
                    className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive (Retired)</option>
                  </select>
                </div>
              )}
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
                {submitting
                  ? "Saving..."
                  : mode === "edit"
                    ? "Save Changes"
                    : "Create Flat"}
              </button>
            </div>
          </form>
        )}

        {mode === "create" && createTab === "bulk" && (
          <form onSubmit={handleBulkSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Block
                </label>
                <input
                  type="text"
                  value={bulkBlock}
                  onChange={(e) => setBulkBlock(e.target.value)}
                  placeholder="e.g., C"
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Default Status
                </label>
                <select
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D96B43]"
                >
                  {OCCUPANCY_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  From Floor
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={startFloor}
                  onChange={(e) => setStartFloor(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  To Floor
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={endFloor}
                  onChange={(e) => setEndFloor(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Units / Floor
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={unitsPerFloor}
                  onChange={(e) => setUnitsPerFloor(e.target.value)}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-sm outline-none focus:border-[#D96B43]"
                  required
                />
              </div>
            </div>

            {bulkPreview && (
              <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2.5 text-xs text-[#18222B]">
                Will generate <strong>{bulkPreview.count}</strong> flat(s):{" "}
                <span className="font-mono font-semibold text-[#D96B43]">
                  {bulkPreview.firstCode}
                </span>{" "}
                to{" "}
                <span className="font-mono font-semibold text-[#D96B43]">
                  {bulkPreview.lastCode}
                </span>{" "}
                (existing flats are skipped).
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
                className="rounded-xl px-5 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                {submitting ? "Generating..." : "Generate Flats"}
              </button>
            </div>
          </form>
        )}

        {mode === "create" && createTab === "csv" && (
          <form onSubmit={handleCsvSubmit} className="space-y-4">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                  Upload .csv File
                </label>
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_CSV)}
                  className="text-xs font-semibold text-[#D96B43] hover:underline"
                >
                  Load Sample CSV
                </button>
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#E2DBD0] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#5A6872] hover:border-[#D96B43]">
                <Upload className="h-4 w-4 text-[#D96B43]" />
                <span>{csvFileName || "Choose CSV file..."}</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5A6872]">
                Or Paste CSV Rows (block,flatNumber,ownerName,occupancyStatus)
              </label>
              <textarea
                rows={5}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={SAMPLE_CSV}
                className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 font-mono text-xs outline-none focus:border-[#D96B43]"
              />
            </div>

            <p className="text-xs text-[#5A6872]">
              Parsed <strong>{parsedCsvRows.length}</strong> flat row(s).
              Existing block/flat pairs will be skipped automatically.
            </p>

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
                {submitting ? "Importing..." : "Import Flats"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
