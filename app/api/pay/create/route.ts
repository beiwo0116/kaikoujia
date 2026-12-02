import { NextResponse } from "next/server";
import { AlipayNotConfigured, createPayUrl } from "@/lib/alipay";
import { findPendingOrder, getDb, getDraft, insertOrder } from "@/lib/db";
import { createOutTradeNo, DRAFT_ID_RE } from "@/lib/ids";
import { readOrCreateSessionId } from "@/lib/session";
import { getSku } from "@/lib/skus";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { draftId?: string; sku?: string };
  try {
    body = (await request.json()) as { draftId?: string; sku?: string };
  } catch {
    return NextResponse.json({ error: "请求无效" }, { status: 400 });
  }
  const draftId = body.draftId ?? "";
  const sku = getSku(body.sku ?? "");
  if (!DRAFT_ID_RE.test(draftId) || !sku) {
    return NextResponse.json({ error: "请求无效" }, { status: 400 });
  }
  const sessionId = await readOrCreateSessionId();
  const db = getDb();
  const draft = getDraft(db, draftId);
  if (!draft || draft.session_id !== sessionId) {
    return NextResponse.json({ error: "找不到这一单" }, { status: 404 });
  }
  if (sku.id === "single" && draft.unlocked === 1) {
    return NextResponse.json({ error: "这一单已经解锁" }, { status: 400 });
  }

  const pending = findPendingOrder(db, draftId, sku.id);
  const outTradeNo = pending?.out_trade_no ?? createOutTradeNo();
  if (!pending) {
    insertOrder(db, {
      outTradeNo,
      sessionId,
      draftId,
      sku: sku.id,
      amount: sku.amount,
    });
  }

  try {
    const payUrl = createPayUrl({
      outTradeNo,
      amount: sku.amount,
      subject: sku.subject,
    });
    return NextResponse.json({
      outTradeNo,
      amount: sku.amount,
      sku: sku.id,
      skuName: sku.name,
      subject: sku.subject,
      payUrl,
    });
  } catch (error) {
    if (!pending) {
      db.prepare(`DELETE FROM orders WHERE out_trade_no = ? AND status = 'pending'`).run(outTradeNo);
    }
    if (error instanceof AlipayNotConfigured) {
      return NextResponse.json(
        { error: "支付宝商户还没接上，这次没能发起支付。成稿还在这一页，接上后即可付款解锁。" },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: "支付宝下单失败，请稍后再试。" }, { status: 502 });
  }
}
