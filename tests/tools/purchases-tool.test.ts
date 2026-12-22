import { describe, it, expect, vi } from "vitest";
import { purchasesToolSchema, handlePurchasesTool } from "../../src/tools/purchases-tool.js";
import type { PancakeHttpClient } from "../../src/api-client/pancake-http-client.js";

function mockClient(): PancakeHttpClient {
  return {
    get: vi.fn().mockResolvedValue({ data: {} }),
    getList: vi.fn(),
    post: vi.fn().mockResolvedValue({ data: {} }),
    put: vi.fn().mockResolvedValue({ data: {} }),
    delete: vi.fn().mockResolvedValue({}),
  } as unknown as PancakeHttpClient;
}

describe("purchases tool (docs §2.7)", () => {
  it("create posts `purchase` wrapper with documented fields", async () => {
    const client = mockClient();
    const args = purchasesToolSchema.parse({
      action: "create",
      supplier_products_id: 293,
      warehouse_id: "w1",
      status: 0,
      received_at: "2023-09-21T00:00:00",
      transport_fee: 10000,
      items: [{ variation_id: "v1", quantity: 10, imported_price: 200000, selling_status: "good" }],
    });
    await handlePurchasesTool(args, client);
    expect(client.post).toHaveBeenCalledWith("purchases", {
      purchase: {
        supplier_products_id: 293,
        warehouse_id: "w1",
        status: 0,
        received_at: "2023-09-21T00:00:00",
        transport_fee: 10000,
        items: [{ variation_id: "v1", quantity: 10, imported_price: 200000, selling_status: "good" }],
      },
    });
  });

  it("create requires supplier_products_id, received_at and imported_price", () => {
    const base = { action: "create", warehouse_id: "w", status: 0, received_at: "x", supplier_products_id: 1, items: [{ variation_id: "v", quantity: 1, imported_price: 1 }] };
    expect(() => purchasesToolSchema.parse(base)).not.toThrow();
    expect(() => purchasesToolSchema.parse({ ...base, supplier_products_id: undefined })).toThrow();
    expect(() => purchasesToolSchema.parse({ ...base, received_at: undefined })).toThrow();
    expect(() => purchasesToolSchema.parse({ ...base, items: [{ variation_id: "v", quantity: 1 }] })).toThrow();
  });

  it("update puts wrapped body to purchases/{id}", async () => {
    const client = mockClient();
    await handlePurchasesTool(purchasesToolSchema.parse({ action: "update", purchase_id: "5", status: 1, note: "ok" }), client);
    expect(client.put).toHaveBeenCalledWith("purchases/5", { purchase: { status: 1, note: "ok" } });
  });
});
