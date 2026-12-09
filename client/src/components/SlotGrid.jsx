/**
 * Interactive amenity time-slot grid highlighting available vs already booked slots.
 * Prevents selecting occupied slots so booking collisions are caught before submission.
 */
import { Clock } from "lucide-react";

export const DEFAULT_TIME_SLOTS = [
  { startTime: "06:00", endTime: "07:00", label: "06:00 – 07:00" },
  { startTime: "07:00", endTime: "08:00", label: "07:00 – 08:00" },
  { startTime: "08:00", endTime: "09:00", label: "08:00 – 09:00" },
  { startTime: "16:00", endTime: "17:00", label: "16:00 – 17:00" },
  { startTime: "17:00", endTime: "18:00", label: "17:00 – 18:00" },
  { startTime: "18:00", endTime: "19:00", label: "18:00 – 19:00" },
  { startTime: "19:00", endTime: "20:00", label: "19:00 – 20:00" },
  { startTime: "20:00", endTime: "21:00", label: "20:00 – 21:00" },
];

export default function SlotGrid({
  slots = DEFAULT_TIME_SLOTS,
  bookedStartTimes = [],
  selectedStartTime,
  onSelectSlot,
}) {
  const bookedSet = new Set(bookedStartTimes);

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {slots.map((slot) => {
        const isBooked = bookedSet.has(slot.startTime);
        const isSelected = selectedStartTime === slot.startTime;

        return (
          <button
            key={slot.startTime}
            type="button"
            disabled={isBooked}
            onClick={() => onSelectSlot(slot)}
            className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition disabled:cursor-not-allowed"
            style={{
              backgroundColor: isBooked
                ? "var(--bg-subtle)"
                : isSelected
                  ? "var(--brand-primary)"
                  : "var(--bg-surface)",
              borderColor: isSelected
                ? "var(--brand-primary)"
                : "var(--border-subtle)",
              color: isBooked
                ? "var(--text-secondary)"
                : isSelected
                  ? "#FFFFFF"
                  : "var(--text-primary)",
              opacity: isBooked ? 0.65 : 1,
            }}
          >
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {slot.label || `${slot.startTime} – ${slot.endTime}`}
            </span>
            <span className="text-[11px] font-semibold">
              {isBooked ? "Booked" : isSelected ? "Selected" : "Open"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
