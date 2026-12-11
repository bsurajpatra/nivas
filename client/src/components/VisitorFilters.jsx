const VISITOR_STATUS_OPTIONS = [
  "Expected",
  "Checked In",
  "Checked Out",
  "Expired",
];

const VISITOR_TYPE_OPTIONS = [
  "Guest",
  "Delivery",
  "Cab",
  "Service",
  "Other",
];

export const INITIAL_VISITOR_FILTERS = {
  scope: "",
  status: "",
  visitorType: "",
  flatId: "",
  dateFrom: "",
  dateTo: "",
};

export function buildVisitorFilterParams(
  filters = INITIAL_VISITOR_FILTERS,
  { includeStatus = true, includeFlat = true } = {}
) {
  const params = {};
  if (includeStatus && filters?.status) params.status = filters.status;
  if (filters?.visitorType) params.visitorType = filters.visitorType;
  if (includeFlat && filters?.flatId) params.flatId = filters.flatId;
  if (filters?.dateFrom) params.dateFrom = filters.dateFrom;
  if (filters?.dateTo) params.dateTo = filters.dateTo;
  return params;
}

export function hasActiveVisitorFilters(
  filters = INITIAL_VISITOR_FILTERS,
  { includeStatus = true, includeFlat = true, includeScope = false } = {}
) {
  return Boolean(
    (includeScope && filters?.scope) ||
      (includeStatus && filters?.status) ||
      filters?.visitorType ||
      (includeFlat && filters?.flatId) ||
      filters?.dateFrom ||
      filters?.dateTo
  );
}

export default function VisitorFilters({
  filters = INITIAL_VISITOR_FILTERS,
  onChange,
  showScopeFilter = false,
  showStatus = true,
  showFlatFilter = false,
  flats = [],
}) {
  const updateField = (field, value) => {
    onChange?.({
      ...filters,
      [field]: value,
    });
  };

  const hasFilters = hasActiveVisitorFilters(filters, {
    includeScope: showScopeFilter,
    includeStatus: showStatus,
    includeFlat: showFlatFilter,
  });

  return (
    <div className="mb-4 flex flex-wrap items-end gap-2.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F5] p-3">
      {showScopeFilter && (
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
            Passes
          </label>
          <select
            value={filters.scope || ""}
            onChange={(e) => updateField("scope", e.target.value)}
            aria-label="Filter by pass ownership"
            className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
          >
            <option value="">All Visitors</option>
            <option value="mine">My Visitors</option>
          </select>
        </div>
      )}

      {showStatus && (
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
            Status
          </label>
          <select
            value={filters.status || ""}
            onChange={(e) => updateField("status", e.target.value)}
            aria-label="Filter by pass status"
            className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
          >
            <option value="">All Statuses</option>
            {VISITOR_STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
          Visitor Type
        </label>
        <select
          value={filters.visitorType || ""}
          onChange={(e) => updateField("visitorType", e.target.value)}
          aria-label="Filter by visitor type"
          className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
        >
          <option value="">All Types</option>
          {VISITOR_TYPE_OPTIONS.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </div>

      {showFlatFilter && (
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
            Location / Flat
          </label>
          <select
            value={filters.flatId || ""}
            onChange={(e) => updateField("flatId", e.target.value)}
            aria-label="Filter by location or flat"
            className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
          >
            <option value="">All Locations</option>
            <option value="society">Society / Admin Office</option>
            {flats.map((flat) => (
              <option key={flat._id} value={flat._id}>
                Block {flat.block} • Flat {flat.flatNumber}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
          From Date
        </label>
        <input
          type="date"
          value={filters.dateFrom || ""}
          max={filters.dateTo || undefined}
          onChange={(e) => updateField("dateFrom", e.target.value)}
          aria-label="Filter passes from date"
          className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
          To Date
        </label>
        <input
          type="date"
          value={filters.dateTo || ""}
          min={filters.dateFrom || undefined}
          onChange={(e) => updateField("dateTo", e.target.value)}
          aria-label="Filter passes to date"
          className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
        />
      </div>

      {hasFilters && (
        <button
          type="button"
          onClick={() => onChange?.({ ...INITIAL_VISITOR_FILTERS })}
          className="rounded-lg border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#5A6872] transition hover:border-[#D96B43] hover:text-[#D96B43]"
        >
          Clear
        </button>
      )}
    </div>
  );
}
