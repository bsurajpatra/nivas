/**
 * Reusable server-paginated feed hook with debounced search, deduplicated page
 * appending, and IntersectionObserver-driven infinite scroll.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import apiClient from "../api/client";
import { extractErrorMessage } from "./useAutoDismissMessage";

function mergeById(existing = [], incoming = []) {
  const seen = new Set(existing.map((item) => String(item._id)));
  const additions = incoming.filter((item) => !seen.has(String(item._id)));
  return [...existing, ...additions];
}

export function useServerFeed({
  endpoint,
  itemsKey,
  search = "",
  extraParams = {},
  pageSize = 5,
  enabled = true,
  errorMessage = "Unable to load records.",
  onError,
  onCountsChange,
  onDataChange,
}) {
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({});
  const [pagination, setPagination] = useState({
    page: 1,
    limit: pageSize,
    totalItems: 0,
    totalPages: 1,
    hasMore: false,
  });
  const [isInitialLoading, setIsInitialLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState(search);

  const onErrorRef = useRef(onError);
  const onCountsChangeRef = useRef(onCountsChange);
  const onDataChangeRef = useRef(onDataChange);
  onErrorRef.current = onError;
  onCountsChangeRef.current = onCountsChange;
  onDataChangeRef.current = onDataChange;

  const extraParamsKey = JSON.stringify(extraParams);
  const stableExtraParams = useMemo(
    () => JSON.parse(extraParamsKey),
    [extraParamsKey]
  );

  // Debounce search typing while resetting immediately when cleared.
  useEffect(() => {
    const trimmed = String(search || "").trim();
    if (!trimmed) {
      setDebouncedSearch("");
      return undefined;
    }
    const timer = setTimeout(() => setDebouncedSearch(trimmed), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const requestIdRef = useRef(0);

  const fetchPage = useCallback(
    async (targetPage, { append = false } = {}) => {
      if (!enabled) return;
      const reqId = ++requestIdRef.current;

      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsInitialLoading(true);
      }

      try {
        const params = {
          ...stableExtraParams,
          page: targetPage,
          limit: pageSize,
        };
        if (debouncedSearch) {
          params.search = debouncedSearch;
        }

        const { data } = await apiClient.get(endpoint, { params });
        if (reqId !== requestIdRef.current) return;

        const nextItems = Array.isArray(data?.[itemsKey]) ? data[itemsKey] : [];
        const nextCounts = data?.counts || {};
        const nextPagination = data?.pagination || {
          page: targetPage,
          limit: pageSize,
          totalItems: nextItems.length,
          totalPages: 1,
          hasMore: false,
        };

        setItems((prev) => (append ? mergeById(prev, nextItems) : nextItems));
        setCounts(nextCounts);
        setPagination(nextPagination);
        onCountsChangeRef.current?.(nextCounts);
        onDataChangeRef.current?.(data);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        onErrorRef.current?.(extractErrorMessage(err, errorMessage));
      } finally {
        if (reqId === requestIdRef.current) {
          setIsInitialLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [enabled, endpoint, itemsKey, pageSize, debouncedSearch, stableExtraParams, errorMessage]
  );

  // Load page 1 on mount and whenever endpoint, scope/filter params, or search change.
  useEffect(() => {
    if (!enabled) return;
    fetchPage(1, { append: false });
  }, [enabled, fetchPage]);

  const loadMore = useCallback(() => {
    if (!enabled || isInitialLoading || isLoadingMore || !pagination.hasMore) {
      return;
    }
    fetchPage((pagination.page || 1) + 1, { append: true });
  }, [
    enabled,
    isInitialLoading,
    isLoadingMore,
    pagination.hasMore,
    pagination.page,
    fetchPage,
  ]);

  const refresh = useCallback(() => {
    fetchPage(1, { append: false });
  }, [fetchPage]);

  // Sentinel observer triggers loading the next server page as the user scrolls down.
  const sentinelRef = useRef(null);
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !enabled || !pagination.hasMore) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "120px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled, pagination.hasMore, loadMore]);

  return {
    items,
    setItems,
    counts,
    setCounts,
    pagination,
    isInitialLoading,
    isLoadingMore,
    hasMore: Boolean(pagination.hasMore),
    hasActiveSearch: Boolean(debouncedSearch),
    sentinelRef,
    loadMore,
    refresh,
  };
}
