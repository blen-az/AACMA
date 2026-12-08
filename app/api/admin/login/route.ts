import { createHash, timingSafeEqual } from "node:crypto";
import { getAccount, initialAdmin, matchesPassword, normalizeUsername } from "@/lib/admin/accounts";
import { createSession, sessionCookie } from "@/lib/admin/session";
import { checkLimit, clientIp } from "@/lib/ai/limits";

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: Request) {
  if (!process.env.ADMIN_SESSION_SECRET) return Response.json({ error: "not_configured" }, { status: 503 });
  if (checkLimit(`login:${clientIp(request)}`)) return Response.json({ error: "rate_limited" }, { status: 429 });
  const body = await request.json().catch(() => null);
  const username = normalizeUsername(body?.username);
  const password = body?.password;
  if (!username || typeof password !== "string" || password.length > 128) {
    return Response.json({ error: "invalid" }, { status: 401 });
  }
  const root = initialAdmin();
  const account = root?.profile.username === username ? null : await getAccount(username);
  const matches = await matchesPassword(password, account?.passwordHash);
  const version = root?.profile.username === username
    ? timingSafeEqual(digest(password), digest(root.password)) ? root.version : null
    : account && !account.disabled && matches ? account.version : null;
  if (!version) return Response.json({ error: "invalid" }, { status: 401 });
  return Response.json({ temporary: account?.temporary ?? false }, {
    headers: { "Set-Cookie": sessionCookie(await createSession(username, version), new URL(request.url).protocol === "https:") },
  });
}

export async function DELETE(request: Request) {
  return Response.json({ ok: true }, {
    headers: { "Set-Cookie": sessionCookie("", new URL(request.url).protocol === "https:") },
  });
}
