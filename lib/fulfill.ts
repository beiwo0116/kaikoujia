import type { DatabaseSync } from "node:sqlite";
import { ensureSession } from "./db";
import { sameAmount } from "./money";

export type FulfillInput = {
  outTradeNo: string;
  appId: string;
  totalAmount: string;
  tradeStatus: string;
  tradeNo?: string;
};

export type FulfillResult =
  | {
      ok: true;
      state: "pending" | "fulfilled" | "already" | "closed";
      draftId: string;
      sessionId: string;
    }
  | { ok: false; reason: "unknown_order" | "app_mismatch" | "amount_mismatch" | "bad_amount" | "bad_sku" };

type OrderSnap = {
  status: string;
  sku: string;
  draft_id: string;
  session_id: string;
  amount: string;
};

export function tradeFromNotify(params: Record<string, string>): FulfillInput {
  return {
    outTradeNo: params.out_trade_no ?? "",
    appId: params.app_id ?? "",
    totalAmount: params.total_amount ?? "",
    tradeStatus: params.trade_status ?? "",
    tradeNo: params.trade_no,
  };
}

export function fulfillVerifiedTrade(
  db: DatabaseSync,
  trade: FulfillInput,
  expectedAppId: string,
): FulfillResult {
  const order = db
    .prepare(
      `SELECT status, sku, draft_id, session_id, amount FROM orders WHERE out_trade_no = ?`,
    )
    .get(trade.outTradeNo) as OrderSnap | undefined;
  if (!order) return { ok: false, reason: "unknown_order" };
  if (trade.appId !== expectedAppId) return { ok: false, reason: "app_mismatch" };

  let paidOk = true;
  try {
    paidOk = sameAmount(trade.totalAmount, order.amount);
  } catch {
    return { ok: false, reason: "bad_amount" };
  }
  if (!paidOk) return { ok: false, reason: "amount_mismatch" };

  if (trade.tradeStatus === "TRADE_CLOSED") {
    if (order.status === "pending") {
      db.prepare(`UPDATE orders SET status = 'closed' WHERE out_trade_no = ? AND status = 'pending'`).run(
        trade.outTradeNo,
      );
    }
    if (order.status === "paid") {
      return { ok: true, state: "already", draftId: order.draft_id, sessionId: order.session_id };
    }
    return { ok: true, state: "closed", draftId: order.draft_id, sessionId: order.session_id };
  }

  const success = trade.tradeStatus === "TRADE_SUCCESS" || trade.tradeStatus === "TRADE_FINISHED";
  if (!success) {
    return { ok: true, state: "pending", draftId: order.draft_id, sessionId: order.session_id };
  }
  if (order.status === "paid") {
    return { ok: true, state: "already", draftId: order.draft_id, sessionId: order.session_id };
  }
  if (order.sku !== "single" && order.sku !== "pack3") {
    return { ok: false, reason: "bad_sku" };
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const fresh = db
      .prepare(
        `SELECT status, sku, draft_id, session_id, amount FROM orders WHERE out_trade_no = ?`,
      )
      .get(trade.outTradeNo) as OrderSnap;
    if (fresh.status === "paid") {
      if (trade.tradeNo) {
        db.prepare(
          `UPDATE orders SET trade_no = COALESCE(trade_no, ?) WHERE out_trade_no = ?`,
        ).run(trade.tradeNo, trade.outTradeNo);
      }
      db.exec("COMMIT");
      return { ok: true, state: "already", draftId: fresh.draft_id, sessionId: fresh.session_id };
    }
    const updated = db
      .prepare(
        `UPDATE orders SET status = 'paid', trade_no = ?, fulfilled_at = ?
         WHERE out_trade_no = ? AND status IN ('pending', 'closed')`,
      )
      .run(trade.tradeNo ?? null, new Date().toISOString(), trade.outTradeNo);
    if (Number(updated.changes) !== 1) {
      db.exec("COMMIT");
      return { ok: true, state: "already", draftId: fresh.draft_id, sessionId: fresh.session_id };
    }

    if (fresh.sku === "single") {
      db.prepare(`UPDATE drafts SET unlocked = 1 WHERE id = ?`).run(fresh.draft_id);
    } else {
      ensureSession(db, fresh.session_id);
      db.prepare(`UPDATE sessions SET credits = credits + 3 WHERE id = ?`).run(fresh.session_id);
      const draft = db.prepare(`SELECT unlocked FROM drafts WHERE id = ?`).get(fresh.draft_id) as
        | { unlocked: number }
        | undefined;
      if (draft && draft.unlocked === 0) {
        const spent = db
          .prepare(`UPDATE sessions SET credits = credits - 1 WHERE id = ? AND credits >= 1`)
          .run(fresh.session_id);
        if (Number(spent.changes) === 1) {
          db.prepare(`UPDATE drafts SET unlocked = 1 WHERE id = ?`).run(fresh.draft_id);
        }
      }
    }
    db.exec("COMMIT");
    return { ok: true, state: "fulfilled", draftId: fresh.draft_id, sessionId: fresh.session_id };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function unlockWithCredit(
  db: DatabaseSync,
  sessionId: string,
  draftId: string,
): { ok: true; already: boolean } | { ok: false; reason: "not_found" | "no_credit" } {
  const draft = db
    .prepare(`SELECT session_id, unlocked FROM drafts WHERE id = ?`)
    .get(draftId) as { session_id: string; unlocked: number } | undefined;
  if (!draft || draft.session_id !== sessionId) return { ok: false, reason: "not_found" };
  if (draft.unlocked === 1) return { ok: true, already: true };

  db.exec("BEGIN IMMEDIATE");
  try {
    const spent = db
      .prepare(`UPDATE sessions SET credits = credits - 1 WHERE id = ? AND credits >= 1`)
      .run(sessionId);
    if (Number(spent.changes) !== 1) {
      db.exec("ROLLBACK");
      return { ok: false, reason: "no_credit" };
    }
    db.prepare(`UPDATE drafts SET unlocked = 1 WHERE id = ? AND unlocked = 0`).run(draftId);
    db.exec("COMMIT");
    return { ok: true, already: false };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
