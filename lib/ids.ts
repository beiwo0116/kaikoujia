import { randomBytes } from "node:crypto";

export function createSessionId(): string {
  return `ses_${randomBytes(12).toString("hex")}`;
}

export function createDraftId(): string {
  return `dft_${randomBytes(12).toString("hex")}`;
}

/** 支付宝商户订单号：字母数字，不重复。 */
export function createOutTradeNo(): string {
  const t = Date.now().toString(36);
  const r = randomBytes(8).toString("hex");
  return `KKJ${t}${r}`;
}

export const SESSION_ID_RE = /^ses_[a-f0-9]{24}$/;
export const DRAFT_ID_RE = /^dft_[a-f0-9]{24}$/;
export const OUT_TRADE_NO_RE = /^KKJ[a-z0-9]{10,50}$/;
