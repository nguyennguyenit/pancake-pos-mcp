import { z } from "zod";
import type { PancakeHttpClient } from "../api-client/pancake-http-client.js";
import { formatPaginatedResult } from "../shared/pagination-helpers.js";
import { PaginationParams, DateRangeParams, ResourceIdSchema } from "../shared/schemas.js";

// docs §2.7: bodies are wrapped in `purchase`. Only POST is documented; get/update/delete/list are
// kept per docs/pancake-api-complete-taxonomy.md (PUT/DELETE purchases/{id}).
const PurchaseItem = z.object({
  variation_id: z.string().describe("Product variation UUID"),
  quantity: z.coerce.number().min(0).describe("Quantity"),
  imported_price: z.coerce.number().describe("Import price per unit"),
  gross_price: z.coerce.number().optional().describe("Original price"),
  discount: z.coerce.number().optional().describe("Item discount"),
  note_purchase: z.string().optional(),
  selling_status: z.enum(["good", "bad"]).optional().describe("Goods condition"),
});

const PurchaseFields = {
  supplier_products_id: z.coerce.number().int().describe("Supplier ID (int)"),
  warehouse_id: z.string().describe("Destination warehouse UUID"),
  status: z.coerce.number().int().min(0).max(1).describe("0: not approved, 1: approved"),
  received_at: z.string().describe("Receive datetime, e.g. 2023-09-21T00:00:00"),
  note: z.string().optional(),
  transport_fee: z.coerce.number().optional(),
  discount: z.coerce.number().optional().describe("Total discount on purchase"),
  prepaid_debt: z.coerce.number().optional().describe("Amount already paid"),
  auto_create_debts: z.boolean().optional(),
  not_create_transaction: z.boolean().optional(),
  tags: z.array(z.coerce.number().int()).optional(),
  images: z.array(z.string()).optional().describe("Invoice image URLs"),
  items: z.array(PurchaseItem).min(1).describe("Items to purchase"),
};

const ListAction = z.object({
  action: z.literal("list"),
  search: z.string().optional(),
  supplier_id: z.string().optional().describe("Filter by supplier ID"),
  warehouse_id: z.string().optional().describe("Filter by warehouse UUID"),
  ...PaginationParams.shape,
  ...DateRangeParams.shape,
});

const GetAction = z.object({
  action: z.literal("get"),
  purchase_id: ResourceIdSchema.describe("Purchase order ID"),
});

const CreateAction = z.object({
  action: z.literal("create"),
  ...PurchaseFields,
});

const UpdateAction = z.object({
  action: z.literal("update"),
  purchase_id: ResourceIdSchema.describe("Purchase order ID to update"),
  supplier_products_id: PurchaseFields.supplier_products_id.optional(),
  warehouse_id: PurchaseFields.warehouse_id.optional(),
  // The 0..1 range documented in §2.7 applies to create; later transitions use other codes.
  status: z.coerce.number().int().optional().describe("Purchase status code"),
  received_at: PurchaseFields.received_at.optional(),
  note: PurchaseFields.note,
  transport_fee: PurchaseFields.transport_fee,
  discount: PurchaseFields.discount,
  prepaid_debt: PurchaseFields.prepaid_debt,
  auto_create_debts: PurchaseFields.auto_create_debts,
  not_create_transaction: PurchaseFields.not_create_transaction,
  tags: PurchaseFields.tags,
  images: PurchaseFields.images,
  items: PurchaseFields.items.optional(),
});

const DeleteAction = z.object({
  action: z.literal("delete"),
  purchase_id: ResourceIdSchema.describe("Purchase order ID to delete"),
});

export const purchasesToolSchema = z.discriminatedUnion("action", [
  ListAction,
  GetAction,
  CreateAction,
  UpdateAction,
  DeleteAction,
]);

export type PurchasesToolInput = z.infer<typeof purchasesToolSchema>;

export async function handlePurchasesTool(args: PurchasesToolInput, client: PancakeHttpClient) {
  switch (args.action) {
    case "list": {
      const { action, ...params } = args;
      const result = await client.getList("purchases", params);
      return formatPaginatedResult(result);
    }
    case "get": {
      const result = await client.get(`purchases/${args.purchase_id}`);
      return result.data;
    }
    case "create": {
      const { action, ...purchase } = args;
      const result = await client.post("purchases", { purchase });
      return result.data;
    }
    case "update": {
      const { action, purchase_id, ...purchase } = args;
      const result = await client.put(`purchases/${purchase_id}`, { purchase });
      return result.data;
    }
    case "delete": {
      await client.delete(`purchases/${args.purchase_id}`);
      return { success: true, message: `Purchase ${args.purchase_id} deleted` };
    }
  }
}
