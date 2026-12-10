/**
 * Reusable accessible table/feed search input with clear button and matching helper.
 */
import { Search, X } from "lucide-react";

/**
 * Case-insensitive substring matcher across an array of candidate field values.
 */
export function matchesSearchQuery(query, fields = []) {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) =>
    String(field || "").toLowerCase().includes(needle)
  );
}

export default function SearchBar({
  value,
  onChange,
  placeholder = "Search...",
  ariaLabel = "Search records",
  className = "",
}) {
  return (
    <div className={`relative w-full sm:max-w-xs ${className}`}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6872]"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] py-2 pl-9 pr-8 text-sm text-[#18222B] placeholder:text-[#5A6872] outline-none transition focus:border-[#D96B43] focus:bg-white"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#5A6872] transition hover:bg-[#F1ECE4] hover:text-[#18222B]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
