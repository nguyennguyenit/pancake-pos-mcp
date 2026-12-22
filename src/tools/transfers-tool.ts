import { z } from "zod";
import type { PancakeHttpClient } from "../api-client/pancake-http-client.js";
import { formatPaginatedResult } from "../shared/pagination-helpers.js";
import { PaginationParams, ResourceIdSchema } from "../shared/schemas.js";

// docs §2.9: POST warehouse-transfers with body wrapped in `transfer`. Other actions kept per
// docs/pancake-api-complete-taxonomy.md.
const TransferItem = z.object({
  variation_id: z.string().describe("Product variation UUID"),
  quantity: z.coerce.number().int().min(1),
});

const ListAction = z.object({
  action: z.literal("list"),
  from_warehouse_id: z.string().optional().describe("Filter by source warehouse UUID"),
  to_warehouse_id: z.string().optional().describe("Filter by destination warehouse UUID"),
  ...PaginationParams.shape,
});

const GetAction = z.object({
  action: z.literal("get"),
  transfer_id: ResourceIdSchema.describe("Transfer ID"),
});

const CreateAction = z.object({
  action: z.literal("create"),
  from_warehouse_id: z.string().describe("Source warehouse UUID"),
  to_warehouse_ids: z.array(z.string()).min(1).describe("Destination warehouse UUIDs"),
  items: z.array(TransferItem).min(1).describe("Items to transfer"),
  shipping_fee: z.coerce.number().optional(),
  note: z.string().optional(),
  inserted_at: z.string().optional().describe("Transfer datetime, e.g. 2025-03-11T09:24:42"),
  images: z.array(z.string()).optional().describe("Image URLs"),
});

const UpdateAction = z.object({
  action: z.literal("update"),
  transfer_id: ResourceIdSchema.describe("Transfer ID to update"),
  status: z.coerce.number().int().optional().describe("Transfer status"),
  note: z.string().optional(),
  shipping_fee: z.coerce.number().optional(),
  items: z.array(TransferItem).optional(),
});

const DeleteAction = z.object({
  action: z.literal("delete"),
  transfer_id: ResourceIdSchema.describe("Transfer ID to delete"),
});

export const transfersToolSchema = z.discriminatedUnion("action", [
  ListAction,
  GetAction,
  CreateAction,
  UpdateAction,
  DeleteAction,
]);

export type TransfersToolInput = z.infer<typeof transfersToolSchema>;

export async function handleTransfersTool(args: TransfersToolInput, client: PancakeHttpClient) {
  switch (args.action) {
    case "list": {
      const { action, ...params } = args;
      const result = await client.getList("warehouse-transfers", params);
      return formatPaginatedResult(result);
    }
    case "get": {
      const result = await client.get(`warehouse-transfers/${args.transfer_id}`);
      return result.data;
    }
    case "create": {
      const { action, ...transfer } = args;
      const result = await client.post("warehouse-transfers", { transfer });
      return result.data;
    }
    case "update": {
      const { action, transfer_id, ...transfer } = args;
      const result = await client.put(`warehouse-transfers/${transfer_id}`, { transfer });
      return result.data;
    }
    case "delete": {
      await client.delete(`warehouse-transfers/${args.transfer_id}`);
      return { success: true, message: `Transfer ${args.transfer_id} deleted` };
    }
  }
}
