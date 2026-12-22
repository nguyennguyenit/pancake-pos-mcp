import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PancakeHttpClient } from "../src/api-client/pancake-http-client.js";

describe("PancakeHttpClient configurable options", () => {
  it("uses default timeout when no options provided", async () => {
    const { PancakeHttpClient } = await import(
      "../src/api-client/pancake-http-client.js"
    );
    const client = new PancakeHttpClient({
      PANCAKE_POS_API_KEY: "test",
      PANCAKE_POS_SHOP_ID: "test",
      PANCAKE_POS_BASE_URL: "https://api.test.com",
      PORT: 3000,
    });
    // Default timeout should be 30s
    expect((client as unknown as Record<string, number>).fetchTimeoutMs).toBe(30_000);
  });

  it("accepts custom timeout for Workers mode", async () => {
    const { PancakeHttpClient } = await import(
      "../src/api-client/pancake-http-client.js"
    );
    const client = new PancakeHttpClient(
      {
        PANCAKE_POS_API_KEY: "test",
        PANCAKE_POS_SHOP_ID: "test",
        PANCAKE_POS_BASE_URL: "https://api.test.com",
        PORT: 3000,
      },
      { fetchTimeoutMs: 8_000, maxAttempts: 2, enableRateLimiter: false },
    );
    expect((client as unknown as Record<string, number>).fetchTimeoutMs).toBe(8_000);
  });
});

describe("PancakeHttpClient 429 retry", () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("retries on 429 Too Many Requests", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("Too Many Requests", { status: 429 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ data: { id: 1 }, success: true }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;

    const { PancakeHttpClient } = await import(
      "../src/api-client/pancake-http-client.js"
    );
    const client = new PancakeHttpClient(
      {
        PANCAKE_POS_API_KEY: "test",
        PANCAKE_POS_SHOP_ID: "test",
        PANCAKE_POS_BASE_URL: "https://api.test.com",
        PORT: 3000,
      },
      { enableRateLimiter: false },
    );

    const result = await client.get("/orders/1");
    expect(result.data).toEqual({ id: 1 });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});

describe("PancakeHttpClient attempt budget", () => {
  let originalFetch: typeof globalThis.fetch;
  const config = {
    PANCAKE_POS_API_KEY: "test",
    PANCAKE_POS_SHOP_ID: "test",
    PANCAKE_POS_BASE_URL: "https://api.test.com",
    PORT: 3000,
  };

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("maxAttempts: 0 still performs one real request", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { id: 1 }, success: true }), { status: 200 }),
    );
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;
    const client = new PancakeHttpClient(config, { maxAttempts: 0, enableRateLimiter: false });

    const result = await client.get("/orders/1");
    expect(result.data).toEqual({ id: 1 });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("network failure on the only attempt surfaces the underlying error", async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error("ECONNRESET"));
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;
    const client = new PancakeHttpClient(config, { maxAttempts: 1, enableRateLimiter: false });

    await expect(client.get("/orders/1")).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      message: "Failed after 1 attempts: ECONNRESET",
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

describe("Rate limiter control", () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("skips rate limiter when enableRateLimiter is false", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ data: { id: 1 }, success: true }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;

    const { PancakeHttpClient } = await import(
      "../src/api-client/pancake-http-client.js"
    );
    const client = new PancakeHttpClient(
      {
        PANCAKE_POS_API_KEY: "test",
        PANCAKE_POS_SHOP_ID: "test",
        PANCAKE_POS_BASE_URL: "https://api.test.com",
        PORT: 3000,
      },
      { enableRateLimiter: false },
    );

    // Should execute immediately without rate limit delay
    const start = Date.now();
    await client.get("/orders/1");
    const elapsed = Date.now() - start;
    expect(elapsed).toBeLessThan(200); // No rate limit wait
  });
});

describe("PancakeHttpClient retry safety", () => {
  let originalFetch: typeof globalThis.fetch;
  const config = {
    PANCAKE_POS_API_KEY: "test",
    PANCAKE_POS_SHOP_ID: "test",
    PANCAKE_POS_BASE_URL: "https://api.test.com",
    PORT: 3000,
  };
  const ok = () => new Response(JSON.stringify({ data: { id: 1 }, success: true }), { status: 200 });

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    vi.useFakeTimers();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("does not retry POST on HTTP 500", async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response("boom", { status: 500 }));
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;
    const client = new PancakeHttpClient(config, { enableRateLimiter: false });

    await expect(client.post("/orders", { a: 1 })).rejects.toMatchObject({ code: "SERVER_ERROR" });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("does not retry PUT/DELETE on thrown fetch errors", async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error("ECONNRESET"));
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;
    const client = new PancakeHttpClient(config, { enableRateLimiter: false });

    await expect(client.post("/orders", {})).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    await expect(client.put("/orders/1", {})).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    await expect(client.delete("/orders/1")).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it("retries POST on HTTP 429 and cancels the discarded body", async () => {
    const discarded = new Response("slow down", { status: 429, headers: { "retry-after": "0.001" } });
    const cancel = vi.spyOn(discarded.body as ReadableStream, "cancel");
    const mockFetch = vi.fn().mockResolvedValueOnce(discarded).mockResolvedValueOnce(ok());
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;
    const client = new PancakeHttpClient(config, { enableRateLimiter: false });

    const pending = client.post("/orders", { a: 1 });
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toMatchObject({ data: { id: 1 } });
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalled();
  });

  it("still retries GET on HTTP 500", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("boom", { status: 500 }))
      .mockResolvedValueOnce(ok());
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;
    const client = new PancakeHttpClient(config, { enableRateLimiter: false });

    const pending = client.get("/orders/1");
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toMatchObject({ data: { id: 1 } });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("still retries GET on thrown fetch error", async () => {
    const mockFetch = vi.fn().mockRejectedValueOnce(new Error("ECONNRESET")).mockResolvedValueOnce(ok());
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;
    const client = new PancakeHttpClient(config, { enableRateLimiter: false });

    const pending = client.get("/orders/1");
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toMatchObject({ data: { id: 1 } });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});

describe("PancakeHttpClient rate limiter refill", () => {
  afterEach(() => vi.useRealTimers());

  it("keeps the fractional remainder when refilling", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const client = new PancakeHttpClient(
      { PANCAKE_POS_API_KEY: "k", PANCAKE_POS_SHOP_ID: "s", PANCAKE_POS_BASE_URL: "https://api.test.com", PORT: 3000 },
      { enableRateLimiter: true },
    );
    const internals = client as unknown as {
      minuteTokens: number;
      lastMinuteRefill: number;
      refillTokens(): void;
    };
    internals.minuteTokens = 0;
    vi.setSystemTime(100); // 1 token (60ms) + 40ms remainder
    internals.refillTokens();
    expect(internals.minuteTokens).toBe(1);
    expect(internals.lastMinuteRefill).toBe(60);
    vi.setSystemTime(120); // remainder carried: exactly one more token
    internals.refillTokens();
    expect(internals.minuteTokens).toBe(2);
  });
});
