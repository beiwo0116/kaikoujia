import { NextResponse } from "next/server";
import { AlipayNotConfigured } from "@/lib/alipay";
import { getDb, getOrder } from "@/lib/db";
import { OUT_TRADE_NO_RE } from "@/lib/ids";
import { reconcile } from "@/lib/reconcile";
import { readSessionId } from "@/lib/session";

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
  const sessionId = await readSessionId();
  const order = getOrder(getDb(), outTradeNo);
  if (!order || order.session_id !== sessionId) {
    return NextResponse.json({ error: "找不到这笔订单" }, { status: 404 });
  }
  try {
    const result = await reconcile(outTradeNo);
    if (!result.ok) {
      return NextResponse.json({ error: "找不到这笔订单" }, { status: 404 });
    }
    return NextResponse.json({ state: result.state, draftId: result.draftId });
  } catch (error) {
    if (error instanceof AlipayNotConfigured) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    return NextResponse.json({ error: "查单失败，请稍后再试。" }, { status: 502 });
  }
}
