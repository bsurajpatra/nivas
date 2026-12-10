/**
 * Shared server-side pagination, search escaping, and aggregate facet helpers.
 */

export function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parses optional ?page and ?limit query params.
 * When neither is provided, isPaginated is false so callers retain full-list compatibility.
 */
export function parsePaginationQuery(
  query = {},
  { defaultLimit = 5, maxLimit = 50 } = {}
) {
  const hasPaginationParams =
    query.page !== undefined || query.limit !== undefined;
  const rawPage = Number.parseInt(query.page, 10);
  const rawLimit = Number.parseInt(query.limit, 10);

  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isInteger(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, maxLimit)
      : defaultLimit;

  return {
    isPaginated: hasPaginationParams,
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

/**
 * Builds consistent pagination metadata returned alongside paginated list endpoints.
 */
export function buildPaginationMeta(totalItems, page, limit) {
  const safeTotal = Number(totalItems) || 0;
  const totalPages = Math.max(1, Math.ceil(safeTotal / limit));
  return {
    page,
    limit,
    totalItems: safeTotal,
    totalPages,
    hasMore: page * limit < safeTotal,
  };
}
