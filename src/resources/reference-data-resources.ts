import type { PancakeHttpClient } from "../api-client/pancake-http-client.js";
import { PancakeApiError } from "../shared/error-handler.js";
import { ORDER_SORT_VALUES, type OrderSortValue } from "../shared/sort-options.js";

/**
 * Static reference data for Pancake POS, exposed as MCP Resources.
 */

export const ORDER_STATUSES = [
  { status: 0, name: "Mới", description: "New order" },
  { status: 1, name: "Đã xác nhận", description: "Confirmed" },
  { status: 2, name: "Đã gửi hàng", description: "Shipped" },
  { status: 3, name: "Đã nhận", description: "Delivered" },
  { status: 4, name: "Đang trả hàng", description: "Returning" },
  { status: 5, name: "Đã hoàn", description: "Returned" },
  { status: 8, name: "Đang đóng hàng", description: "Packing" },
  { status: 9, name: "Chờ chuyển hàng", description: "Waiting for pickup" },
  { status: 11, name: "Chờ hàng", description: "Waiting for stock" },
  { status: 12, name: "Chờ in", description: "Waiting to print" },
  { status: 13, name: "Đã in", description: "Printed" },
  { status: 15, name: "Hoàn 1 phần", description: "Partially returned" },
  { status: 16, name: "Đã thu tiền", description: "Payment collected" },
  { status: 20, name: "Đã đặt hàng", description: "Ordered from supplier" },
];

export const ORDER_SOURCES = [
  { code: -1, name: "Facebook" },
  { code: -2, name: "Website" },
  { code: -3, name: "Shopee" },
  { code: -4, name: "Lazada" },
  { code: -5, name: "Tiki" },
  { code: -6, name: "Sendo" },
  { code: -7, name: "TikTok Shop" },
  { code: -8, name: "Zalo" },
  { code: -9, name: "Instagram" },
  { code: -10, name: "Khác (Other)" },
];

const SORT_DESCRIPTIONS: Record<OrderSortValue, string> = {
  inserted_at_desc: "Created date descending",
  inserted_at_asc: "Created date ascending",
  last_updated_order_desc: "Last updated descending",
  last_updated_order_asc: "Last updated ascending",
  last_update_status_at_desc: "Status update descending",
  last_update_status_at_asc: "Status update ascending",
  order_valuation_desc: "Order value descending",
  order_valuation_asc: "Order value ascending",
  product_quantity_desc: "Product quantity descending",
  product_quantity_asc: "Product quantity ascending",
  product_name_desc: "Product name descending",
  product_name_asc: "Product name ascending",
  sub_status_sort_desc: "Delivery delay descending",
  sub_status_sort_asc: "Delivery delay ascending",
  first_undeliverable_at_desc: "Undeliverable date descending",
  first_undeliverable_at_asc: "Undeliverable date ascending",
  customer_sort_desc: "Customer name descending",
  customer_sort_asc: "Customer name ascending",
  estimate_delivery_date_desc: "Estimated delivery descending",
  estimate_delivery_date_asc: "Estimated delivery ascending",
  order_source_desc: "Order source descending",
  order_source_asc: "Order source ascending",
};

// Single source of truth for allowed values: ORDER_SORT_VALUES.
export const SORT_OPTIONS = ORDER_SORT_VALUES.map((value) => ({
  value,
  description: SORT_DESCRIPTIONS[value],
}));

export const WEBHOOK_EVENTS = [
  { event: "order.created", description: "New order created" },
  { event: "order.updated", description: "Order updated" },
  { event: "order.status_changed", description: "Order status changed" },
  { event: "customer.created", description: "New customer created" },
  { event: "customer.updated", description: "Customer info updated" },
  { event: "inventory.changed", description: "Inventory quantity changed" },
];

export const ERROR_CODES = [
  { code: 200, description: "Success" },
  { code: 400, description: "Bad Request — invalid parameters" },
  { code: 401, description: "Unauthorized — invalid api_key" },
  { code: 403, description: "Forbidden — no access" },
  { code: 404, description: "Not Found — resource does not exist" },
  { code: 500, description: "Internal Server Error" },
];

export const RATE_LIMITS = {
  per_minute: 1000,
  per_hour: 10000,
  note: "Limits apply per api_key. Exceeding returns HTTP 429.",
};

// Dynamic resource: shipping partners (fetched from API and cached on success only)
let cachedPartners: unknown[] | null = null;

/**
 * Fetch shipping partners. Errors propagate to the MCP resource handler (surfaced as a
 * resource read error) instead of being masked as an empty list; only valid arrays are cached.
 */
export async function getShippingPartners(client: PancakeHttpClient): Promise<unknown[]> {
  if (cachedPartners) return cachedPartners;

  const result = await client.get<unknown[]>("/partners");
  if (!Array.isArray(result.data)) {
    throw new PancakeApiError("API_ERROR", "Unexpected shipping partners response: data is not an array", 502);
  }
  cachedPartners = result.data;
  return cachedPartners;
}
