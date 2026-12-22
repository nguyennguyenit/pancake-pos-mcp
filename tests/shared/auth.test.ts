import { describe, expect, test } from "vitest";
import { verifyBearerToken } from "../../src/shared/auth.js";
import { loadConfig } from "../../src/config.js";

describe("verifyBearerToken", () => {
  test("accepts matching token", async () => {
    expect(await verifyBearerToken("Bearer secret", "secret")).toBe(true);
  });
  test("rejects wrong, longer, shorter tokens", async () => {
    expect(await verifyBearerToken("Bearer wrong", "secret")).toBe(false);
    expect(await verifyBearerToken("Bearer secret2", "secret")).toBe(false);
    expect(await verifyBearerToken("Bearer sec", "secret")).toBe(false);
  });
  test("rejects missing/malformed header", async () => {
    expect(await verifyBearerToken(null, "secret")).toBe(false);
    expect(await verifyBearerToken("secret", "secret")).toBe(false);
    expect(await verifyBearerToken("Bearer ", "secret")).toBe(false);
  });
  test("rejects everything when expected token is empty/unset", async () => {
    expect(await verifyBearerToken("Bearer ", "")).toBe(false);
    expect(await verifyBearerToken("Bearer x", undefined)).toBe(false);
  });
});

describe("loadConfig MCP_AUTH_TOKEN", () => {
  const base = { PANCAKE_POS_API_KEY: "k", PANCAKE_POS_SHOP_ID: "s" };
  test("empty and whitespace tokens are treated as unset", () => {
    expect(loadConfig({ ...base, MCP_AUTH_TOKEN: "" }).MCP_AUTH_TOKEN).toBeUndefined();
    expect(loadConfig({ ...base, MCP_AUTH_TOKEN: "  \n" }).MCP_AUTH_TOKEN).toBeUndefined();
    expect(loadConfig(base).MCP_AUTH_TOKEN).toBeUndefined();
  });
  test("token is trimmed", () => {
    expect(loadConfig({ ...base, MCP_AUTH_TOKEN: " tok \n" }).MCP_AUTH_TOKEN).toBe("tok");
  });
});
