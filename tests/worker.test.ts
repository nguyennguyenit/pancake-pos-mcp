/// <reference types="@cloudflare/vitest-pool-workers/types" />
import { describe, it, expect } from "vitest";
import { SELF } from "cloudflare:test";
import worker from "../src/worker.js";

describe("Worker fetch handler", () => {
  it("returns health check on /health", async () => {
    const res = await SELF.fetch("http://localhost/health");
    expect(res.status).toBe(200);
    const json = (await res.json()) as { status: string };
    expect(json.status).toBe("ok");
  });

  it("returns 404 on unknown paths", async () => {
    const res = await SELF.fetch("http://localhost/unknown");
    expect(res.status).toBe(404);
  });

  it("returns CORS headers on OPTIONS preflight", async () => {
    const res = await SELF.fetch("http://localhost/mcp", {
      method: "OPTIONS",
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
  });
});

describe("MCP endpoint auth", () => {
  it("returns 401 without Bearer token when MCP_AUTH_TOKEN is set", async () => {
    const res = await SELF.fetch("http://localhost/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
    });
    expect(res.status).toBe(401);
  });

  it("accepts valid Bearer token and processes MCP request", async () => {
    const res = await SELF.fetch("http://localhost/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: "Bearer test-token",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "test", version: "1.0" },
        },
        id: 1,
      }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      result?: { serverInfo: { name: string } };
    };
    expect(json.result?.serverInfo.name).toBe("pancake-pos");
  });
});

describe("MCP endpoint without MCP_AUTH_TOKEN", () => {
  const baseEnv = {
    PANCAKE_POS_API_KEY: "k",
    PANCAKE_POS_SHOP_ID: "s",
    PANCAKE_POS_BASE_URL: "https://pos.pages.fm/api/v1",
  };
  const mcpReq = () =>
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: "{}",
    });

  it.each([undefined, "", "   "])("refuses /mcp with 500 when token is %j", async (token) => {
    const res = await worker.fetch(mcpReq(), { ...baseEnv, MCP_AUTH_TOKEN: token });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "MCP_AUTH_TOKEN not configured" });
  });

  it("keeps /health open without a token", async () => {
    const res = await worker.fetch(new Request("http://localhost/health"), baseEnv);
    expect(res.status).toBe(200);
  });

  it("rejects a wrong Bearer token with 401", async () => {
    const req = mcpReq();
    req.headers.set("Authorization", "Bearer wrong");
    const res = await worker.fetch(req, { ...baseEnv, MCP_AUTH_TOKEN: "right" });
    expect(res.status).toBe(401);
  });
});

describe("Multi-client support (C1 fix)", () => {
  it("handles two sequential initialize requests from different clients", async () => {
    const makeInit = (clientName: string) => ({
      method: "POST" as const,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: "Bearer test-token",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: clientName, version: "1.0" },
        },
        id: 1,
      }),
    });

    // Client A initializes
    const resA = await SELF.fetch(
      "http://localhost/mcp",
      makeInit("client-a"),
    );
    expect(resA.status).toBe(200);

    // Client B initializes (must NOT get "Server already initialized")
    const resB = await SELF.fetch(
      "http://localhost/mcp",
      makeInit("client-b"),
    );
    expect(resB.status).toBe(200);
    const jsonB = (await resB.json()) as {
      error?: unknown;
      result?: unknown;
    };
    expect(jsonB.error).toBeUndefined();
    expect(jsonB.result).toBeDefined();
  });
});
