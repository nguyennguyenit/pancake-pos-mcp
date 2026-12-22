import { z } from "zod";
import type { PancakeHttpClient } from "../api-client/pancake-http-client.js";
import { formatPaginatedResult } from "../shared/pagination-helpers.js";
import { PaginationParams, ResourceIdSchema } from "../shared/schemas.js";
import { project } from "../shared/response-projection.js";
import { PancakeApiError } from "../shared/error-handler.js";
import {
  PRODUCT_COMPACT_MASK,
  PRODUCT_VARIATIONS_MASK,
} from "../shared/compact-masks.js";

const VerbositySchema = z
  .enum(["compact", "full"])
  .optional()
  .describe(
    "Response detail level. 'compact' (default) strips images/SEO/audit fields (~70% smaller). 'full' returns raw Pancake response.",
  );

const ListAction = z.object({
  action: z.literal("list"),
  search: z.string().optional().describe("Search by product name, custom_id, or barcode"),
  category_ids: z.array(z.coerce.number().int()).optional().describe("Filter by category IDs"),
  tag_ids: z.array(z.coerce.number().int()).optional().describe("Filter by tag IDs"),
  type: z.enum(["product", "combo", "service"]).optional().describe("Product type filter"),
  verbosity: VerbositySchema,
  ...PaginationParams.shape,
});

const GetAction = z.object({
  action: z.literal("get"),
  product_id: ResourceIdSchema.describe("Product UUID"),
  verbosity: VerbositySchema,
});

const VariationFieldSchema = z.object({
  name: z.string(),
  value: z.string(),
});

// Variation payload per docs §2.3 (product.variations[]). fields + retail_price required.
const VariationShape = {
  fields: z.array(VariationFieldSchema).min(1).describe("Variation attributes, e.g. [{name:'Màu',value:'Trắng'}]"),
  custom_id: z.string().optional().describe("Variation custom ID / SKU"),
  barcode: z.string().optional(),
  images: z.array(z.string()).optional().describe("Variation image URLs"),
  weight: z.coerce.number().optional().describe("Weight in grams"),
  retail_price: z.coerce.number().describe("Retail price"),
  price_at_counter: z.coerce.number().optional(),
  wholesale_price: z.coerce.number().optional(),
  last_imported_price: z.coerce.number().optional().describe("Last imported (cost) price"),
  is_hidden: z.boolean().optional(),
  is_sell_negative_variation: z.boolean().optional().describe("Allow selling below zero stock"),
};
const NewVariationSchema = z.object(VariationShape);

// Update variation (docs §2.4): with `id` → update that variation; without `id` → create a new one
// (then fields + retail_price are required). Variations not sent are kept untouched.
const UpdateVariationSchema = z
  .object(VariationShape)
  .partial()
  .extend({
    id: ResourceIdSchema.optional().describe("Existing variation UUID; omit to create a new variation"),
    is_removed: z.boolean().optional().describe("Set true to remove the variation"),
  })
  .refine((v) => v.id !== undefined || (v.fields !== undefined && v.retail_price !== undefined), {
    message: "A variation without id creates a new one and requires fields + retail_price",
  });

const ProductAttributeSchema = z.object({
  name: z.string(),
  values: z.array(z.string()),
});

const VariationWarehouseSchema = z.object({
  variation_custom_id: z.string().optional().describe("Create only: references variations[].custom_id"),
  variation_id: ResourceIdSchema.optional().describe("Update only: existing variation UUID"),
  warehouse_id: ResourceIdSchema,
  remain_quantity: z.coerce.number(),
  batch_position: z.string().optional(),
  shelf_position: z.string().optional(),
});

// Product-level fields shared by create/update (docs §2.3 / §2.4).
const ProductShape = {
  custom_id: z.string().optional().describe("Custom product ID / SKU"),
  type: z.string().optional().describe("Product type (default 'product')"),
  description: z.string().optional(),
  note_product: z.string().optional().describe("Internal note"),
  category_ids: z.array(z.coerce.number().int()).optional(),
  tags: z.array(z.coerce.number().int()).optional().describe("Tag IDs"),
  brand_id: ResourceIdSchema.optional().describe("Brand UUID"),
  supplier_product_ids: z.array(z.coerce.number().int()).optional(),
  product_links: z.array(z.string()).optional(),
  is_published: z.boolean().optional(),
  weight: z.coerce.number().optional().describe("Weight in grams"),
  warranty_period: z.coerce.number().optional().describe("Warranty months"),
  lifecycle_days: z.coerce.number().optional(),
  limit_quantity_to_warn: z.coerce.number().optional(),
  warning_by_variation: z.boolean().optional(),
  product_attributes: z.array(ProductAttributeSchema).optional(),
  variations_warehouses: z.array(VariationWarehouseSchema).optional().describe("Per-warehouse stock"),
};

const CreateAction = z.object({
  action: z.literal("create"),
  name: z.string().describe("Product name"),
  ...ProductShape,
  variations: z.array(NewVariationSchema).min(1).describe("Variations (required, ≥1)"),
});

const UpdateAction = z.object({
  action: z.literal("update"),
  product_id: ResourceIdSchema.describe("Product UUID to update"),
  name: z.string().optional(),
  ...ProductShape,
  variations: z.array(UpdateVariationSchema).optional().describe(
    "Variations with id are updated, without id are created; variations not listed are kept.",
  ),
});

const DeleteAction = z.object({
  action: z.literal("delete"),
  product_id: ResourceIdSchema.describe("Product UUID to delete"),
});

const ListVariationsAction = z.object({
  action: z.literal("list_variations"),
  product_id: ResourceIdSchema.describe("Product UUID"),
  verbosity: VerbositySchema,
});

const CreateVariationAction = z.object({
  action: z.literal("create_variation"),
  product_id: ResourceIdSchema.describe("Product UUID to add variation to"),
  ...VariationShape,
});

export const productsToolSchema = z.discriminatedUnion("action", [
  ListAction,
  GetAction,
  CreateAction,
  UpdateAction,
  DeleteAction,
  ListVariationsAction,
  CreateVariationAction,
]);

export type ProductsToolInput = z.infer<typeof productsToolSchema>;

export async function handleProductsTool(args: ProductsToolInput, client: PancakeHttpClient) {
  switch (args.action) {
    case "list": {
      const { action, verbosity, ...params } = args;
      const result = await client.getList("products", params);
      const formatted = formatPaginatedResult(result);
      if (Array.isArray(formatted.data)) {
        formatted.data = formatted.data.map((p) =>
          project(p, PRODUCT_COMPACT_MASK, verbosity),
        );
      }
      return formatted;
    }
    case "get": {
      const result = await client.get(`products/${args.product_id}`);
      return project(result.data, PRODUCT_COMPACT_MASK, args.verbosity);
    }
    case "create": {
      const { action, ...body } = args;
      const result = await client.post("products", { product: body });
      return result.data;
    }
    case "update": {
      const { action, product_id, ...body } = args;
      // Fields renamed/removed by the docs alignment (e.g. top-level retail_price) are
      // stripped before this point; refuse an update that would send nothing.
      if (Object.values(body).every((v) => v === undefined)) {
        throw new PancakeApiError(
          "VALIDATION_ERROR",
          "Nothing to update: pass at least one product field. Prices live on variations[] (retail_price etc.).",
          400,
        );
      }
      const result = await client.put(`products/${product_id}`, { product: body });
      return result.data;
    }
    case "delete": {
      await client.delete(`products/${args.product_id}`);
      return { success: true, message: `Product ${args.product_id} deleted` };
    }
    case "list_variations": {
      // Pancake POS does not expose /products/{id}/variations as a sub-resource
      // (verified 2026-05-06: returns 404). Variations live embedded in the
      // product GET response, so we fetch the product and project the array.
      const result = await client.get<{ variations?: unknown[] }>(`products/${args.product_id}`);
      const variations = result.data.variations ?? [];
      return {
        data: variations.map((v) => project(v, PRODUCT_VARIATIONS_MASK, args.verbosity)),
      };
    }
    case "create_variation": {
      const { action, product_id, ...body } = args;
      // No /variations sub-resource exists. Docs §2.4: a variation without `id` in
      // PUT products/{id} is created, and variations not sent are kept as-is.
      const result = await client.put(`products/${product_id}`, { product: { variations: [body] } });
      return result.data;
    }
  }
}
