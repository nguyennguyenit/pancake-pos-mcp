import { describe, it, expect, vi } from "vitest";
import { transfersToolSchema, handleTransfersTool } from "../../src/tools/transfers-tool.js";
import type { PancakeHttpClient } from "../../src/api-client/pancake-http-client.js";

describe("transfers tool (docs §2.9)", () => {
  it("create posts `transfer` wrapper to warehouse-transfers", async () => {
    const client = { post: vi.fn().mockResolvedValue({ data: {} }) } as unknown as PancakeHttpClient;
    const args = transfersToolSchema.parse({
      action: "create",
      from_warehouse_id: "a",
      to_warehouse_ids: ["b"],
      shipping_fee: 20000,
      note: "n",
      inserted_at: "2025-03-11T09:24:42",
      images: ["https://x/y.jpg"],
      items: [{ variation_id: "v", quantity: 5 }],
    });
    await handleTransfersTool(args, client);
    expect(client.post).toHaveBeenCalledWith("warehouse-transfers", {
      transfer: {
        from_warehouse_id: "a",
        to_warehouse_ids: ["b"],
        shipping_fee: 20000,
        note: "n",
        inserted_at: "2025-03-11T09:24:42",
        images: ["https://x/y.jpg"],
        items: [{ variation_id: "v", quantity: 5 }],
      },
    });
  });

  it("rejects old source/destination fields-only create", () => {
    expect(() =>
      transfersToolSchema.parse({ action: "create", source_warehouse_id: "a", destination_warehouse_id: "b", items: [{ variation_id: "v", quantity: 1 }] }),
    ).toThrow();
  });
});
