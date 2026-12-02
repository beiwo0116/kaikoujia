import { queryTrade } from "./alipay";
import { getDb, getOrder } from "./db";
import { fulfillVerifiedTrade, type FulfillResult } from "./fulfill";
import { expectedAppId } from "./alipay";

export async function reconcile(outTradeNo: string): Promise<FulfillResult> {
  const db = getDb();
  const order = getOrder(db, outTradeNo);
  if (!order) return { ok: false, reason: "unknown_order" };
  if (order.status === "paid") {
    return { ok: true, state: "already", draftId: order.draft_id, sessionId: order.session_id };
  }
  if (order.status === "closed") {
    return { ok: true, state: "closed", draftId: order.draft_id, sessionId: order.session_id };
  }
  const trade = await queryTrade(outTradeNo);
  if ("missing" in trade) {
    return { ok: true, state: "pending", draftId: order.draft_id, sessionId: order.session_id };
  }
  return fulfillVerifiedTrade(db, trade, expectedAppId());
}
