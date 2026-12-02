"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PaidSample } from "@/components/PaidSample";
import { SKUS, type SkuId } from "@/lib/skus";
import type { CategoryId } from "@/lib/categories";

type Pending = {
  outTradeNo: string;
  amount: string;
  sku: string;
  skuName: string;
};

type Ticket = Pending & { payUrl: string };

function packLine(category?: CategoryId): string {
  if (category === "design") return "三档价、微信文案和设计底稿在成稿里。下面先看这一类的长图长什么样。";
  if (category === "photo") return "三档价、微信文案和拍摄单在成稿里。下面先看这一类的长图长什么样。";
  if (category === "dev") return "三档价、微信文案和页面清单在成稿里。下面先看这一类的长图长什么样。";
  if (category === "other") return "三档价、微信文案和流程底稿在成稿里。下面先看这一类的长图长什么样。";
  return "三档价、微信文案和课件在成稿里。下面先看这一类的长图长什么样。";
}

export function PayPanel(props: {
  mode: "locked" | "more";
  draftId: string;
  title?: string;
  suggestedRange?: string;
  biggestGap?: string;
  credits: number;
  source: string;
  pending: Pending[];
  payHint?: string;
  payReady?: boolean;
  categoryName?: string;
  categoryId?: CategoryId;
  brief?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [copied, setCopied] = useState("");

  async function buy(sku: SkuId) {
    setBusy(sku);
    setError("");
    setTicket(null);
    try {
      const response = await fetch("/api/pay/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ draftId: props.draftId, sku }),
      });
      const data = (await response.json()) as Ticket & { error?: string };
      if (!response.ok || !data.payUrl) {
        setError(data.error || "下单失败");
        setBusy("");
        return;
      }
      setTicket(data);
      setBusy("");
    } catch {
      setError("网络中断了，请再试一次。");
      setBusy("");
    }
  }

  async function unlock() {
    setBusy("credit");
    setError("");
    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ draftId: props.draftId }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error || "解锁失败");
        setBusy("");
        return;
      }
      router.refresh();
    } catch {
      setError("网络中断了，请再试一次。");
      setBusy("");
    }
  }

  async function check(outTradeNo: string) {
    setBusy(`check:${outTradeNo}`);
    setError("");
    try {
      const response = await fetch("/api/pay/query", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ outTradeNo }),
      });
      const data = (await response.json()) as { state?: string; error?: string };
      if (!response.ok) {
        setError(data.error || "查单失败");
        setBusy("");
        return;
      }
      if (data.state === "pending") {
        setError("支付宝还是待支付。付完再查一次。");
        setBusy("");
        return;
      }
      if (data.state === "closed") {
        setError("这笔订单已关闭，未扣款。你可以重新点上方套餐下单。");
        if (ticket?.outTradeNo === outTradeNo) setTicket(null);
        setBusy("");
        router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setError("网络中断了，请再试一次。");
      setBusy("");
    }
  }

  async function closeOrder(outTradeNo: string) {
    setBusy(`close:${outTradeNo}`);
    setError("");
    try {
      const response = await fetch("/api/pay/close", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ outTradeNo }),
      });
      const data = (await response.json()) as { status?: string; state?: string; error?: string };
      if (response.status === 409) {
        setError(data.error || "这笔订单已支付，正在刷新成稿。");
        setBusy("");
        router.refresh();
        return;
      }
      if (!response.ok) {
        setError(data.error || "关单失败");
        setBusy("");
        return;
      }
      if (ticket?.outTradeNo === outTradeNo) setTicket(null);
      setBusy("");
      router.refresh();
    } catch {
      setError("网络中断了，请再试一次。");
      setBusy("");
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
    } catch {
      setCopied("");
      setError("复制失败，请手动选中订单号。");
    }
  }

  const visiblePending = props.pending.filter((item) => item.outTradeNo !== ticket?.outTradeNo);

  return (
    <section className="stack">
      {props.mode === "locked" ? (
        <p className="banner">
          {props.source === "fallback"
            ? "来源：本地成稿引擎（未配置大模型密钥或接口回退，已按你的描述生成）。三档价、开单底稿和长图在付款后打开。"
            : "来源：DeepSeek 深度思考成稿。当前只展示免费区间和最大漏项，三档价、开单底稿和长图在付款后打开。"}
        </p>
      ) : null}
      {props.payReady === false ? (
        <p className="banner warn">
          支付宝商户密钥还没接上，现在点解锁会返回 503 下单失败，不会假装已支付。请先按 README 配置支付宝密钥，或往下查看付费样例长图。
        </p>
      ) : null}
      {props.mode === "locked" ? (
        <article className="sheet">
          <header className="sheet-head">
            <div>
              <p className="sheet-brand">开口价</p>
              <p className="sheet-meta">{props.categoryName ?? "这一单"}</p>
            </div>
            <p className="sheet-meta">未解锁</p>
          </header>
          <div className="sheet-body">
            <p className="sheet-label">建议总价区间</p>
            <h1 className="range">{props.suggestedRange}</h1>
            <p className="job">{props.title}</p>
            <p className="callout">
              <strong>最大漏项</strong>
              {props.biggestGap}
            </p>
            <div className="locked-rows" aria-hidden="true">
              <div className="locked-row">
                友好价 <i>····</i>
              </div>
              <div className="locked-row">
                标准价 <i>····</i>
              </div>
              <div className="locked-row">
                底气价 <i>····</i>
              </div>
            </div>
            <p className="sheet-foot">{packLine(props.categoryId)}</p>
          </div>
        </article>
      ) : null}
      {props.payHint ? <p className="banner">{props.payHint}</p> : null}
      {props.mode === "locked" && props.credits > 0 ? (
        <div className="credit-line">
          <span>还剩 {props.credits} 次额度</span>
          <button type="button" className="btn" disabled={busy !== ""} onClick={() => void unlock()}>
            {busy === "credit" ? "正在解锁…" : "用 1 次打开"}
          </button>
        </div>
      ) : null}
      <div className={props.mode === "locked" ? "sku-grid" : "sku-grid single"}>
        {props.mode === "locked" ? (
          <button type="button" className="sku sku-main" disabled={busy !== ""} onClick={() => void buy("single")}>
            <span className="sku-name">{busy === "single" ? "正在下单…" : SKUS.single.name}</span>
            <span className="sku-price">¥{SKUS.single.amount}</span>
            <span className="sku-note">只打开这一单的成稿和长图</span>
          </button>
        ) : null}
        <button type="button" className="sku" disabled={busy !== ""} onClick={() => void buy("pack3")}>
          <span className="sku-name">{busy === "pack3" ? "正在下单…" : SKUS.pack3.name}</span>
          <span className="sku-price">¥{SKUS.pack3.amount}</span>
          <span className="sku-note">
            {props.mode === "locked" ? "含本次解锁，另剩 2 次" : "再买 3 次额度"}
          </span>
        </button>
      </div>
      {visiblePending.map((item) => (
        <div className="order-box" key={item.outTradeNo}>
          <p>
            待支付 · {item.skuName} · ¥{item.amount}
          </p>
          <p className="mono">{item.outTradeNo}</p>
          <div className="row">
            <button type="button" className="btn tiny" onClick={() => void copy(item.outTradeNo)}>
              {copied === item.outTradeNo ? "已复制" : "复制订单号"}
            </button>
            <button
              type="button"
              className="btn tiny ghost"
              disabled={busy !== ""}
              onClick={() => void check(item.outTradeNo)}
            >
              {busy === `check:${item.outTradeNo}` ? "查询中…" : "我已支付，查单"}
            </button>
            <button
              type="button"
              className="btn tiny ghost"
              disabled={busy !== ""}
              onClick={() => void closeOrder(item.outTradeNo)}
            >
              {busy === `close:${item.outTradeNo}` ? "关单中…" : "关闭此单"}
            </button>
          </div>
        </div>
      ))}
      {ticket ? (
        <div className="order-box highlight">
          <p>
            订单已生成 · {ticket.skuName} · ¥{ticket.amount}
          </p>
          <p className="hint">
            先复制商户订单号（找回成稿用），再去支付宝付。30 分钟内有效。同步回跳不算成交，付完请点「我已支付，查单」；异步通知验签通过也会自动发货。
          </p>
          <p className="mono">{ticket.outTradeNo}</p>
          <div className="row">
            <button type="button" className="btn tiny ghost" onClick={() => void copy(ticket.outTradeNo)}>
              {copied === ticket.outTradeNo ? "已复制" : "复制订单号"}
            </button>
            <a className="btn tiny" href={ticket.payUrl}>
              去支付宝支付
            </a>
            <button
              type="button"
              className="btn tiny ghost"
              disabled={busy !== ""}
              onClick={() => void check(ticket.outTradeNo)}
            >
              {busy === `check:${ticket.outTradeNo}` ? "查询中…" : "我已支付，查单"}
            </button>
          </div>
        </div>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
      {props.mode === "locked" ? <PaidSample category={props.categoryId} /> : null}
    </section>
  );
}
