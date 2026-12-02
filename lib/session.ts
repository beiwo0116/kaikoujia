import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionCookieOptions } from "./cookie";
import { ensureSession, getDb } from "./db";
import { createSessionId, SESSION_ID_RE } from "./ids";

export async function readSessionId(): Promise<string | null> {
  const jar = await cookies();
  const value = jar.get(SESSION_COOKIE)?.value ?? "";
  if (!SESSION_ID_RE.test(value)) return null;
  return value;
}

export async function readOrCreateSessionId(): Promise<string> {
  const existing = await readSessionId();
  if (existing) {
    ensureSession(getDb(), existing);
    return existing;
  }
  const created = createSessionId();
  ensureSession(getDb(), created);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, created, sessionCookieOptions());
  return created;
}
