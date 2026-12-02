import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AlipayNotConfigured } from "@/lib/alipay";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/cookie";
import { OUT_TRADE_NO_RE } from "@/lib/ids";
import { reconcile } from "@/lib/reconcile";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { outTradeNo?: string };
  try {
    body = (await request.json()) as { outTradeNo?: string };
  } catch {
    return NextResponse.json({ error: "请求无效" }, { status: 400 });
  }
  const outTradeNo = (body.outTradeNo ?? "").trim();
  if (!OUT_TRADE_NO_RE.test(outTradeNo)) {
    return NextResponse.json({ error: "订单号无效" }, { status: 400 });
  }
  try {
    const result = await reconcile(outTradeNo);
    if (!result.ok) {
      return NextResponse.json({ error: "找不到这笔订单" }, { status: 404 });
    }
    const jar = await cookies();
    jar.set(SESSION_COOKIE, result.sessionId, sessionCookieOptions());
    return NextResponse.json({ state: result.state, draftId: result.draftId });
  } catch (error) {
    if (error instanceof AlipayNotConfigured) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    return NextResponse.json({ error: "查单失败，请稍后再试。" }, { status: 502 });
  }
}
