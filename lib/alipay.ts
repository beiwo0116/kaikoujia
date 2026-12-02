import fs from "node:fs";
import path from "node:path";
import { AlipaySdk } from "alipay-sdk";
import type { FulfillInput } from "./fulfill";

export class AlipayNotConfigured extends Error {
  constructor() {
    super("还没有配置支付宝密钥");
    this.name = "AlipayNotConfigured";
  }
}

export type AlipayConfigSource = "env" | "sandbox-file" | "none";

type ResolvedAlipayConfig = {
  source: Exclude<AlipayConfigSource, "none">;
  appId: string;
  privateKey: string;
  alipayPublicKey: string;
  keyType: "PKCS1" | "PKCS8";
  sellerId: string;
  sellerEmail: string;
  cacheSignature: string;
};

type SandboxFileJson = {
  appId?: string;
  appPrivateKey?: string;
  appPrivatePkcsKey?: string;
  alipayPublicKey?: string;
  merchant?: { userId?: string; email?: string };
};

let cachedFileKey = "";
let cachedFileConfig: ResolvedAlipayConfig | null = null;

function cleanKey(raw: string): string {
  return raw.replace(/\\n/g, "\n").trim();
}

function detectKeyType(privateKey: string, fallback: "PKCS1" | "PKCS8"): "PKCS1" | "PKCS8" {
  const envHint = process.env.ALIPAY_KEY_TYPE?.trim().toUpperCase();
  if (envHint === "PKCS1" || envHint === "PKCS8") return envHint;
  if (privateKey.includes("BEGIN RSA PRIVATE KEY")) return "PKCS1";
  if (privateKey.includes("BEGIN PRIVATE KEY")) return "PKCS8";
  return fallback;
}

function configPath(): string {
  return (
    process.env.ALIPAY_CONFIG_FILE?.trim() ||
    path.join(process.cwd(), ".alipay-sandbox.json")
  );
}

function readEnvConfig(): ResolvedAlipayConfig | null {
  const appId = process.env.ALIPAY_APP_ID?.trim() ?? "";
  const privateKey = cleanKey(process.env.ALIPAY_PRIVATE_KEY ?? "");
  const alipayPublicKey = cleanKey(process.env.ALIPAY_PUBLIC_KEY ?? "");
  if (!appId || !privateKey || !alipayPublicKey) return null;
  const keyType = detectKeyType(privateKey, "PKCS8");
  const sellerId = process.env.ALIPAY_SELLER_ID?.trim() ?? "";
  const sellerEmail = process.env.ALIPAY_SELLER_EMAIL?.trim() ?? "";
  return {
    source: "env",
    appId,
    privateKey,
    alipayPublicKey,
    keyType,
    sellerId,
    sellerEmail,
    cacheSignature: `env:${appId}:${keyType}:${privateKey.length}:${alipayPublicKey.length}`,
  };
}

function readSandboxFileConfig(): ResolvedAlipayConfig | null {
  const file = configPath();
  let mtime = "";
  try {
    mtime = String(fs.statSync(file).mtimeMs);
  } catch {
    cachedFileKey = "";
    cachedFileConfig = null;
    return null;
  }
  const key = `${file}:${mtime}`;
  if (cachedFileKey === key) return cachedFileConfig;

  cachedFileKey = key;
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as SandboxFileJson;
    const appId = raw?.appId?.trim() ?? "";
    const pkcs1Key = cleanKey(raw?.appPrivatePkcsKey ?? "");
    const pkcs8Key = cleanKey(raw?.appPrivateKey ?? "");
    const privateKey = pkcs1Key || pkcs8Key;
    const alipayPublicKey = cleanKey(raw?.alipayPublicKey ?? "");
    if (!appId || !privateKey || !alipayPublicKey) {
      cachedFileConfig = null;
      return null;
    }
    const keyType = pkcs1Key
      ? detectKeyType(pkcs1Key, "PKCS1")
      : detectKeyType(pkcs8Key, "PKCS8");
    cachedFileConfig = {
      source: "sandbox-file",
      appId,
      privateKey,
      alipayPublicKey,
      keyType,
      sellerId: raw?.merchant?.userId?.trim() ?? "",
      sellerEmail: raw?.merchant?.email?.trim() ?? "",
      cacheSignature: `file:${key}:${appId}:${keyType}`,
    };
  } catch {
    cachedFileConfig = null;
  }
  return cachedFileConfig;
}

/** 优先读取环境变量（正式/自定义部署），未配齐时回退读取本地沙箱配置文件。 */
export function resolveAlipayConfig(): ResolvedAlipayConfig | null {
  return readEnvConfig() ?? readSandboxFileConfig();
}

export function alipayConfigSource(): AlipayConfigSource {
  return resolveAlipayConfig()?.source ?? "none";
}

export function alipayConfigured(): boolean {
  return resolveAlipayConfig() !== null;
}

export function appBaseUrl(): string {
  return (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function isPublicBase(base: string): boolean {
  try {
    const parsed = new URL(base);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1") {
      return false;
    }
    if (host.endsWith(".local")) return false;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export function expectedAppId(): string {
  const cfg = resolveAlipayConfig();
  if (!cfg) throw new AlipayNotConfigured();
  return cfg.appId;
}

export function expectedSeller(): { sellerId: string; sellerEmail: string } {
  const cfg = resolveAlipayConfig();
  return {
    sellerId: cfg?.sellerId ?? "",
    sellerEmail: cfg?.sellerEmail ?? "",
  };
}

let cached: AlipaySdk | null = null;
let cachedKey = "";

/** 用官方 SDK 签名和验签，不在业务代码里手写 RSA。 */
export function getAlipay(): AlipaySdk {
  const cfg = resolveAlipayConfig();
  if (!cfg) throw new AlipayNotConfigured();
  const gateway = (
    process.env.ALIPAY_GATEWAY || "https://openapi-sandbox.dl.alipaydev.com/gateway.do"
  ).trim();
  const cacheKey = `${cfg.cacheSignature}:${gateway}`;
  if (!cached || cachedKey !== cacheKey) {
    cached = new AlipaySdk({
      appId: cfg.appId,
      privateKey: cfg.privateKey,
      alipayPublicKey: cfg.alipayPublicKey,
      gateway,
      signType: "RSA2",
      keyType: cfg.keyType,
      timeout: 15000,
    });
    cachedKey = cacheKey;
  }
  return cached;
}

export function notifyIsValid(sdk: AlipaySdk, params: Record<string, string>): boolean {
  return sdk.checkNotifySignV2(params);
}

function assertPayUrl(url: string): string {
  const parsed = new URL(url);
  const host = parsed.hostname;
  const allowed =
    parsed.protocol === "https:" &&
    (host === "openapi.alipay.com" ||
      host.endsWith(".alipay.com") ||
      host.endsWith(".alipaydev.com"));
  if (!allowed) throw new Error("支付链接不是支付宝网关");
  return url;
}

export function createPayUrl(input: { outTradeNo: string; amount: string; subject: string }): string {
  const base = appBaseUrl();
  const options: {
    returnUrl: string;
    notifyUrl?: string;
    bizContent: Record<string, string>;
  } = {
    returnUrl: `${base}/pay/return`,
    bizContent: {
      out_trade_no: input.outTradeNo,
      product_code: "FAST_INSTANT_TRADE_PAY",
      total_amount: input.amount,
      subject: input.subject,
      timeout_express: "30m",
    },
  };
  // 没有公网地址时省略 notify_url，由服务端主动查单兜底
  if (isPublicBase(base)) options.notifyUrl = `${base}/api/pay/notify`;
  const url = getAlipay().pageExecute("alipay.trade.page.pay", "GET", options);
  return assertPayUrl(url);
}

function field(data: Record<string, unknown>, camel: string, snake: string): string {
  const value = data[camel] ?? data[snake];
  return value == null ? "" : String(value);
}

export async function queryTrade(outTradeNo: string): Promise<FulfillInput | { missing: true }> {
  const result = (await getAlipay().exec("alipay.trade.query", {
    bizContent: { out_trade_no: outTradeNo },
  })) as Record<string, unknown>;
  const code = field(result, "code", "code");
  if (code !== "10000") {
    const sub = field(result, "subCode", "sub_code");
    if (sub === "ACQ.TRADE_NOT_EXIST") return { missing: true };
    const message = field(result, "subMsg", "sub_msg") || field(result, "msg", "msg") || "查单失败";
    throw new Error(message);
  }
  return {
    outTradeNo: field(result, "outTradeNo", "out_trade_no") || outTradeNo,
    appId: expectedAppId(),
    totalAmount: field(result, "totalAmount", "total_amount"),
    tradeStatus: field(result, "tradeStatus", "trade_status"),
    tradeNo: field(result, "tradeNo", "trade_no"),
  };
}

export async function refundTrade(input: {
  outTradeNo: string;
  refundAmount: string;
  outRequestNo: string;
  reason?: string;
}): Promise<Record<string, unknown>> {
  const bizContent: Record<string, string> = {
    out_trade_no: input.outTradeNo,
    refund_amount: input.refundAmount,
    out_request_no: input.outRequestNo,
  };
  if (input.reason) bizContent.refund_reason = input.reason;
  return (await getAlipay().exec("alipay.trade.refund", { bizContent })) as Record<string, unknown>;
}

export async function refundQuery(
  outTradeNo: string,
  outRequestNo: string,
): Promise<Record<string, unknown>> {
  return (await getAlipay().exec("alipay.trade.fastpay.refund.query", {
    bizContent: { out_trade_no: outTradeNo, out_request_no: outRequestNo },
  })) as Record<string, unknown>;
}

export async function closeTrade(outTradeNo: string): Promise<Record<string, unknown>> {
  return (await getAlipay().exec("alipay.trade.close", {
    bizContent: { out_trade_no: outTradeNo },
  })) as Record<string, unknown>;
}

export { field as tradeField };
