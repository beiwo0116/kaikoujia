"use client";

import { useState } from "react";
import type { Quote } from "@/lib/quote";
import type { QuoteKit } from "@/lib/kits";
import { downloadQuotePng } from "./quotePng";
import { QuoteLongImage } from "./QuoteLongImage";

function kitText(kit: QuoteKit): string {
  return `${kit.kind} · ${kit.title}\n${kit.use}\n\n${kit.body}`;
}

export type PaidTradeItem = {
  outTradeNo: string;
  tradeNo: string;
  amount: string;
  viaCredit?: boolean;
};

export function UnlockedQuote(props: {
  quote: Quote;
  source: string;
  credits: number;
  categoryName?: string;
  trades?: PaidTradeItem[];
}) {
  const [copiedWechat, setCopiedWechat] = useState(false);
  const [copiedKit, setCopiedKit] = useState("");
  const [copiedValue, setCopiedValue] = useState("");
  const quote = props.quote;

  async function copy() {
    try {
      await navigator.clipboard.writeText(quote.wechatCopy);
      setCopiedWechat(true);
    } catch {
      setCopiedWechat(false);
    }
  }

  async function copyKit(kit: QuoteKit) {
    try {
      await navigator.clipboard.writeText(kitText(kit));
      setCopiedKit(kit.title);
    } catch {
      setCopiedKit("");
    }
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
    } catch {
      setCopiedValue("");
    }
  }

  return (
    <article className="stack">
      <p className="banner">
        {props.source === "fallback"
          ? "来源：本地成稿引擎（未配置大模型密钥或接口回退，已按你的描述生成）。下面可以直接复制，也可以下载 1080 宽长图。"
          : "来源：DeepSeek 深度思考成稿。下面可以直接复制发给客户，也可以下载 1080 宽长图。"}
      </p>
      {quote.kits.length ? (
        <section className="sheet kit-board">
          <header className="sheet-head">
            <div>
              <p className="sheet-brand">付款后能直接用</p>
              <p className="sheet-meta">按你的描述写成的底稿</p>
            </div>
            <p className="sheet-meta">{quote.kits.length} 份</p>
          </header>
          <div className="sheet-body stack">
            {quote.kits.map((kit) => (
              <article key={kit.title} className="kit">
                <header>
                  <span className="kit-kind">{kit.kind}</span>
                  <strong>{kit.title}</strong>
                  <button type="button" className="text-btn" onClick={() => void copyKit(kit)}>
                    {copiedKit === kit.title ? "已复制" : "复制全文"}
                  </button>
                </header>
                <p className="kit-use">{kit.use}</p>
                <pre className="doc">{kit.body}</pre>
              </article>
            ))}
          </div>
        </section>
      ) : null}
      <section className="sheet">
        <header className="sheet-head">
          <div>
            <p className="sheet-brand">开口价</p>
            <p className="sheet-meta">{props.categoryName ?? "成稿"} · 已解锁</p>
          </div>
          <p className="sheet-meta">可发送</p>
        </header>
        <div className="sheet-body stack">
          <div className="quote-top">
            <div>
              <p className="kicker">这一单</p>
              <h1>{quote.title}</h1>
            </div>
            <p className="range">{quote.suggestedRange}</p>
          </div>
          <p>{quote.summary}</p>
          <div className="tiers">
            {quote.tiers.map((tier) => (
              <section key={tier.key} className={`tier tier-${tier.key}`}>
                <header>
                  <strong>{tier.name}</strong>
                  <span>{tier.priceLabel}</span>
                </header>
                <p>包含：{tier.includes.join("、")}</p>
                <p className="muted">{tier.cuts.length ? `砍掉：${tier.cuts.join("、")}` : "这一档不砍范围"}</p>
              </section>
            ))}
          </div>
          <ol className="notes">
            {quote.gaps.map((gap, index) => (
              <li key={gap.title}>
                <span className="num">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{gap.title}</strong>
                  <em>{gap.risk}</em>
                  <span className="fix">{gap.fix}</span>
                </div>
              </li>
            ))}
          </ol>
          <div className="pay-split">
            <div>
              <span>定金</span>
              <p>{quote.paymentPlan.deposit}</p>
            </div>
            <div>
              <span>尾款</span>
              <p>{quote.paymentPlan.balance}</p>
            </div>
          </div>
          <p className="pay-note muted">{quote.paymentPlan.note}</p>
          <div className="bubble">
            <span className="bubble-label">发给客户</span>
            <pre className="copy">{quote.wechatCopy}</pre>
          </div>
          <blockquote className="reply">
            <span>客户嫌贵</span>
            {quote.objectionReply}
          </blockquote>
          <ul className="assume">
            {quote.assumptions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>
      <QuoteLongImage quote={quote} note="宽 1080 像素。往下滑动可看完整张，下载得到的就是这一张。" />
      <div className="row">
        <button type="button" className="btn" onClick={() => void copy()}>
          {copiedWechat ? "已复制微信文案" : "复制微信文案"}
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => downloadQuotePng(quote, window.location.origin)}
        >
          下载长图
        </button>
      </div>
      <p className="hint">还剩 {props.credits} 次额度。长图底部带开口价的链接，方便别人也来开一单。</p>
      {(props.trades ?? []).map((trade) => (
        <div className="order-box trade-receipt" key={`${trade.outTradeNo}-${trade.tradeNo}`}>
          <p>
            <strong>
              {trade.viaCredit ? "三单包付款凭证" : "本单付款凭证"} · 已支付 ¥{trade.amount}
            </strong>
          </p>
          <div className="trade-fields">
            <div>
              <span className="kicker">支付宝交易号（trade_no）</span>
              <p className="mono">{trade.tradeNo}</p>
            </div>
            <div>
              <span className="kicker">商户订单号（out_trade_no）</span>
              <p className="mono">{trade.outTradeNo}</p>
            </div>
          </div>
          <p className="hint">
            两者不是同一个号：支付宝交易号对应支付宝账单流水（平台验单用）；KKJ 开头的商户订单号用于换浏览器找回成稿。
          </p>
          <div className="row">
            <button type="button" className="btn tiny" onClick={() => void copyText(trade.tradeNo)}>
              {copiedValue === trade.tradeNo ? "已复制交易号" : "复制支付宝交易号"}
            </button>
            <button type="button" className="btn tiny ghost" onClick={() => void copyText(trade.outTradeNo)}>
              {copiedValue === trade.outTradeNo ? "已复制商户单号" : "复制商户订单号"}
            </button>
          </div>
        </div>
      ))}
    </article>
  );
}
