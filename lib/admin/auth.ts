import { getAccount, initialAdmin, profile } from "./accounts";
import { ADMIN_COOKIE, verifySession } from "./session";

export async function signedInUser(token: string | undefined | null, allowTemporary = false) {
  const session = await verifySession(token);
  if (!session) return null;
  const root = initialAdmin();
  if (root && session.username === root.profile.username) {
    return session.version === root.version ? { ...root.profile, temporary: false } : null;
  }
  const account = await getAccount(session.username);
  if (!account || account.disabled || account.version !== session.version || (!allowTemporary && account.temporary)) return null;
  return { ...profile(account), temporary: account.temporary, version: account.version };
}

export function requestUser(request: Request, allowTemporary = false) {
  const cookie = request.headers.get("cookie") ?? "";
  const token = cookie.match(new RegExp(`(?:^|;\\s*)${ADMIN_COOKIE}=([^;]+)`))?.[1];
  return signedInUser(token, allowTemporary);
}
