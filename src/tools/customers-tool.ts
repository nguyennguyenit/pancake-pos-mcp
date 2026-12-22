import { z } from "zod";
import type { PancakeHttpClient } from "../api-client/pancake-http-client.js";
import { formatPaginatedResult } from "../shared/pagination-helpers.js";
import { PaginationParams, ResourceIdSchema, VietnamAddressSchema } from "../shared/schemas.js";
import { assertUpsertKeptId } from "../shared/upsert-guard.js";

const ListAction = z.object({
  action: z.literal("list"),
  search: z.string().optional().describe("Search by customer name, phone, or email"),
  tags: z.array(z.string()).optional().describe("Filter by customer tags"),
  ...PaginationParams.shape,
});

const GetAction = z.object({
  action: z.literal("get"),
  customer_id: ResourceIdSchema.describe("Customer UUID"),
});

// Customer address: OLD format (province_id+district_id+commune_id) or NEW format
// (new_province_id+new_commune_id, post-2025-07-01). A new address needs one complete
// set; an existing address (`id` set) may update contact fields only.
const CustomerAddressSchema = VietnamAddressSchema.extend({
  id: ResourceIdSchema.optional().describe("Existing address UUID (when updating)"),
  address: z.string(),
  full_name: z.string(),
  phone_number: z.string(),
}).refine(
  (a) =>
    !!a.id ||
    !!(a.province_id && a.district_id && a.commune_id) ||
    !!(a.new_province_id && a.new_commune_id),
  {
    message:
      "New address needs a complete location: OLD (province_id + district_id + commune_id) or NEW (new_province_id + new_commune_id). Resolve IDs via lookup_address.",
  },
);

const CustomerFields = {
  name: z.string().describe("Customer full name"),
  phone_numbers: z.array(z.string()).min(1).describe("Phone numbers"),
  emails: z.array(z.string()).optional(),
  gender: z.enum(["male", "female", "other"]).optional(),
  date_of_birth: z.string().optional().describe("Date of birth (YYYY-MM-DD)"),
  reward_point: z.coerce.number().optional().describe("Reward points to set"),
  tags: z.array(z.string()).optional(),
  is_block: z.boolean().optional().describe("Block this customer"),
  level_id: ResourceIdSchema.optional().describe("Customer level UUID"),
  shop_customer_addresses: z.array(CustomerAddressSchema).optional().describe("Customer addresses"),
};

const CreateAction = z.object({
  action: z.literal("create"),
  ...CustomerFields,
});

// Docs §3.3: create AND update share POST /customers (body wrapped in `customer`);
// the existing customer is identified by `customer.id`.
const UpdateAction = z.object(CustomerFields).partial().extend({
  action: z.literal("update"),
  customer_id: ResourceIdSchema.describe("Customer UUID to update"),
});

const RewardHistoryAction = z.object({
  action: z.literal("reward_history"),
  customer_id: ResourceIdSchema.describe("Customer UUID"),
});

// Docs §3.5: POST customer-notes targets a conversation (conversation_id + page_id);
// there is no customer_id field in the body.
const AddNoteAction = z.object({
  action: z.literal("add_note"),
  conversation_id: z.string().min(1).describe("Conversation ID the note is attached to"),
  page_id: z.string().min(1).describe("Page ID of the conversation"),
  message: z.string().describe("Note message"),
  order_id: z.coerce.number().int().positive().optional().describe("Related order ID"),
  images: z
    .array(
      z.object({
        url: z.string(),
        name: z.string().optional(),
        preview_url: z.string().optional(),
        image_data: z
          .object({ height: z.coerce.number(), width: z.coerce.number() })
          .optional(),
      }),
    )
    .optional()
    .describe("Image attachments"),
});

export const customersToolSchema = z.discriminatedUnion("action", [
  ListAction,
  GetAction,
  CreateAction,
  UpdateAction,
  RewardHistoryAction,
  AddNoteAction,
]);

export type CustomersToolInput = z.infer<typeof customersToolSchema>;

export async function handleCustomersTool(args: CustomersToolInput, client: PancakeHttpClient) {
  switch (args.action) {
    case "list": {
      const { action, ...params } = args;
      const result = await client.getList("customers", params);
      return formatPaginatedResult(result);
    }
    case "get": {
      const result = await client.get(`customers/${args.customer_id}`);
      return result.data;
    }
    case "create": {
      const { action, ...body } = args;
      const result = await client.post("customers", { customer: body });
      return result.data;
    }
    case "update": {
      const { action, customer_id, ...body } = args;
      const result = await client.post("customers", { customer: { id: customer_id, ...body } });
      assertUpsertKeptId("customer", customer_id, result.data);
      return result.data;
    }
    case "reward_history": {
      const result = await client.get(`customers/${args.customer_id}/reward-point-history`);
      return result.data;
    }
    case "add_note": {
      const { action, ...body } = args;
      const result = await client.post("customer-notes", body);
      return result.data;
    }
  }
}
