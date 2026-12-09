/**
 * Dynamically updates the browser tab title per page/role view,
 * optionally prepending a live count badge (e.g., pending items).
 */
import { useEffect } from "react";

export function useDocumentTitle(pageTitle, badgeCount = 0) {
  useEffect(() => {
    const previousTitle = document.title;
    const countPrefix = badgeCount > 0 ? `(${badgeCount}) ` : "";
    document.title = `${countPrefix}${pageTitle} | Nivas`;

    return () => {
      document.title = previousTitle;
    };
  }, [pageTitle, badgeCount]);
}
