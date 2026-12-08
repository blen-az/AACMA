import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { configuredDatabase } from "@/lib/cases/repo";
import type { AccountProfile } from "./roles";

export type Message = {
  id: string;
  sender: string;
  text: string;
  sentAt: string;
};

export function canMessage(user: AccountProfile, peer: AccountProfile) {
  return user.username !== peer.username && (
    user.role === "super_admin" || peer.role === "super_admin" ||
    (!!user.subcity && user.subcity === peer.subcity)
  );
}

const pageSize = 50;

function conversation(user: string, peer: string) {
  // Usernames cannot contain the separator.
  return [user, peer].sort().join(":");
}

const localPath = (thread: string) => join(process.cwd(), ".data", "messages", thread.replace(":", "+"));

export async function readMessages(user: string, peer: string, before?: string) {
  const thread = conversation(user, peer);
  const db = await configuredDatabase();
  const messages: Message[] = [];
  if (db) {
    const ordered = db.ref(`adminMessages/${thread}`).orderByKey();
    const page = await (before ? ordered.endBefore(before) : ordered).limitToLast(pageSize + 1).get();
    page.forEach((entry) => {
      messages.push({ ...entry.val(), id: entry.key });
    });
  } else {
    const path = localPath(thread);
    const files = await readdir(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    const ids = files.filter((file) => file.endsWith(".json"))
      .map((file) => file.slice(0, -5)).filter((id) => !before || id < before)
      .sort().slice(-(pageSize + 1));
    messages.push(...await Promise.all(ids.map(async (id): Promise<Message> =>
      JSON.parse(await readFile(join(path, `${id}.json`), "utf8"))
    )));
  }
  return { messages: messages.slice(-pageSize), hasOlder: messages.length > pageSize };
}

export async function sendMessage(sender: string, peer: string, text: string): Promise<Message> {
  const thread = conversation(sender, peer);
  const db = await configuredDatabase();
  const sentAt = new Date().toISOString();
  if (db) {
    const ref = db.ref(`adminMessages/${thread}`).push();
    await ref.set({ sender, text, sentAt });
    return { id: ref.key!, sender, text, sentAt };
  }

  const path = localPath(thread);
  const id = `${Date.now()}-${randomUUID()}`;
  const message = { id, sender, text, sentAt };
  await mkdir(path, { recursive: true, mode: 0o700 });
  const temporary = join(path, `${id}.tmp`);
  await writeFile(temporary, JSON.stringify(message), { mode: 0o600, flag: "wx" });
  await rename(temporary, join(path, `${id}.json`));
  return message;
}
