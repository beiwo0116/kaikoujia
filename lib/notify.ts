import type { DatabaseSync } from "node:sqlite";
import type { AlipaySdk } from "alipay-sdk";
import { fulfillVerifiedTrade, tradeFromNotify, type FulfillResult } from "./fulfill";
import { notifyIsValid } from "./alipay";

export function acceptNotify(
  db: DatabaseSync,
  sdk: AlipaySdk,
  params: Record<string, string>,
  expectedAppId: string,
  expectedSeller?: { sellerId: string; sellerEmail: string },
): { http: "success" | "failure"; result?: FulfillResult } {
  if (!notifyIsValid(sdk, params)) return { http: "failure" };
  if (expectedSeller && (expectedSeller.sellerId || expectedSeller.sellerEmail)) {
    const sellerOk =
      (expectedSeller.sellerId && params.seller_id === expectedSeller.sellerId) ||
      (expectedSeller.sellerEmail && params.seller_email === expectedSeller.sellerEmail);
    if (!sellerOk) return { http: "failure" };
  }
  // 退款/关单/分账事件不是付款成功通知：确认收到但不发货
  if (params.out_biz_no || params.gmt_refund || params.refund_fee) return { http: "success" };
  const result = fulfillVerifiedTrade(db, tradeFromNotify(params), expectedAppId);
  if (!result.ok) return { http: "failure", result };
  if (params.notify_id) {
    db.prepare(
      `INSERT INTO notify_events (notify_id, out_trade_no, trade_status, created_at)
       VALUES (?, ?, ?, ?) ON CONFLICT(notify_id) DO NOTHING`,
    ).run(params.notify_id, params.out_trade_no ?? "", params.trade_status ?? "", new Date().toISOString());
  }
  return { http: "success", result };
}