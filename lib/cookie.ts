export const SESSION_COOKIE = "kkj_sid";

export function sessionCookieOptions() {
  const base = process.env.APP_BASE_URL ?? "";
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
    secure: base.startsWith("https://"),
  };
}
