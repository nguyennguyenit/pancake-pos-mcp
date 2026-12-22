import { PancakeApiError } from "./error-handler.js";

/**
 * Pancake documents a single POST endpoint for both create and update of some
 * resources (customers §3.3, combo-products §2.13), selecting the record by the
 * `id` inside the body. If the API ever ignores that id, the "update" silently
 * creates a new record. Detect that from the response and fail loudly with the
 * new record's id so the duplicate can be cleaned up.
 */
export function assertUpsertKeptId(entity: string, requestedId: string | number, data: unknown): void {
  const returnedId = data && typeof data === "object" && "id" in data ? data.id : undefined;
  if (returnedId == null) return; // response carries no id: nothing to compare
  if (String(returnedId) === String(requestedId)) return;
  throw new PancakeApiError(
    "UPSERT_CREATED_NEW_RECORD",
    `Update of ${entity} ${requestedId} returned a different ${entity} (id ${String(returnedId)}): ` +
      `Pancake likely created a new record instead of updating. Verify and delete the duplicate if needed.`,
    502,
  );
}
