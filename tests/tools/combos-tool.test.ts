import { describe, it, expect, vi } from "vitest";
import { combosToolSchema, handleCombosTool } from "../../src/tools/combos-tool.js";
import type { PancakeHttpClient } from "../../src/api-client/pancake-http-client.js";

function mockClient(): PancakeHttpClient {
  return {
    post: vi.fn().mockResolvedValue({ data: {} }),
    put: vi.fn(),
  } as unknown as PancakeHttpClient;
}

const combo = {
  name: "Combo mùa hè",
  custom_id: "COMBO001",
  discount_amount: 50000,
  is_use_percent: false,
  is_free_shipping: true,
  is_variation: true,
  start_time: "2024-06-01T00:00:00",
  end_time: "2024-08-31T23:59:59",
  order_types: ["all"],
  order_sources: [{ key: "-1", account: null, page_id: null }],
  variations: [{ variation_id: "v1", product_id: "p1" }],
  bonus_products: [{ product_id: "p2", variation_id: "v2", quantity: 1, discount_each_product: 0 }],
};

describe("combos tool (docs §2.13)", () => {
  it("create POSTs `combo_product` wrapper", async () => {
    const client = mockClient();
    await handleCombosTool(combosToolSchema.parse({ action: "create", ...combo }), client);
    expect(client.post).toHaveBeenCalledWith("combo-products", { combo_product: combo });
  });

  it("update also POSTs (docs define POST for create & update) with a numeric id, never PUT", async () => {
    const client = mockClient();
    await handleCombosTool(combosToolSchema.parse({ action: "update", combo_id: "9", name: "x" }), client);
    expect(client.post).toHaveBeenCalledWith("combo-products", { combo_product: { id: 9, name: "x" } });
    expect(client.put).not.toHaveBeenCalled();
  });

  it("update fails loudly when the API returns a different combo (upsert created a new record)", async () => {
    const client = mockClient();
    vi.mocked(client.post).mockResolvedValue({ data: { id: 777 }, success: true });
    await expect(
      handleCombosTool(combosToolSchema.parse({ action: "update", combo_id: "9", name: "x" }), client),
    ).rejects.toMatchObject({ code: "UPSERT_CREATED_NEW_RECORD" });
  });

  it("rejects numeric order_sources and unix timestamps", () => {
    expect(() => combosToolSchema.parse({ action: "create", ...combo, order_sources: [1] })).toThrow();
    expect(() => combosToolSchema.parse({ action: "create", ...combo, start_time: 1700000000 })).toThrow();
  });

  it("variations require product_id", () => {
    expect(() => combosToolSchema.parse({ action: "create", name: "n", variations: [{ variation_id: "v" }] })).toThrow();
  });
});
