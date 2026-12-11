const STATUS_OPTIONS = [
  "Open",
  "Assigned",
  "In Progress",
  "Resolved",
  "Verified",
];

const CATEGORY_OPTIONS = [
  "Plumbing",
  "Electrical",
  "Carpentry",
  "Common Area",
  "Other",
];

export const INITIAL_TICKET_FILTERS = {
  status: "",
  category: "",
  dateFrom: "",
  dateTo: "",
};

export function buildTicketFilterParams(filters = INITIAL_TICKET_FILTERS) {
  const params = {};
  if (filters?.status) params.status = filters.status;
  if (filters?.category) params.category = filters.category;
  if (filters?.dateFrom) params.dateFrom = filters.dateFrom;
  if (filters?.dateTo) params.dateTo = filters.dateTo;
  return params;
}

export function hasActiveTicketFilters(filters = INITIAL_TICKET_FILTERS) {
  return Boolean(
    filters?.status || filters?.category || filters?.dateFrom || filters?.dateTo
  );
}

export default function TicketFilters({
  filters = INITIAL_TICKET_FILTERS,
  onChange,
  showStatus = true,
}) {
  const updateField = (field, value) => {
    onChange?.({
      ...filters,
      [field]: value,
    });
  };

  const hasFilters = hasActiveTicketFilters(filters);

  return (
    <div className="mb-4 flex flex-wrap items-end gap-2.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F5] p-3">
      {showStatus && (
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
            Status
          </label>
          <select
            value={filters.status || ""}
            onChange={(e) => updateField("status", e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
          Category
        </label>
        <select
          value={filters.category || ""}
          onChange={(e) => updateField("category", e.target.value)}
          aria-label="Filter by category"
          className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
        >
          <option value="">All Categories</option>
          {CATEGORY_OPTIONS.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6872]">
          From Date
        </label>
        <input
          type="date"
          value={filters.dateFrom || ""}
          max={filters.dateTo || undefined}
          onChange={(e) => updateField("dateFrom", e.target.value)}
          aria-label="Filter from date"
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
          aria-label="Filter to date"
          className="rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18222B] outline-none focus:border-[#D96B43]"
        />
      </div>

      {hasFilters && (
        <button
          type="button"
          onClick={() => onChange?.({ ...INITIAL_TICKET_FILTERS })}
          className="rounded-lg border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#5A6872] transition hover:border-[#D96B43] hover:text-[#D96B43]"
        >
          Clear
        </button>
      )}
    </div>
  );
}
