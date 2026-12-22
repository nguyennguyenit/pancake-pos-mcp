import { describe, it, expect, vi } from "vitest";
import { stocktakingToolSchema, handleStocktakingTool } from "../../src/tools/stocktaking-tool.js";
import type { PancakeHttpClient } from "../../src/api-client/pancake-http-client.js";

function mockClient(): PancakeHttpClient {
  return {
    get: vi.fn().mockResolvedValue({ data: {} }),
    getList: vi.fn(),
    post: vi.fn().mockResolvedValue({ data: { ok: 1 } }),
    put: vi.fn().mockResolvedValue({ data: {} }),
    delete: vi.fn().mockResolvedValue({}),
  } as unknown as PancakeHttpClient;
}

describe("stocktaking tool (docs §2.10)", () => {
  it("create posts wrapped body to stocktakings with changed_quantity deltas", async () => {
    const client = mockClient();
    const args = stocktakingToolSchema.parse({
      action: "create",
      warehouse_id: "w1",
      status: 0,
      note: "n",
      stocktaking_at: "2023-10-11T10:38:34",
      stocktaking_by: "category_ids",
      stocktaking_by_value: ["1315"],
      items: [{ variation_id: "v1", changed_quantity: -1 }],
    });
    await handleStocktakingTool(args, client);
    expect(client.post).toHaveBeenCalledWith("stocktakings", {
      stocktaking: {
        warehouse_id: "w1",
        status: 0,
        note: "n",
        stocktaking_at: "2023-10-11T10:38:34",
        stocktaking_by: "category_ids",
        stocktaking_by_value: ["1315"],
        items: [{ variation_id: "v1", changed_quantity: -1 }],
      },
    });
  });

  it("create requires status and rejects actual_quantity-only items", () => {
    expect(() =>
      stocktakingToolSchema.parse({ action: "create", warehouse_id: "w", items: [{ variation_id: "v", changed_quantity: 1 }] }),
    ).toThrow();
    expect(() =>
      stocktakingToolSchema.parse({ action: "create", warehouse_id: "w", status: 0, items: [{ variation_id: "v", actual_quantity: 1 }] }),
    ).toThrow();
  });

  it("rejects path-traversal ids", () => {
    expect(() => stocktakingToolSchema.parse({ action: "get", stocktaking_id: "../x" })).toThrow();
  });
});
