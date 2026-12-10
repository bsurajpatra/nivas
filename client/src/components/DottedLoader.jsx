/**
 * Subtle animated dotted loading indicator shown when scrolling down to fetch
 * additional server-paginated records.
 */
export default function DottedLoader({ label = "Loading more..." }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-1.5 py-4"
    >
      <div className="flex items-center gap-1.5" aria-hidden="true">
        <span
          className="h-2.5 w-2.5 animate-bounce rounded-full"
          style={{
            backgroundColor: "var(--brand-primary)",
            animationDelay: "0ms",
          }}
        />
        <span
          className="h-2.5 w-2.5 animate-bounce rounded-full"
          style={{
            backgroundColor: "var(--brand-secondary)",
            animationDelay: "150ms",
          }}
        />
        <span
          className="h-2.5 w-2.5 animate-bounce rounded-full"
          style={{
            backgroundColor: "var(--brand-primary)",
            animationDelay: "300ms",
          }}
        />
      </div>
      {label && <span className="text-xs font-medium text-[#5A6872]">{label}</span>}
    </div>
  );
}
