/**
 * Syncs a dashboard's active section/tab with the URL `?tab=` query parameter
 * so page reloads and browser Back/Forward navigation preserve the active view.
 */
import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

export function usePersistentSection(defaultSection, validSections = []) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") || "";
  const activeSection =
    rawTab && (validSections.length === 0 || validSections.includes(rawTab))
      ? rawTab
      : defaultSection;

  const setActiveSection = useCallback(
    (nextSection) => {
      setSearchParams(
        (prev) => {
          const updated = new URLSearchParams(prev);
          if (!nextSection || nextSection === defaultSection) {
            updated.delete("tab");
          } else {
            updated.set("tab", nextSection);
          }
          return updated;
        },
        { replace: false }
      );
    },
    [defaultSection, setSearchParams]
  );

  return [activeSection, setActiveSection];
}
