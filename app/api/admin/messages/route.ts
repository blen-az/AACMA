import { getAccount, initialAdmin, listAccounts, normalizeUsername, profile } from "@/lib/admin/accounts";
import { requestUser } from "@/lib/admin/auth";
import { canMessage, readMessages, sendMessage } from "@/lib/admin/messages";

const headers = { "Cache-Control": "private, no-store" };
const json = (body: object, status = 200) => Response.json(body, { status, headers });

async function findPeer(value: unknown) {
  const username = normalizeUsername(value);
  if (!username) return null;
  const root = initialAdmin()?.profile;
  if (root?.username === username) return root;
  const account = await getAccount(username);
  return account && !account.disabled && !account.temporary ? profile(account) : null;
}

export async function GET(request: Request) {
  const user = await requestUser(request);
  if (!user) return json({ error: "Sign in to view messages." }, 401);
  const params = new URL(request.url).searchParams;
  if (!params.has("peer")) {
    const root = initialAdmin()?.profile;
    const peers = (await listAccounts())
      .filter((account) => !account.disabled && !account.temporary && account.username !== root?.username)
      .map(profile);
    if (root) peers.push(root);
    return json({
      contacts: peers.filter((peer) => canMessage(user, peer)).sort((a, b) => a.name.localeCompare(b.name)),
      username: user.username,
    });
  }

  const peer = await findPeer(params.get("peer"));
  if (!peer || !canMessage(user, peer)) return json({ error: "This contact is unavailable." }, 404);
  const before = params.get("before");
  if (before !== null && !/^[\w-]{1,64}$/.test(before)) return json({ error: "Invalid message cursor." }, 400);
  return json(await readMessages(user.username, peer.username, before ?? undefined));
}

export async function POST(request: Request) {
  const user = await requestUser(request);
  if (!user) return json({ error: "Sign in to send messages." }, 401);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Expected a JSON message." }, 415);
  }
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 2000) return json({ error: "Enter a message of 1–2,000 characters." }, 400);
  const peer = await findPeer(body?.peer);
  if (!peer || !canMessage(user, peer)) return json({ error: "This contact is unavailable." }, 404);
  return json({ message: await sendMessage(user.username, peer.username, text) }, 201);
}
