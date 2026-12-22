import { describe, it, expect, vi } from "vitest";
import { customersToolSchema, handleCustomersTool } from "../../src/tools/customers-tool.js";
import type { PancakeHttpClient } from "../../src/api-client/pancake-http-client.js";

function mockClient(): PancakeHttpClient {
  return {
    get: vi.fn().mockResolvedValue({ data: {}, success: true }),
    getList: vi.fn(),
    post: vi.fn().mockResolvedValue({ data: { id: "c1" }, success: true }),
    put: vi.fn(),
    delete: vi.fn(),
  } as unknown as PancakeHttpClient;
}

const newAddr = {
  full_name: "A",
  phone_number: "0900000000",
  address: "1 Street",
  new_province_id: "84_VN132",
  new_commune_id: "84_VN13201",
};

describe("customers tool", () => {
  it("has no delete action", () => {
    expect(customersToolSchema.safeParse({ action: "delete", customer_id: "c1" }).success).toBe(false);
  });

  it("rejects path-unsafe customer_id", () => {
    expect(customersToolSchema.safeParse({ action: "get", customer_id: "../x" }).success).toBe(false);
    expect(customersToolSchema.safeParse({ action: "reward_history", customer_id: "a/b" }).success).toBe(false);
  });

  it("address accepts NEW format, OLD full set; rejects partial", () => {
    const base = { action: "create", name: "N", phone_numbers: ["0900000000"] };
    expect(customersToolSchema.safeParse({ ...base, shop_customer_addresses: [newAddr] }).success).toBe(true);
    expect(
      customersToolSchema.safeParse({
        ...base,
        shop_customer_addresses: [
          { full_name: "A", phone_number: "1", address: "x", province_id: "1", district_id: "2", commune_id: "3" },
        ],
      }).success,
    ).toBe(true);
    expect(
      customersToolSchema.safeParse({
        ...base,
        shop_customer_addresses: [
          { full_name: "A", phone_number: "1", address: "x", province_id: "1", district_id: "2" },
        ],
      }).success,
    ).toBe(false);
    // Existing address (by id): contact-only update needs no location set.
    expect(
      customersToolSchema.safeParse({
        action: "update",
        customer_id: "c1",
        shop_customer_addresses: [{ id: "addr-1", full_name: "A", phone_number: "2", address: "x" }],
      }).success,
    ).toBe(true);
  });

  it("update posts to customers with customer.id (docs §3.3 has no PUT route)", async () => {
    const client = mockClient();
    await handleCustomersTool(
      customersToolSchema.parse({ action: "update", customer_id: "c1", name: "New" }),
      client,
    );
    expect(client.post).toHaveBeenCalledWith("customers", { customer: { id: "c1", name: "New" } });
    expect(client.put).not.toHaveBeenCalled();
  });

  it("update fails loudly when the API returns a different customer (upsert created a new record)", async () => {
    const client = mockClient();
    vi.mocked(client.post).mockResolvedValue({ data: { id: "c-new" }, success: true });
    await expect(
      handleCustomersTool(customersToolSchema.parse({ action: "update", customer_id: "c1", name: "New" }), client),
    ).rejects.toMatchObject({ code: "UPSERT_CREATED_NEW_RECORD" });
  });

  it("add_note requires conversation_id + page_id and sends no customer_id", async () => {
    expect(customersToolSchema.safeParse({ action: "add_note", message: "m" }).success).toBe(false);
    const client = mockClient();
    await handleCustomersTool(
      customersToolSchema.parse({
        action: "add_note",
        customer_id: "c1",
        conversation_id: "cv",
        page_id: "pg",
        message: "m",
      }),
      client,
    );
    expect(client.post).toHaveBeenCalledWith("customer-notes", {
      conversation_id: "cv",
      page_id: "pg",
      message: "m",
    });
  });
});
