import { describe, expect, test } from "vitest";
import { parsePaginatedResponse, parseResponse } from "../../src/api-client/response-parser.js";
import { loadConfig } from "../../src/config.js";

function makeResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("parsePaginatedResponse - aggs pass-through", () => {
  test("forwards aggs from API body", async () => {
    const r = await parsePaginatedResponse(
      makeResponse({
        data: [{ id: 1 }],
        success: true,
        page_number: 1,
        page_size: 1,
        total_entries: 100,
        total_pages: 100,
        aggs: {
          cod: { value: 4.55e8 },
          status: { buckets: [{ key: "0", doc_count: 50 }] },
        },
      }),
    );
    expect(r.aggs).toBeDefined();
    expect(r.aggs?.cod).toEqual({ value: 4.55e8 });
  });

  test("absent aggs → undefined", async () => {
    const r = await parsePaginatedResponse(
      makeResponse({
        data: [],
        success: true,
        page_number: 1,
        page_size: 30,
        total_entries: 0,
        total_pages: 0,
      }),
    );
    expect(r.aggs).toBeUndefined();
  });
});

describe("error mapping", () => {
  test("403 error_code 105 → INVALID_API_KEY with actionable hint", async () => {
    const err = await parseResponse(
      makeResponse({ message: "api_key is invalid", success: false, error_code: 105 }, 403),
    ).catch((e) => e);
    expect(err.code).toBe("INVALID_API_KEY");
    expect(err.httpStatus).toBe(403);
    expect(err.message).toMatch(/stray spaces/);
  });

  test("other 403 stays FORBIDDEN with raw body", async () => {
    const err = await parsePaginatedResponse(
      makeResponse({ message: "no permission", success: false }, 403),
    ).catch((e) => e);
    expect(err.code).toBe("FORBIDDEN");
    expect(err.message).toContain("no permission");
  });

  test("HTTP 200 success:false with nested error keeps nested code/message", async () => {
    const err = await parseResponse(
      makeResponse({ success: false, error: { code: "E_NESTED", message: "nested msg" }, message: "flat" }, 200),
    ).catch((e) => e);
    expect(err.code).toBe("E_NESTED");
    expect(err.message).toBe("nested msg");
  });

  test("HTTP 200 success:false falls back to flat message/error_code", async () => {
    for (const parse of [parseResponse, parsePaginatedResponse]) {
      const err = await parse(makeResponse({ success: false, message: "flat msg", error_code: 42 }, 200)).catch((e) => e);
      expect(err.code).toBe("42");
      expect(err.message).toBe("flat msg");
    }
  });

  test("HTTP 200 success:false with nothing falls back to defaults", async () => {
    const err = await parseResponse(makeResponse({ success: false }, 200)).catch((e) => e);
    expect(err.code).toBe("API_ERROR");
    expect(err.message).toBe("Unknown API error");
  });

  test("long upstream error bodies are truncated", async () => {
    const err = await parseResponse(new Response("x".repeat(5000), { status: 500 })).catch((e) => e);
    expect(err.code).toBe("SERVER_ERROR");
    expect(err.message.length).toBeLessThan(600);
  });
});

describe("loadConfig credentials", () => {
  test("trims copy-paste whitespace from api key and shop id", () => {
    const cfg = loadConfig({ PANCAKE_POS_API_KEY: "  abc123\n", PANCAKE_POS_SHOP_ID: " 407195186 " });
    expect(cfg.PANCAKE_POS_API_KEY).toBe("abc123");
    expect(cfg.PANCAKE_POS_SHOP_ID).toBe("407195186");
  });
});
