import { randomBytes } from "node:crypto";
import { accountFrom, changeAccounts, getAccount, hashPassword, matchesPassword, passwordAllowed, putAccount } from "@/lib/admin/accounts";
import { requestUser } from "@/lib/admin/auth";
import { createSession, sessionCookie } from "@/lib/admin/session";
import { checkLimit, clientIp } from "@/lib/ai/limits";

export async function POST(request: Request) {
  const user = await requestUser(request, true);
  if (!user || user.role === "super_admin" || !("version" in user)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (checkLimit(`password:${clientIp(request)}`)) return Response.json({ error: "Please wait before trying again." }, { status: 429 });
  const body = await request.json().catch(() => null);
  if (!passwordAllowed(body?.password) || typeof body?.current !== "string" || body.current.length > 128 || body.current === body.password) {
    return Response.json({ error: "Choose a different password with 12 to 128 characters." }, { status: 400 });
  }
  const account = await getAccount(user.username);
  if (account?.version !== user.version || !await matchesPassword(body.current, account?.passwordHash)) {
    return Response.json({ error: "The current password is incorrect." }, { status: 400 });
  }
  const passwordHash = await hashPassword(body.password);
  const version = randomBytes(18).toString("base64url");
  const changed = await changeAccounts((accounts) => {
    const current = accountFrom(accounts, user.username);
    if (!current || current.disabled || current.version !== user.version) return;
    return putAccount(accounts, { ...current, passwordHash, version, temporary: false });
  });
  if (!changed) return Response.json({ error: "Your account changed. Sign in again." }, { status: 409 });
  return Response.json({ ok: true }, {
    headers: { "Set-Cookie": sessionCookie(await createSession(user.username, version), new URL(request.url).protocol === "https:") },
  });
}
