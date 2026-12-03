import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { configuredDatabase } from "@/lib/cases/repo";
import type { AccountProfile } from "./roles";

const derive = promisify(scrypt);

export type Account = AccountProfile & {
  passwordHash: string;
  version: string;
  disabled: boolean;
  temporary: boolean;
};

type Accounts = Record<string, Account>;
const key = (username: string) => `user_${username}`;
const file = () => process.env.ADMIN_ACCOUNTS_FILE || join(process.cwd(), ".data", "accounts.json");

export function normalizeUsername(value: unknown) {
  if (typeof value !== "string") return null;
  const username = value.trim().toLowerCase();
  return /^[a-z][a-z0-9_-]{2,39}$/.test(username) ? username : null;
}

export function passwordAllowed(value: unknown): value is string {
  return typeof value === "string" && value.length >= 12 && value.length <= 128;
}

export function initialAdmin() {
  const username = normalizeUsername(process.env.SUPER_ADMIN_USERNAME);
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (!username || !passwordAllowed(password) || !process.env.ADMIN_SESSION_SECRET) return null;
  const profile: AccountProfile = { username, name: process.env.SUPER_ADMIN_NAME?.trim() || "Central administrator", role: "super_admin", subcity: null };
  const version = createHmac("sha256", process.env.ADMIN_SESSION_SECRET).update(password).digest("base64url");
  return { profile, password, version };
}

export function profile(account: AccountProfile): AccountProfile {
  const { username, name, role, subcity } = account;
  return { username, name, role, subcity: subcity ?? null };
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await derive(password, salt, 64)) as Buffer;
  return `${salt}:${hash.toString("hex")}`;
}

export async function matchesPassword(password: string, hash: string | undefined) {
  const [salt, hex] = (hash ?? `${"0".repeat(32)}:${"0".repeat(128)}`).split(":");
  const expected = Buffer.from(hex, "hex");
  const actual = (await derive(password, salt, 64)) as Buffer;
  return !!hash && expected.length === actual.length && timingSafeEqual(expected, actual);
}

function readLocal(): Accounts {
  try {
    return JSON.parse(readFileSync(file(), "utf8")) as Accounts;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

export async function getAccount(username: string): Promise<Account | undefined> {
  const db = await configuredDatabase();
  return db ? (await db.ref(`adminAccounts/${key(username)}`).get()).val() ?? undefined : readLocal()[key(username)];
}

export async function listAccounts(): Promise<Account[]> {
  const db = await configuredDatabase();
  const accounts: Accounts = db ? (await db.ref("adminAccounts").get()).val() ?? {} : readLocal();
  return Object.values(accounts);
}

export async function changeAccounts(change: (accounts: Accounts) => Accounts | undefined): Promise<boolean> {
  const db = await configuredDatabase();
  if (db) {
    const ref = db.ref("adminAccounts");
    const result = await ref.transaction((accounts: Accounts | null) => {
      // Keep the initial null cache value so Firebase can retry against existing data.
      return change(accounts ?? {}) ?? (accounts === null ? null : undefined);
    });
    return result.committed && result.snapshot.exists();
  }
  const updated = change(readLocal());
  if (!updated) return false;
  const path = file();
  mkdirSync(dirname(path), { recursive: true });
  const temporaryPath = `${path}.${randomBytes(8).toString("hex")}`;
  writeFileSync(temporaryPath, JSON.stringify(updated), { mode: 0o600, flag: "wx" });
  renameSync(temporaryPath, path);
  return true;
}

export function putAccount(accounts: Accounts, account: Account): Accounts {
  return { ...accounts, [key(account.username)]: account };
}

export function accountFrom(accounts: Accounts, username: string): Account | undefined {
  return accounts[key(username)];
}
