import { describe, expect, it, vi } from "vitest";
import type { PancakeHttpClient } from "../src/api-client/pancake-http-client.js";
import { SORT_OPTIONS } from "../src/resources/reference-data-resources.js";
import { ORDER_SORT_VALUES } from "../src/shared/sort-options.js";

const fakeClient = (get: () => Promise<unknown>) => ({ get: vi.fn(get) }) as unknown as PancakeHttpClient;

describe("sort-options resource", () => {
  it("is derived from ORDER_SORT_VALUES and includes the documented extras", () => {
    expect(SORT_OPTIONS.map((o) => o.value)).toEqual([...ORDER_SORT_VALUES]);
    for (const v of ["estimate_delivery_date_desc", "estimate_delivery_date_asc", "order_source_desc", "order_source_asc"]) {
      expect(ORDER_SORT_VALUES).toContain(v);
    }
  });
});

describe("getShippingPartners", () => {
  it("propagates errors, does not cache failures or non-arrays, then caches success", async () => {
    vi.resetModules();
    const { getShippingPartners } = await import("../src/resources/reference-data-resources.js");

    const failing = fakeClient(() => Promise.reject(new Error("upstream down")));
    await expect(getShippingPartners(failing)).rejects.toThrow("upstream down");

    const bad = fakeClient(() => Promise.resolve({ success: true, data: { not: "array" } }));
    await expect(getShippingPartners(bad)).rejects.toThrow(/not an array/);

    const good = fakeClient(() => Promise.resolve({ success: true, data: [{ id: 1 }] }));
    expect(await getShippingPartners(good)).toEqual([{ id: 1 }]);
    expect(await getShippingPartners(failing)).toEqual([{ id: 1 }]); // cached
  });
});
