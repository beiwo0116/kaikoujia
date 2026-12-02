import { NextResponse } from "next/server";
import { AlipayNotConfigured, closeTrade, expectedAppId, queryTrade, tradeField } from "@/lib/alipay";
import { getDb, getOrder } from "@/lib/db";
import { fulfillVerifiedTrade } from "@/lib/fulfill";
import { OUT_TRADE_NO_RE } from "@/lib/ids";
import { readSessionId } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { outTradeNo?: string };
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
  if (order.status !== "pending") {
    return NextResponse.json({ error: "只有待支付订单才能关闭" }, { status: 400 });
  }
  try {
    // 关单前先查单确认结果，已支付的不能关，直接校验后补发
    const remote = await queryTrade(order.out_trade_no);
    if (!("missing" in remote)) {
      if (remote.tradeStatus === "TRADE_SUCCESS" || remote.tradeStatus === "TRADE_FINISHED") {
        const fulfilled = fulfillVerifiedTrade(db, remote, expectedAppId());
        if (fulfilled.ok) {
          return NextResponse.json(
            { error: "该单已支付并已解锁，请刷新页面查看成稿", state: fulfilled.state },
            { status: 409 },
          );
        }
        return NextResponse.json({ error: "该单状态异常，请刷新后核对" }, { status: 409 });
      }
      if (remote.tradeStatus === "TRADE_CLOSED") {
        db.prepare(`UPDATE orders SET status = 'closed' WHERE out_trade_no = ? AND status = 'pending'`).run(
          order.out_trade_no,
        );
        return NextResponse.json({ outTradeNo: order.out_trade_no, status: "closed" });
      }
    }
    const result = await closeTrade(order.out_trade_no);
    const code = tradeField(result, "code", "code");
    const sub = tradeField(result, "subCode", "sub_code");
    if (code !== "10000" && sub !== "ACQ.TRADE_NOT_EXIST") {
      return NextResponse.json(
        { error: tradeField(result, "subMsg", "sub_msg") || "关单失败" },
        { status: 502 },
      );
    }
    db.prepare(`UPDATE orders SET status = 'closed' WHERE out_trade_no = ? AND status = 'pending'`).run(
      order.out_trade_no,
    );
    return NextResponse.json({ outTradeNo: order.out_trade_no, status: "closed" });
  } catch (error) {
    if (error instanceof AlipayNotConfigured) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    return NextResponse.json({ error: "关单失败，请稍后重试" }, { status: 502 });
  }
}
