/**
 * Shared client-side chronological sorting utilities (newest/most-recent first).
 * Used across technician ticket queues, visitor pass logs, and society notices
 * so UI tables remain consistently ordered even after optimistic updates.
 */

function toMs(value) {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Returns the latest activity timestamp (in ms) for a maintenance ticket
 * across updatedAt, timeline event timestamps, and createdAt.
 */
export function getTicketActivityMs(ticket) {
  const timelineTimes = Array.isArray(ticket?.timeline)
    ? ticket.timeline.map((entry) => toMs(entry?.timestamp))
    : [];
  return Math.max(
    toMs(ticket?.updatedAt),
    toMs(ticket?.createdAt),
    ...timelineTimes
  );
}

/**
 * Sorts maintenance tickets with most recent activity first.
 */
export function sortTicketsByRecent(tickets = []) {
  return [...tickets].sort(
    (a, b) => getTicketActivityMs(b) - getTicketActivityMs(a)
  );
}

/**
 * Sorts visitor passes with most recent gate activity first.
 * When preferCheckIn is true (e.g., Active Visitors Inside), prioritizes checkInAt.
 */
export function sortPassesByRecent(passes = [], { preferCheckIn = false } = {}) {
  const getPassTime = (pass) => {
    if (preferCheckIn) {
      return toMs(pass?.checkInAt) || toMs(pass?.updatedAt) || toMs(pass?.createdAt);
    }
    return Math.max(
      toMs(pass?.checkOutAt),
      toMs(pass?.checkInAt),
      toMs(pass?.updatedAt),
      toMs(pass?.createdAt)
    );
  };
  return [...passes].sort((a, b) => getPassTime(b) - getPassTime(a));
}

/**
 * Sorts notices keeping pinned items first, then newest createdAt first.
 */
export function sortNoticesByRecent(notices = []) {
  return [...notices].sort((a, b) => {
    const pinDiff = Number(Boolean(b?.pinned)) - Number(Boolean(a?.pinned));
    if (pinDiff !== 0) return pinDiff;
    return toMs(b?.createdAt) - toMs(a?.createdAt);
  });
}
