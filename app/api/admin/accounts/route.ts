import { randomBytes } from "node:crypto";
import { accountFrom, changeAccounts, hashPassword, initialAdmin, listAccounts, normalizeUsername, profile, putAccount } from "@/lib/admin/accounts";
import { requestUser } from "@/lib/admin/auth";
import { SUBCITY_NAMES } from "@/lib/cases/geo";

type Manager = NonNullable<Awaited<ReturnType<typeof requestUser>>>;

function mayManage(manager: Manager, role: string, subcity: string | null) {
  return manager.role === "super_admin"
    ? role === "subcity_admin" || role === "staff"
    : manager.role === "subcity_admin" && role === "staff" && manager.subcity === subcity;
}

export async function GET(request: Request) {
  const manager = await requestUser(request);
  if (!manager) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (manager.role === "staff") return Response.json({ error: "forbidden" }, { status: 403 });
  const accounts = (await listAccounts()).filter((account) => mayManage(manager, account.role, account.subcity))
    .map((account) => ({ ...profile(account), disabled: account.disabled }));
  return Response.json({ accounts });
}

export async function POST(request: Request) {
  const manager = await requestUser(request);
  if (!manager) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const username = normalizeUsername(body?.username);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const role = body?.role;
  const subcity = manager.role === "subcity_admin" ? manager.subcity : body?.subcity;
  if (!username || !name || name.length > 100 || !SUBCITY_NAMES.includes(subcity) || (role !== "staff" && role !== "subcity_admin")) {
    return Response.json({ error: "Enter a name, valid username, role and sub-city." }, { status: 400 });
  }
  if (!mayManage(manager, role, subcity)) return Response.json({ error: "You cannot create this account." }, { status: 403 });
  const password = randomBytes(18).toString("base64url");
  const account = {
    username, name, role, subcity, passwordHash: await hashPassword(password),
    version: randomBytes(18).toString("base64url"), disabled: false, temporary: true,
  };
  const created = await changeAccounts((accounts) => {
    if (initialAdmin()?.profile.username === username || accountFrom(accounts, username)) return;
    if (role === "subcity_admin" && Object.values(accounts).some((other) =>
      other.role === role && other.subcity === subcity && !other.disabled)) return;
    return putAccount(accounts, account);
  });
  if (!created) return Response.json({ error: "That username is taken or the sub-city already has an active admin." }, { status: 409 });
  return Response.json({ account: profile(account), password }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const manager = await requestUser(request);
  if (!manager) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (manager.role === "staff") return Response.json({ error: "forbidden" }, { status: 403 });
  const body = await request.json().catch(() => null);
  const username = normalizeUsername(body?.username);
  const action = body?.action;
  if (!username || (action !== "disable" && action !== "reset")) return Response.json({ error: "Invalid account update." }, { status: 400 });
  const password = action === "reset" ? randomBytes(18).toString("base64url") : null;
  const passwordHash = password ? await hashPassword(password) : null;
  const version = randomBytes(18).toString("base64url");
  const updated = await changeAccounts((accounts) => {
    const account = accountFrom(accounts, username);
    if (!account || account.disabled || !mayManage(manager, account.role, account.subcity)) return;
    return putAccount(accounts, passwordHash
      ? { ...account, version, passwordHash, temporary: true }
      : { ...account, version, disabled: true });
  });
  if (!updated) return Response.json({ error: "This account could not be updated." }, { status: 404 });
  return Response.json({ password }, { headers: { "Cache-Control": "no-store" } });
}
