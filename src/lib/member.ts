import { authFeatures, useBetterAuth } from "@/lib/auth/config";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getAuthenticatedUser } from "./supabase/server";
import { isSupabaseConfigured } from "./supabase/config";

export type Member = { id: string; username: string };
export const sessionCookie = "dl_dev_session";
export const digest = (secret: string) => createHash("sha256").update(secret).digest("hex");

// Local preview only. Never turn a missing production setting into a second login provider.
export async function localAccountsEnabled() {
  if (process.env.NODE_ENV !== "development" || useBetterAuth() || isSupabaseConfigured())
    return false;
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test((await headers()).get("host") || "");
}

export async function currentMember(): Promise<Member | null> {
  if ((await localAccountsEnabled())) {
    const secret = (await cookies()).get(sessionCookie)?.value;
    if (!secret) return null;
    const member = getDb()
      .sqlite.prepare(
        `
      SELECT a.id, a.username FROM dev_accounts a JOIN dev_sessions s ON s.account_id = a.id
      WHERE s.digest = ? AND s.expires > ?`,
      )
      .get(digest(secret), Date.now()) as Member | undefined;
    return member ?? null;
  }
  if (useBetterAuth()) {
    if (!authFeatures().available) return null;
    const { getAuth } = await import("@/lib/auth/server");
    const session = await getAuth().api.getSession({ headers: (await headers()) });
    if (!session) return null;
    const { id, name } = session.user;
    const rawName = typeof name === "string" ? name.trim() : "";
    const normalized = rawName
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40);
    const username = /^[a-zA-Z0-9_-]{2,40}$/.test(rawName)
      ? rawName
      : normalized.length >= 2
        ? normalized
        : "reader_" + id.slice(0, 8);
    return { id, username };
  }
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const name = user.user_metadata?.preferred_username ?? user.user_metadata?.user_name;
  const username =
    typeof name === "string" && /^[a-zA-Z0-9_-]{2,40}$/.test(name)
      ? name
      : "reader_" + user.id.slice(0, 8);
  return { id: user.id, username };
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return (
    !origin ||
    origin === new URL(request.url).origin ||
    origin === process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "")
  );
}

export async function requireMember(request: Request) {
  if (!sameOrigin(request))
    return { error: NextResponse.json({ error: "Origin not allowed." }, { status: 403 }) };
  const member = await currentMember();
  if (!member)
    return { error: NextResponse.json({ error: "Sign in to continue." }, { status: 401 }) };
  return { member };
}

export function passwordHash(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 }, (err, hash) =>
      err ? reject(err) : resolve(hash),
    ),
  );
}

export async function localLogin(email: string, password: string, username?: string) {
  const { sqlite } = getDb();
  const account = sqlite
    .prepare("SELECT id, salt, hash FROM dev_accounts WHERE email = ?")
    .get(email) as { id: string; salt: string; hash: Buffer } | undefined;
  const salt = account?.salt ?? randomBytes(16).toString("hex");
  const hash = await passwordHash(password, salt);
  const id = account?.id ?? "dev_" + randomBytes(16).toString("hex");
  if (username) {
    const result = sqlite
      .prepare(
        "INSERT OR IGNORE INTO dev_accounts (id,email,username,salt,hash) VALUES (?,?,?,?,?)",
      )
      .run(id, email, username, salt, hash);
    if (!result.changes) return null;
  } else if (!account || !timingSafeEqual(hash, account.hash)) return null;
  const token = randomBytes(32).toString("hex");
  const maxAge = 7 * 86400;
  sqlite.prepare("DELETE FROM dev_sessions WHERE expires <= ?").run(Date.now());
  sqlite
    .prepare("INSERT INTO dev_sessions VALUES (?, ?, ?)")
    .run(digest(token), id, Date.now() + maxAge * 1000);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(sessionCookie, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  return response;
}
