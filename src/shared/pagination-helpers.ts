import type { PancakeAggregations, PancakeListResponse, PaginationMeta } from "./schemas.js";

/**
 * Extract pagination metadata from a Pancake list response.
 * Some endpoints (e.g. warehouses) return only `{data, success}`; the parser then defaults
 * total_entries/total_pages to 0. Rows next to total 0 / pages 0 mean the metadata is
 * absent: report total/totalPages as null (unknown) rather than inventing numbers that
 * would tell the caller to stop paging.
 */
export function extractPagination(response: PancakeListResponse<unknown>): PaginationMeta {
  const metadataMissing =
    !response.total_entries && !response.total_pages && response.data.length > 0;
  return {
    page: response.page_number,
    pageSize: response.page_size,
    total: metadataMissing ? null : response.total_entries,
    totalPages: metadataMissing ? null : response.total_pages,
  };
}

/**
 * Format a paginated tool result with data + pagination info.
 * `aggs` (Elasticsearch server-side aggregations) is forwarded when present so
 * callers can answer revenue/count queries without paginating.
 */
export function formatPaginatedResult<T>(response: PancakeListResponse<T>): {
  data: T[];
  pagination: PaginationMeta;
  aggs?: PancakeAggregations;
} {
  const result: { data: T[]; pagination: PaginationMeta; aggs?: PancakeAggregations } = {
    data: response.data,
    pagination: extractPagination(response),
  };
  if (response.aggs) result.aggs = response.aggs;
  return result;
}
