import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { AlipayNotConfigured, refundTrade, tradeField } from "@/lib/alipay";
import { getDb, getOrder } from "@/lib/db";
import { OUT_TRADE_NO_RE } from "@/lib/ids";
import { normalizeAmount } from "@/lib/money";
import { readSessionId } from "@/lib/session";

export const runtime = "nodejs";

const cents = (value: string) => Math.round(Number(value) * 100);

export async function POST(request: Request) {
  let body: { outTradeNo?: string; refundAmount?: string; outRequestNo?: string; reason?: string };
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
  if (order.status !== "paid") {
    return NextResponse.json({ error: "只有已支付的订单才能退款" }, { status: 400 });
  }

  const existing = body.outRequestNo
    ? (db
        .prepare(`SELECT * FROM refunds WHERE out_request_no = ?`)
        .get(body.outRequestNo) as { out_trade_no: string; amount: string; status: string } | undefined)
    : undefined;
  if (existing && existing.out_trade_no !== order.out_trade_no) {
    return NextResponse.json({ error: "退款请求号与订单不匹配" }, { status: 400 });
  }

  let amount: string;
  try {
    amount = normalizeAmount(existing ? existing.amount : (body.refundAmount ?? order.amount));
  } catch {
    return NextResponse.json({ error: "退款金额无效" }, { status: 400 });
  }
  if (body.refundAmount && existing && normalizeAmount(body.refundAmount) !== existing.amount) {
    return NextResponse.json({ error: "重试退款必须复用原金额" }, { status: 400 });
  }
  if (!existing) {
    const rows = db
      .prepare(`SELECT amount FROM refunds WHERE out_trade_no = ? AND status != 'failed'`)
      .all(order.out_trade_no) as { amount: string }[];
    const used = rows.reduce((sum, row) => sum + cents(row.amount), 0);
    if (used + cents(amount) > cents(order.amount)) {
      return NextResponse.json({ error: "累计退款不能超过实付金额" }, { status: 400 });
    }
  }

  const outRequestNo = existing ? body.outRequestNo! : `RF${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const now = new Date().toISOString();
  if (!existing) {
    db.prepare(
      `INSERT INTO refunds (out_request_no, out_trade_no, amount, status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?)`,
    ).run(outRequestNo, order.out_trade_no, amount, now, now);
  }

  try {
    const result = await refundTrade({
      outTradeNo: order.out_trade_no,
      refundAmount: amount,
      outRequestNo,
      reason: body.reason,
    });
    const code = tradeField(result, "code", "code");
    if (code !== "10000") {
      db.prepare(`UPDATE refunds SET status = 'failed', updated_at = ? WHERE out_request_no = ?`).run(
        new Date().toISOString(),
        outRequestNo,
      );
      return NextResponse.json(
        { error: tradeField(result, "subMsg", "sub_msg") || "退款失败" },
        { status: 502 },
      );
    }
    const fundChange = tradeField(result, "fundChange", "fund_change");
    const status = fundChange === "Y" ? "confirmed" : "pending";
    db.prepare(`UPDATE refunds SET status = ?, fund_change = ?, updated_at = ? WHERE out_request_no = ?`).run(
      status,
      fundChange || null,
      new Date().toISOString(),
      outRequestNo,
    );
    return NextResponse.json({
      outTradeNo: order.out_trade_no,
      outRequestNo,
      refundAmount: amount,
      fundChange,
      refundStatus: status,
    });
  } catch (error) {
    if (error instanceof AlipayNotConfigured) {
      if (!existing) {
        db.prepare(`DELETE FROM refunds WHERE out_request_no = ? AND status = 'pending'`).run(outRequestNo);
      }
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    // 网络异常保留 pending，重试复用同一 out_request_no
    return NextResponse.json({ outTradeNo: order.out_trade_no, outRequestNo, refundStatus: "pending" });
  }
}