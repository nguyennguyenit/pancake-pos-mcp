import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { PancakeHttpClient } from "./api-client/pancake-http-client.js";
import { createServer } from "./server.js";
import { verifyBearerToken } from "./shared/auth.js";

const args = process.argv.slice(2);
const transportMode = args.includes("--http") ? "http" : "stdio";

const config = loadConfig();
const client = new PancakeHttpClient(config);

if (transportMode === "stdio") {
  const server = createServer(client);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[pancake-pos-mcp] Server started on stdio transport");
} else {
  const { WebStandardStreamableHTTPServerTransport } = await import(
    "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
  );

  // Per-request transport — SDK rejects re-initialization on a shared transport.
  async function createPerRequestTransport() {
    const server = createServer(client);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless
      enableJsonResponse: true,
    });
    await server.connect(transport);
    return transport;
  }

  const authToken = config.MCP_AUTH_TOKEN;
  if (!authToken) {
    console.error(
      "[pancake-pos-mcp] ERROR: MCP_AUTH_TOKEN is required for --http mode (refusing to serve an unauthenticated endpoint). " +
        "Set a non-empty MCP_AUTH_TOKEN, or use stdio transport.",
    );
    process.exit(1);
  }

  const httpServer = Bun.serve({
    port: config.PORT,
    async fetch(req: Request): Promise<Response> {
      const url = new URL(req.url);

      if (url.pathname === "/health") {
        return new Response(JSON.stringify({ status: "ok", transport: "streamable-http" }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.pathname === "/mcp") {
        if (!(await verifyBearerToken(req.headers.get("authorization"), authToken))) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        const transport = await createPerRequestTransport();
        return transport.handleRequest(req);
      }

      return new Response("Not Found", { status: 404 });
    },
  });

  console.error(`[pancake-pos-mcp] Server started on HTTP transport at http://localhost:${httpServer.port}/mcp`);
}
