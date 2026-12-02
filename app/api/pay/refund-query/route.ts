import { NextResponse } from "next/server";
import { AlipayNotConfigured, refundQuery, tradeField } from "@/lib/alipay";
import { getDb, getOrder } from "@/lib/db";
import { OUT_TRADE_NO_RE } from "@/lib/ids";
import { readSessionId } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { outTradeNo?: string; outRequestNo?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "请求无效" }, { status: 400 });
  }
  const outTradeNo = (body.outTradeNo ?? "").trim();
  if (!OUT_TRADE_NO_RE.test(outTradeNo)) {
    return NextResponse.json({ error: "订单号无效" }, { status: 400 });
  }
  const sessionId = await readSessionId();
  if (!sessionId) return NextResponse.json({ error: "请先登录会话" }, { status: 401 });
  const db = getDb();
  const order = getOrder(db, outTradeNo);
  if (!order || order.session_id !== sessionId) {
    return NextResponse.json({ error: "找不到这一单" }, { status: 404 });
  }
  if (!body.outRequestNo) {
    return NextResponse.json({ error: "缺少退款请求号" }, { status: 400 });
  }
  try {
    const result = await refundQuery(order.out_trade_no, body.outRequestNo);
    const code = tradeField(result, "code", "code");
    if (code !== "10000") {
      return NextResponse.json(
        { error: tradeField(result, "subMsg", "sub_msg") || "退款查询失败" },
        { status: 502 },
      );
    }
    const refundStatus = tradeField(result, "refundStatus", "refund_status");
    if (refundStatus === "REFUND_SUCCESS") {
      db.prepare(`UPDATE refunds SET status = 'confirmed', updated_at = ? WHERE out_request_no = ?`).run(
        new Date().toISOString(),
        body.outRequestNo,
      );
    }
    return NextResponse.json({
      outTradeNo: order.out_trade_no,
      outRequestNo: body.outRequestNo,
      refundStatus: refundStatus || "UNKNOWN",
    });
  } catch (error) {
    if (error instanceof AlipayNotConfigured) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    return NextResponse.json({ error: "退款查询失败，请稍后重试" }, { status: 502 });
  }
}