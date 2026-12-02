"use client";

import { useEffect, useState } from "react";

type Status = {
  alipayConfigured: boolean;
  configSource?: "env" | "sandbox-file" | "none";
  llmConfigured: boolean;
  llmModel?: string;
  gateway: string;
  publicNotifyLikely: boolean;
};

export function PayReadyBadge() {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let alive = true;
    void fetch("/api/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Status | null) => {
        if (alive && data) setStatus(data);
      })
      .catch(() => {
        if (alive) setStatus(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!status) return null;

  if (!status.alipayConfigured) {
    return (
      <p className="ready-badge warn">
        支付宝密钥还没接上。免费区间和付费样例可以先看，发起收款前请先在环境变量或本地沙箱文件中填好密钥（未配置时下单会返回 503，不会假装已支付）。
      </p>
    );
  }

  const gate = status.gateway === "sandbox" ? "沙箱" : status.gateway === "production" ? "正式" : "自定义网关";
  const notify = status.publicNotifyLikely
    ? "异步通知地址是公网"
    : "本机地址收不到异步通知，回跳后请点「我已支付，查单」";
  const engine = status.llmConfigured
    ? `报价走 ${status.llmModel || "DeepSeek"} 深度思考`
    : "报价走本地成稿";

  return (
    <p className="ready-badge ok">
      Vibe Pay 收款已就绪 · {gate} · {notify} · {engine}
    </p>
  );
}
