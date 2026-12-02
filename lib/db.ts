import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { CategoryId } from "./categories";
import type { Quote } from "./quote";
import type { SkuId } from "./skus";

export type DraftRow = {
  id: string;
  session_id: string;
  category: string;
  brief: string;
  quote_json: string;
  source: string;
  unlocked: number;
  created_at: string;
};

export type OrderRow = {
  out_trade_no: string;
  session_id: string;
  draft_id: string;
  sku: string;
  amount: string;
  status: string;
  trade_no: string | null;
  fulfilled_at: string | null;
  created_at: string;
};

const globalForDb = globalThis as unknown as { kkjDb?: DatabaseSync };

export function openDatabase(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      credits INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      category TEXT NOT NULL,
      brief TEXT NOT NULL,
      quote_json TEXT NOT NULL,
      source TEXT NOT NULL,
      unlocked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orders (
      out_trade_no TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      draft_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      amount TEXT NOT NULL,
      status TEXT NOT NULL,
      trade_no TEXT,
      fulfilled_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notify_events (
      notify_id TEXT PRIMARY KEY,
      out_trade_no TEXT NOT NULL,
      trade_status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS refunds (
      out_request_no TEXT PRIMARY KEY,
      out_trade_no TEXT NOT NULL,
      amount TEXT NOT NULL,
      status TEXT NOT NULL,
      fund_change TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  return db;
}

export function getDb(): DatabaseSync {
  if (!globalForDb.kkjDb) {
    const dir = process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
    fs.mkdirSync(dir, { recursive: true });
    globalForDb.kkjDb = openDatabase(path.join(dir, "kaikoujia.sqlite"));
  }
  return globalForDb.kkjDb;
}

export function ensureSession(db: DatabaseSync, id: string, now = new Date().toISOString()): void {
  db.prepare(
    `INSERT INTO sessions (id, credits, created_at) VALUES (?, 0, ?)
     ON CONFLICT(id) DO NOTHING`,
  ).run(id, now);
}

export function insertDraft(
  db: DatabaseSync,
  input: {
    id: string;
    sessionId: string;
    category: CategoryId;
    brief: string;
    quote: Quote;
    source: "model" | "fallback";
    now?: string;
  },
): void {
  db.prepare(
    `INSERT INTO drafts (id, session_id, category, brief, quote_json, source, unlocked, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
  ).run(
    input.id,
    input.sessionId,
    input.category,
    input.brief,
    JSON.stringify(input.quote),
    input.source,
    input.now ?? new Date().toISOString(),
  );
}

export function countRecentDrafts(db: DatabaseSync, sessionId: string, sinceIso: string): number {
  const row = db
    .prepare(`SELECT COUNT(*) AS c FROM drafts WHERE session_id = ? AND created_at > ?`)
    .get(sessionId, sinceIso) as { c: number };
  return row.c;
}

export function getDraft(db: DatabaseSync, id: string): DraftRow | undefined {
  return db.prepare(`SELECT * FROM drafts WHERE id = ?`).get(id) as DraftRow | undefined;
}

export function getCredits(db: DatabaseSync, sessionId: string): number {
  const row = db.prepare(`SELECT credits FROM sessions WHERE id = ?`).get(sessionId) as
    | { credits: number }
    | undefined;
  return row?.credits ?? 0;
}

export function insertOrder(
  db: DatabaseSync,
  input: {
    outTradeNo: string;
    sessionId: string;
    draftId: string;
    sku: SkuId;
    amount: string;
    now?: string;
  },
): void {
  db.prepare(
    `INSERT INTO orders (out_trade_no, session_id, draft_id, sku, amount, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
  ).run(
    input.outTradeNo,
    input.sessionId,
    input.draftId,
    input.sku,
    input.amount,
    input.now ?? new Date().toISOString(),
  );
}

export function getOrder(db: DatabaseSync, outTradeNo: string): OrderRow | undefined {
  return db.prepare(`SELECT * FROM orders WHERE out_trade_no = ?`).get(outTradeNo) as OrderRow | undefined;
}

/** 仅复用 25 分钟内的待支付订单，避免接近 timeout_express=30m 超时关单。 */
export function findPendingOrder(
  db: DatabaseSync,
  draftId: string,
  sku: SkuId,
  nowMs = Date.now(),
): OrderRow | undefined {
  const cutoff = new Date(nowMs - 25 * 60 * 1000).toISOString();
  return db
    .prepare(
      `SELECT * FROM orders
       WHERE draft_id = ? AND sku = ? AND status = 'pending' AND created_at > ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(draftId, sku, cutoff) as OrderRow | undefined;
}

export function listPaidTrades(
  db: DatabaseSync,
  draftId: string,
): { outTradeNo: string; tradeNo: string; amount: string; viaCredit?: boolean }[] {
  const rows = db
    .prepare(
      `SELECT out_trade_no, trade_no, amount FROM orders
       WHERE draft_id = ? AND status = 'paid' AND trade_no IS NOT NULL AND trade_no != ''
       ORDER BY fulfilled_at DESC`,
    )
    .all(draftId) as { out_trade_no: string; trade_no: string; amount: string }[];
  return rows.map((row) => ({
    outTradeNo: row.out_trade_no,
    tradeNo: row.trade_no,
    amount: row.amount,
  }));
}

export function listSessionPackTrades(
  db: DatabaseSync,
  sessionId: string,
): { outTradeNo: string; tradeNo: string; amount: string; viaCredit: true }[] {
  const rows = db
    .prepare(
      `SELECT out_trade_no, trade_no, amount FROM orders
       WHERE session_id = ? AND sku = 'pack3' AND status = 'paid' AND trade_no IS NOT NULL AND trade_no != ''
       ORDER BY fulfilled_at DESC LIMIT 1`,
    )
    .all(sessionId) as { out_trade_no: string; trade_no: string; amount: string }[];
  return rows.map((row) => ({
    outTradeNo: row.out_trade_no,
    tradeNo: row.trade_no,
    amount: row.amount,
    viaCredit: true as const,
  }));
}

export function listPendingOrders(db: DatabaseSync, draftId: string): OrderRow[] {
  return db
    .prepare(
      `SELECT * FROM orders WHERE draft_id = ? AND status = 'pending' ORDER BY created_at DESC`,
    )
    .all(draftId) as OrderRow[];
}
