import { z } from "zod";
import type { PancakeHttpClient } from "../api-client/pancake-http-client.js";
import { formatPaginatedResult } from "../shared/pagination-helpers.js";
import { PaginationParams, ResourceIdSchema } from "../shared/schemas.js";

// docs §2.10: only POST /stocktakings is documented. list/get/update/delete are kept
// because docs/pancake-api-complete-taxonomy.md lists them for the stocktaking resource;
// they use the documented `stocktakings` path and the same `stocktaking` body wrapper.
const StocktakingItem = z.object({
  variation_id: z.string().describe("Product variation UUID"),
  changed_quantity: z.coerce
    .number()
    .int()
    .describe("Signed DELTA vs. current stock (+ adds stock, - removes stock), NOT the absolute counted quantity"),
});

const StocktakingBy = z.enum(["category_ids", "supplier_ids", "brand_ids"]);

const ListAction = z.object({
  action: z.literal("list"),
  warehouse_id: z.string().optional().describe("Filter by warehouse UUID"),
  ...PaginationParams.shape,
});

const GetAction = z.object({
  action: z.literal("get"),
  stocktaking_id: ResourceIdSchema.describe("Stocktaking ID"),
});

const CreateAction = z.object({
  action: z.literal("create"),
  warehouse_id: z.string().describe("Warehouse UUID to count"),
  status: z.coerce.number().int().min(0).max(1).describe("0: not approved, 1: approved"),
  items: z.array(StocktakingItem).min(1).describe("Items with signed changed_quantity deltas"),
  note: z.string().optional(),
  stocktaking_at: z.string().optional().describe("Stocktaking datetime, e.g. 2023-10-11T10:38:34"),
  stocktaking_by: StocktakingBy.optional().describe("Filter type the count was taken by"),
  stocktaking_by_value: z.array(z.string()).optional().describe("Filter values for stocktaking_by"),
});

const UpdateAction = z.object({
  action: z.literal("update"),
  stocktaking_id: ResourceIdSchema.describe("Stocktaking ID to update"),
  // The 0..1 range documented in §2.10 applies to create; later transitions use other codes.
  status: z.coerce.number().int().optional().describe("Stocktaking status code"),
  note: z.string().optional(),
  items: z.array(StocktakingItem).optional(),
});

const DeleteAction = z.object({
  action: z.literal("delete"),
  stocktaking_id: ResourceIdSchema.describe("Stocktaking ID to delete"),
});

export const stocktakingToolSchema = z.discriminatedUnion("action", [
  ListAction,
  GetAction,
  CreateAction,
  UpdateAction,
  DeleteAction,
]);

export type StocktakingToolInput = z.infer<typeof stocktakingToolSchema>;

export async function handleStocktakingTool(args: StocktakingToolInput, client: PancakeHttpClient) {
  switch (args.action) {
    case "list": {
      const { action, ...params } = args;
      const result = await client.getList("stocktakings", params);
      return formatPaginatedResult(result);
    }
    case "get": {
      const result = await client.get(`stocktakings/${args.stocktaking_id}`);
      return result.data;
    }
    case "create": {
      const { action, ...stocktaking } = args;
      const result = await client.post("stocktakings", { stocktaking });
      return result.data;
    }
    case "update": {
      const { action, stocktaking_id, ...stocktaking } = args;
      const result = await client.put(`stocktakings/${stocktaking_id}`, { stocktaking });
      return result.data;
    }
    case "delete": {
      await client.delete(`stocktakings/${args.stocktaking_id}`);
      return { success: true, message: `Stocktaking ${args.stocktaking_id} deleted` };
    }
  }
}
