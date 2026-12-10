/**
 * Manages transient feedback/error messages that automatically clear after `durationMs`
 * (default 5000 ms = 5 seconds). Resets the timer whenever a new message arrives.
 */
import { useCallback, useEffect, useState } from "react";

const DEFAULT_DISMISS_MS = 5000;
const EMPTY_MESSAGE = { type: "", message: "" };

export function extractErrorMessage(err, fallback = "Something went wrong.") {
  return err?.response?.data?.message || err?.message || fallback;
}

export function useAutoDismissMessage(durationMs = DEFAULT_DISMISS_MS) {
  const [feedback, setFeedbackState] = useState(EMPTY_MESSAGE);

  const clearFeedback = useCallback(() => {
    setFeedbackState(EMPTY_MESSAGE);
  }, []);

  const setFeedback = useCallback((next) => {
    if (!next || !next.message) {
      setFeedbackState(EMPTY_MESSAGE);
      return;
    }
    setFeedbackState({
      type: next.type || "error",
      message: next.message,
      // Stamp a unique token so identical consecutive errors still trigger a fresh 5s timer.
      id: Date.now(),
    });
  }, []);

  useEffect(() => {
    if (!feedback.message) return undefined;
    const timerId = window.setTimeout(() => {
      setFeedbackState(EMPTY_MESSAGE);
    }, durationMs);
    return () => window.clearTimeout(timerId);
  }, [feedback, durationMs]);

  return [feedback, setFeedback, clearFeedback];
}
