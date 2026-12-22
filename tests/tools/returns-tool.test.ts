import { describe, it, expect, vi } from "vitest";
import { returnsToolSchema, handleReturnsTool } from "../../src/tools/returns-tool.js";
import type { PancakeHttpClient } from "../../src/api-client/pancake-http-client.js";

describe("returns tool (docs §7)", () => {
  it("create posts docs-shaped body to order-returns", async () => {
    const client = { post: vi.fn().mockResolvedValue({ data: {} }) } as unknown as PancakeHttpClient;
    const body = {
      order_id_to_returned: 109502,
      returned_items: [{ product_id: "p1", variation_id: "v1", returned_quantity: 1 }],
      discount: 0,
      returned_fee: 0,
      warehouse_id: "w",
      is_exchange: true,
      exchange_items: [{ product_id: "p1", variation_id: "v2", quantity: 2 }],
    };
    await handleReturnsTool(returnsToolSchema.parse({ action: "create", ...body }), client);
    expect(client.post).toHaveBeenCalledWith("order-returns", body);
  });

  it("requires product_id and returned_quantity on returned items", () => {
    const base = { action: "create", order_id_to_returned: 1, warehouse_id: "w" };
    expect(() => returnsToolSchema.parse({ ...base, returned_items: [{ variation_id: "v", quantity: 1 }] })).toThrow();
  });
});
