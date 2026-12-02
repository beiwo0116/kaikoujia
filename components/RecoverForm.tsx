"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RecoverForm(props: { initialError?: string }) {
  const router = useRouter();
  const [outTradeNo, setOutTradeNo] = useState("");
  const [error, setError] = useState(props.initialError ?? "");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/orders/recover", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ outTradeNo: outTradeNo.trim() }),
      });
      const data = (await response.json()) as { draftId?: string; state?: string; error?: string };
      if (!response.ok || !data.draftId) {
        setError(data.error || "找不到这笔订单");
        setBusy(false);
        return;
      }
      if (data.state === "pending") {
        setError("这笔还没支付成功。付完后再找回。");
        setBusy(false);
        router.push(`/q/${data.draftId}?pay=pending`);
        return;
      }
      if (data.state === "closed") {
        setError("这笔订单已关闭，未扣款。正在回到报价页，可重新下单。");
        setBusy(false);
        router.push(`/q/${data.draftId}?pay=closed`);
        return;
      }
      router.push(`/q/${data.draftId}`);
    } catch {
      setError("网络中断了，请再试一次。");
      setBusy(false);
    }
  }

  return (
    <form
      className="stack panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void submit();
      }}
    >
      <label className="field">
        <span>订单号</span>
        <input
          value={outTradeNo}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="KKJ 开头"
          onChange={(event) => setOutTradeNo(event.target.value)}
        />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button className="btn" type="submit" disabled={busy || outTradeNo.trim().length < 8}>
        {busy ? "正在查单…" : "查单并打开成稿"}
      </button>
      <p className="hint">找回后，这个浏览器会切到该订单对应的额度。订单号等于取货凭证，不要公开贴出来。</p>
    </form>
  );
}
