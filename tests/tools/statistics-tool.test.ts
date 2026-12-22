import { describe, it, expect, vi } from "vitest";
import { statisticsToolSchema, handleStatisticsTool } from "../../src/tools/statistics-tool.js";
import type { PancakeHttpClient } from "../../src/api-client/pancake-http-client.js";

describe("statistics tool (docs §12)", () => {
  it("GETs orders/statistics with start_date/end_date/group_by", async () => {
    const client = { get: vi.fn().mockResolvedValue({ data: { summary: {} } }) } as unknown as PancakeHttpClient;
    const args = statisticsToolSchema.parse({ action: "get", start_date: "100", end_date: 200, group_by: "status" });
    await handleStatisticsTool(args, client);
    expect(client.get).toHaveBeenCalledWith("orders/statistics", { start_date: 100, end_date: 200, group_by: "status" });
  });

  it("requires dates and restricts group_by", () => {
    expect(() => statisticsToolSchema.parse({ action: "get", start_date: 1 })).toThrow();
    expect(() => statisticsToolSchema.parse({ action: "get", start_date: 1, end_date: 2, group_by: "day" })).toThrow();
  });
});
