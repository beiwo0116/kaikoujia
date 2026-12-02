import { alipayConfigSource, alipayConfigured, appBaseUrl, isPublicBase, type AlipayConfigSource } from "./alipay";

export type PayStatus = {
  product: string;
  track: string;
  payMethod: string;
  productCode: string;
  timeoutExpress: string;
  alipayConfigured: boolean;
  configSource: AlipayConfigSource;
  llmConfigured: boolean;
  llmModel: string;
  gateway: "sandbox" | "production" | "custom";
  appBaseUrl: string;
  notifyUrl: string;
  returnUrl: string;
  /** 异步通知能否打到本机：localhost / 内网地址通常收不到 */
  publicNotifyLikely: boolean;
};

function gatewayKind(): PayStatus["gateway"] {
  const gateway = (process.env.ALIPAY_GATEWAY || "").trim();
  if (!gateway || gateway.includes("alipaydev.com")) return "sandbox";
  if (gateway.includes("openapi.alipay.com")) return "production";
  return "custom";
}

function looksPublic(base: string): boolean {
  return isPublicBase(base);
}

/** 不返回任何密钥，只给演示页和赛道自检用。 */
export function getPayStatus(): PayStatus {
  const base = appBaseUrl();
  return {
    product: "开口价",
    track: "Vibe Pay",
    payMethod: "alipay.trade.page.pay",
    productCode: "FAST_INSTANT_TRADE_PAY",
    timeoutExpress: "30m",
    alipayConfigured: alipayConfigured(),
    configSource: alipayConfigSource(),
    llmConfigured: Boolean(process.env.LLM_API_KEY?.trim() || process.env.DEEPSEEK_API_KEY?.trim()),
    llmModel: process.env.LLM_MODEL?.trim() || "deepseek-flash",
    gateway: gatewayKind(),
    appBaseUrl: base,
    notifyUrl: `${base}/api/pay/notify`,
    returnUrl: `${base}/pay/return`,
    publicNotifyLikely: looksPublic(base),
  };
}
