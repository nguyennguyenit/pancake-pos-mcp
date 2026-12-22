import { z } from "zod";
import type { PancakeHttpClient } from "../api-client/pancake-http-client.js";

// docs §12: GET /orders/statistics, start_date/end_date required (unix), group_by date|status|source.
const GetStatisticsAction = z.object({
  action: z.literal("get"),
  start_date: z.coerce.number().int().describe("Start date (unix timestamp, required)"),
  end_date: z.coerce.number().int().describe("End date (unix timestamp, required)"),
  group_by: z.enum(["date", "status", "source"]).optional().describe("Group results by date, status, or source"),
});

export const statisticsToolSchema = z.discriminatedUnion("action", [
  GetStatisticsAction,
]);

export type StatisticsToolInput = z.infer<typeof statisticsToolSchema>;

export async function handleStatisticsTool(args: StatisticsToolInput, client: PancakeHttpClient) {
  const { action, ...params } = args;
  const result = await client.get("orders/statistics", params);
  return result.data;
}
