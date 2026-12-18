import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Access link token: 32 random bytes. The database keeps its SHA-256 (to verify) and an
// AES-256-GCM copy (so the buyer's own session can get the link back). Neither reveals the token
// without ACCESS_TOKEN_KEY.

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function newAccessToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function verifyAccessToken(token: string | null | undefined, hash: string | null | undefined): boolean {
  if (!token || !hash || token.length > 200) return false;
  const a = Buffer.from(hashToken(token), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function key(): Buffer {
  const raw = process.env.ACCESS_TOKEN_KEY;
  if (!raw || raw.length < 16) throw new Error("Missing env: ACCESS_TOKEN_KEY");
  // Any string works: it is stretched to 32 bytes.
  return createHash("sha256").update(raw).digest();
}

export function encryptToken(token: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(token, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

export function decryptToken(blob: string | null | undefined): string | null {
  if (!blob) return null;
  try {
    const [iv, tag, enc] = blob.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Constant-time comparison of two secrets of any length. */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}
