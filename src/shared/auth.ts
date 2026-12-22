const encoder = new TextEncoder();

/**
 * Timing-safe comparison of two secrets.
 * Both are hashed with SHA-256 first, so the compared buffers always have equal length
 * (neither content nor length leaks) and are XOR-accumulated without early exit.
 * Portable across Bun, Node and Cloudflare Workers.
 */
async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  const [da, db] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const x = new Uint8Array(da);
  const y = new Uint8Array(db);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}

/**
 * Verify an `Authorization: Bearer <token>` header against the expected token.
 * Returns false for a missing/malformed header or an empty expected token.
 */
export async function verifyBearerToken(
  authHeader: string | null | undefined,
  expectedToken: string | undefined,
): Promise<boolean> {
  if (!expectedToken) return false;
  if (!authHeader?.startsWith("Bearer ")) return false;
  const provided = authHeader.slice(7);
  if (!provided) return false;
  return timingSafeEqualStrings(provided, expectedToken);
}
