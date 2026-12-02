import type { Metadata } from "next";
import { Frame } from "@/components/Frame";
import { RecoverForm } from "@/components/RecoverForm";

export const metadata: Metadata = { title: "找回" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  missing: "回跳里没有商户订单号，请手动粘贴 KKJ 开头的订单号查询。",
  unknown: "找不到这笔商户订单号，请核对是否以 KKJ 开头。",
  config: "支付宝密钥尚未配置，暂时无法向支付宝查单。",
  query: "向支付宝查单暂时失败，请稍后重试。",
};

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string }>;
}) {
  const query = await searchParams;
  const code = query.e ?? "";
  const initialError = ERRORS[code] || (code ? "查单没有完成，请用订单号再试一次。" : "");
  return (
    <Frame>
      <div className="page-head">
        <p className="eyebrow">取货凭证</p>
        <h1>找回成稿</h1>
        <p className="lede">支付回跳丢了也没关系。订单号还在的话，向支付宝查一次，成功就打开成稿。</p>
      </div>
      <RecoverForm initialError={initialError} />
    </Frame>
  );
}
