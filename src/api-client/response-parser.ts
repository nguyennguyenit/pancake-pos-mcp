import { PancakeApiError } from "../shared/error-handler.js";
import type { PancakeAggregations, PancakeListResponse, PancakeResponse } from "../shared/schemas.js";

/**
 * Parse a Pancake API response, extracting data and handling errors.
 */
export async function parseResponse<T>(response: Response): Promise<PancakeResponse<T>> {
  if (!response.ok) throw await toApiError(response);

  const json = (await response.json()) as Record<string, unknown>;

  if (json.success === false) throw toLogicalError(json, response.status);

  return json as unknown as PancakeResponse<T>;
}

/**
 * Parse a paginated Pancake API response.
 */
export async function parsePaginatedResponse<T>(response: Response): Promise<PancakeListResponse<T>> {
  if (!response.ok) throw await toApiError(response);

  const json = (await response.json()) as Record<string, unknown>;

  if (json.success === false) throw toLogicalError(json, response.status);

  const result: PancakeListResponse<T> = {
    data: (json.data ?? []) as T[],
    success: true,
    page_number: (json.page_number as number) ?? 1,
    page_size: (json.page_size as number) ?? 30,
    total_entries: (json.total_entries as number) ?? 0,
    total_pages: (json.total_pages as number) ?? 0,
  };
  if (json.aggs && typeof json.aggs === "object") {
    result.aggs = json.aggs as PancakeAggregations;
  }
  return result;
}

/** Pancake's `error_code` for a rejected api_key (returned with HTTP 403). */
const INVALID_API_KEY_ERROR_CODE = 105;

async function toApiError(response: Response): Promise<PancakeApiError> {
  const body = await response.text().catch(() => "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    parsed = undefined;
  }
  const isInvalidApiKey =
    response.status === 403 &&
    typeof parsed === "object" &&
    parsed !== null &&
    "error_code" in parsed &&
    parsed.error_code === INVALID_API_KEY_ERROR_CODE;
  if (isInvalidApiKey) {
    return new PancakeApiError(
      "INVALID_API_KEY",
      `API error 403: Pancake rejected PANCAKE_POS_API_KEY (error_code 105, "api_key is invalid"). ` +
        "Check for stray spaces/quotes, make sure it is a Pancake POS API key (not a Pancake chat/page token), " +
        "and regenerate it in POS settings if it was revoked.",
      403,
    );
  }
  const text = body || response.statusText;
  return new PancakeApiError(
    mapHttpStatusToCode(response.status),
    `API error ${response.status}: ${truncate(text)}`,
    response.status,
  );
}

const MAX_ERROR_BODY_CHARS = 500;

function truncate(text: string): string {
  return text.length > MAX_ERROR_BODY_CHARS ? `${text.slice(0, MAX_ERROR_BODY_CHARS)}… [truncated]` : text;
}

/**
 * Build the error for an HTTP 200 + `success:false` body. Pancake uses a nested
 * `error: {code, message}` in some endpoints and flat `message` / `error_code` in others.
 */
function toLogicalError(json: Record<string, unknown>, status: number): PancakeApiError {
  const nested = json.error && typeof json.error === "object" ? (json.error as Record<string, unknown>) : {};
  const code = nested.code ?? json.error_code;
  const message = nested.message ?? json.message;
  return new PancakeApiError(
    code !== undefined && code !== null && code !== "" ? String(code) : "API_ERROR",
    typeof message === "string" && message ? truncate(message) : "Unknown API error",
    status,
  );
}

function mapHttpStatusToCode(status: number): string {
  switch (status) {
    case 400: return "BAD_REQUEST";
    case 401: return "UNAUTHORIZED";
    case 403: return "FORBIDDEN";
    case 404: return "NOT_FOUND";
    case 429: return "RATE_LIMITED";
    default: return status >= 500 ? "SERVER_ERROR" : "HTTP_ERROR";
  }
}
