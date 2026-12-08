import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/admin/messages/route";
import { changeAccounts, initialAdmin, putAccount, type Account } from "@/lib/admin/accounts";
import { sendMessage } from "@/lib/admin/messages";
import { ADMIN_COOKIE, createSession } from "@/lib/admin/session";

const admin: Account = {
  username: "city_admin", name: "Local Admin", role: "subcity_admin", subcity: "Bole",
  passwordHash: "unused", version: "v1", disabled: false, temporary: false,
};
const staff: Account = { ...admin, username: "local_staff", name: "Local Staff", role: "staff" };
const outsider: Account = { ...staff, username: "other_staff", subcity: "Arada" };
const disabled: Account = { ...staff, username: "disabled_staff", disabled: true };

let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aacma-messages-"));
  vi.spyOn(process, "cwd").mockReturnValue(directory);
  vi.stubEnv("ADMIN_ACCOUNTS_FILE", join(directory, "accounts.json"));
  vi.stubEnv("FIREBASE_DATABASE_URL", "");
  vi.stubEnv("ADMIN_SESSION_SECRET", "test-session-secret");
  vi.stubEnv("SUPER_ADMIN_USERNAME", "central");
  vi.stubEnv("SUPER_ADMIN_PASSWORD", "test-root-password");
  await changeAccounts((accounts) => [admin, staff, outsider, disabled].reduce(putAccount, accounts));
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

async function request(user?: { username: string; version: string }, query = "", body?: object) {
  const headers = new Headers();
  if (user) headers.set("Cookie", `${ADMIN_COOKIE}=${await createSession(user.username, user.version)}`);
  if (body) headers.set("Content-Type", "application/json");
  return new Request(`http://localhost/api/admin/messages${query}`, {
    method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined,
  });
}

describe("dashboard messaging", () => {
  it("limits contacts and threads to authorized accounts and derives the sender from the session", async () => {
    expect((await GET(await request())).status).toBe(401);
    expect((await GET(await request(disabled))).status).toBe(401);

    const { contacts } = await (await GET(await request(staff))).json();
    expect(contacts.map((contact: { username: string }) => contact.username).sort()).toEqual(["central", admin.username]);
    expect(contacts[0]).not.toHaveProperty("passwordHash");

    expect((await POST(await request(staff, "", { peer: outsider.username, text: "hello" }))).status).toBe(404);
    expect((await POST(await request(staff, "", { peer: admin.username, text: "  " }))).status).toBe(400);
    const response = await POST(await request(staff, "", { peer: admin.username, sender: outsider.username, text: " hello " }));
    expect(response.status).toBe(201);
    const { message } = await response.json();
    expect(message).toMatchObject({ sender: staff.username, text: "hello" });
    const reply = await GET(await request(admin, `?peer=${staff.username}`));
    expect(reply.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await reply.json()).toEqual({ messages: [message], hasOlder: false });
    expect((await GET(await request(outsider, `?peer=${staff.username}`))).status).toBe(404);

    const root = initialAdmin()!;
    const central = { username: root.profile.username, version: root.version };
    const centralThread = await GET(await request(central, `?peer=${staff.username}`));
    expect(await centralThread.json()).toEqual({ messages: [], hasOlder: false });
    expect((await POST(await request(central, "", { peer: outsider.username, text: "hello" }))).status).toBe(201);
  });

  it("pages older history without dropping concurrent messages", async () => {
    const sent = await Promise.all(Array.from({ length: 51 }, (_, i) => sendMessage(staff.username, admin.username, String(i))));
    const query = `?peer=${staff.username}`;
    const latest = await (await GET(await request(admin, query))).json();
    expect(latest.messages).toHaveLength(50);
    expect(latest.hasOlder).toBe(true);
    const older = await (await GET(await request(admin, `${query}&before=${latest.messages[0].id}`))).json();
    expect(older.messages).toHaveLength(1);
    expect(older.hasOlder).toBe(false);
    expect(new Set([...older.messages, ...latest.messages])).toEqual(new Set(sent));
  });
});
