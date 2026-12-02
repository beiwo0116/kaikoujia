import { NextRequest, NextResponse } from "next/server";
import { AlipayNotConfigured, appBaseUrl, isPublicBase } from "@/lib/alipay";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/cookie";
import { OUT_TRADE_NO_RE } from "@/lib/ids";
import { reconcile } from "@/lib/reconcile";

export const runtime = "nodejs";

function redirectOrigin(request: NextRequest): string {
  const configured = appBaseUrl();
  if (isPublicBase(configured)) return configured;
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (forwardedHost) return `${forwardedProto}://${forwardedHost}`;
  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const origin = redirectOrigin(request);
  const outTradeNo = (request.nextUrl.searchParams.get("out_trade_no") ?? "").trim();
  if (!OUT_TRADE_NO_RE.test(outTradeNo)) {
    return NextResponse.redirect(new URL("/orders?e=missing", origin));
  }
  try {
    const result = await reconcile(outTradeNo);
    if (!result.ok) {
      return NextResponse.redirect(new URL("/orders?e=unknown", origin));
    }
    const target =
      result.state === "pending"
        ? `/q/${result.draftId}?pay=pending`
        : result.state === "closed"
          ? `/q/${result.draftId}?pay=closed`
          : `/q/${result.draftId}`;
    const response = NextResponse.redirect(new URL(target, origin));
    response.cookies.set(SESSION_COOKIE, result.sessionId, sessionCookieOptions());
    return response;
  } catch (error) {
    const code = error instanceof AlipayNotConfigured ? "config" : "query";
    return NextResponse.redirect(new URL(`/orders?e=${code}`, origin));
  }
}
