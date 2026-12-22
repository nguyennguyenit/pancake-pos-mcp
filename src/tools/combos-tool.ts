import { z } from "zod";
import type { PancakeHttpClient } from "../api-client/pancake-http-client.js";
import { formatPaginatedResult } from "../shared/pagination-helpers.js";
import { PaginationParams, ResourceIdSchema } from "../shared/schemas.js";
import { assertUpsertKeptId } from "../shared/upsert-guard.js";

// docs §2.13: create/update both POST with body wrapped in `combo_product`.
const ComboVariation = z.object({
  variation_id: z.string().describe("Product variation UUID included in combo"),
  product_id: z.string().describe("Parent product UUID of the variation"),
});

const BonusProduct = z.object({
  product_id: z.string().describe("Bonus product UUID"),
  variation_id: z.string().describe("Bonus product variation UUID"),
  quantity: z.coerce.number().int().min(1),
  discount_each_product: z.coerce.number().optional(),
});

const ComboOrderSource = z.object({
  key: z.string().describe('Order source code as string, e.g. "-1" (see order_sources table)'),
  account: z.string().nullable().optional(),
  page_id: z.string().nullable().optional(),
});

const ComboFields = {
  name: z.string().describe("Combo name"),
  custom_id: z.string().optional(),
  discount_amount: z.coerce.number().optional().describe("Discount amount (when is_use_percent=false)"),
  discount_by_percent: z.coerce.number().optional().describe("Discount percent (when is_use_percent=true)"),
  is_use_percent: z.boolean().optional(),
  is_free_shipping: z.boolean().optional(),
  is_variation: z.boolean().optional(),
  start_time: z.string().optional().describe("Start datetime, e.g. 2024-06-01T00:00:00"),
  end_time: z.string().optional().describe("End datetime, e.g. 2024-08-31T23:59:59"),
  order_types: z.array(z.string()).optional().describe('Applicable order types, e.g. ["all"]'),
  order_sources: z.array(ComboOrderSource).optional().describe('Applicable sources, e.g. [{"key":"-1","account":null,"page_id":null}]'),
  variations: z.array(ComboVariation).min(1).describe("Products included in combo"),
  bonus_products: z.array(BonusProduct).optional().describe("Free bonus items with combo"),
};

const ListAction = z.object({
  action: z.literal("list"),
  search: z.string().optional().describe("Search by combo name"),
  ...PaginationParams.shape,
});

const GetAction = z.object({
  action: z.literal("get"),
  combo_id: ResourceIdSchema.describe("Combo ID"),
});

const CreateAction = z.object({
  action: z.literal("create"),
  ...ComboFields,
});

const UpdateAction = z.object({
  action: z.literal("update"),
  combo_id: ResourceIdSchema.describe("Combo ID to update"),
  name: ComboFields.name.optional(),
  custom_id: ComboFields.custom_id,
  discount_amount: ComboFields.discount_amount,
  discount_by_percent: ComboFields.discount_by_percent,
  is_use_percent: ComboFields.is_use_percent,
  is_free_shipping: ComboFields.is_free_shipping,
  is_variation: ComboFields.is_variation,
  start_time: ComboFields.start_time,
  end_time: ComboFields.end_time,
  order_types: ComboFields.order_types,
  order_sources: ComboFields.order_sources,
  variations: ComboFields.variations.optional(),
  bonus_products: ComboFields.bonus_products,
});

const DeleteAction = z.object({
  action: z.literal("delete"),
  combo_id: ResourceIdSchema.describe("Combo ID to delete"),
});

export const combosToolSchema = z.discriminatedUnion("action", [
  ListAction,
  GetAction,
  CreateAction,
  UpdateAction,
  DeleteAction,
]);

export type CombosToolInput = z.infer<typeof combosToolSchema>;

export async function handleCombosTool(args: CombosToolInput, client: PancakeHttpClient) {
  switch (args.action) {
    case "list": {
      const { action, ...params } = args;
      const result = await client.getList("combo-products", params);
      return formatPaginatedResult(result);
    }
    case "get": {
      const result = await client.get(`combo-products/${args.combo_id}`);
      return result.data;
    }
    case "create": {
      const { action, ...combo_product } = args;
      const result = await client.post("combo-products", { combo_product });
      return result.data;
    }
    case "update": {
      // docs §2.13: single POST combo-products endpoint; id inside the wrapper selects the combo.
      // Combo ids are integers in the API (list response `"id": 282`), so send numeric ids as numbers.
      const { action, combo_id, ...fields } = args;
      const id = /^\d+$/.test(combo_id) ? Number(combo_id) : combo_id;
      const result = await client.post("combo-products", { combo_product: { id, ...fields } });
      assertUpsertKeptId("combo", combo_id, result.data);
      return result.data;
    }
    case "delete": {
      await client.delete(`combo-products/${args.combo_id}`);
      return { success: true, message: `Combo ${args.combo_id} deleted` };
    }
  }
}
