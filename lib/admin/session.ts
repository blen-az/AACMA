export const ADMIN_COOKIE = "aacma_admin";
export const SESSION_HOURS = 12;

const enc = new TextEncoder();

async function signature(payload: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(payload)));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function createSession(username: string, version: string) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) throw new Error("Admin sessions are not configured");
  const payload = `v2.${username}.${version}.${Date.now() + SESSION_HOURS * 3_600_000}`;
  return `${payload}.${await signature(payload, secret)}`;
}

export async function verifySession(token: string | undefined | null) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || !token || token.length > 256) return null;
  const parts = token.split(".");
  const [format, username, version, expiry, supplied] = parts;
  if (parts.length !== 5 || format !== "v2" || !/^[a-z][a-z0-9_-]{2,39}$/.test(username) ||
      !/^[A-Za-z0-9_-]+$/.test(version) || !/^\d+$/.test(expiry) || Number(expiry) <= Date.now() || supplied.length !== 43) return null;
  const expected = await signature(parts.slice(0, 4).join("."), secret);
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
  return difference === 0 ? { username, version } : null;
}

export function sessionCookie(token: string, secure: boolean) {
  const age = token ? SESSION_HOURS * 3600 : 0;
  return `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? "; Secure" : ""}`;
}
