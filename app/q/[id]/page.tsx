import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Frame } from "@/components/Frame";
import { PayPanel } from "@/components/PayPanel";
import { UnlockedQuote } from "@/components/UnlockedQuote";
import { alipayConfigured } from "@/lib/alipay";
import {
  getCredits,
  getDb,
  getDraft,
  listPaidTrades,
  listPendingOrders,
  listSessionPackTrades,
} from "@/lib/db";
import { isCategory, categoryLabel } from "@/lib/categories";
import { withKits } from "@/lib/kits";
import { DRAFT_ID_RE } from "@/lib/ids";
import { parseQuote } from "@/lib/quote";
import { lockedView } from "@/lib/redact";
import { readSessionId } from "@/lib/session";
import { getSku } from "@/lib/skus";

export const metadata: Metadata = { title: "这一单" };
export const dynamic = "force-dynamic";

export default async function QuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pay?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (!DRAFT_ID_RE.test(id)) notFound();
  const sessionId = await readSessionId();
  if (!sessionId) notFound();
  const db = getDb();
  const draft = getDraft(db, id);
  if (!draft || draft.session_id !== sessionId) notFound();
  const parsed = parseQuote(JSON.parse(draft.quote_json));
  if (!parsed) notFound();
  const category = isCategory(draft.category) ? draft.category : "other";
  const quote = withKits(parsed, category, draft.brief);
  const credits = getCredits(db, sessionId);
  const pending = listPendingOrders(db, draft.id).map((order) => ({
    outTradeNo: order.out_trade_no,
    amount: order.amount,
    sku: order.sku,
    skuName: getSku(order.sku)?.name ?? order.sku,
  }));
  const kind = isCategory(draft.category) ? categoryLabel(draft.category) : "其他";
  const directTrades = listPaidTrades(db, draft.id);
  const trades =
    directTrades.length > 0
      ? directTrades
      : draft.unlocked === 1
        ? listSessionPackTrades(db, sessionId)
        : [];
  const payReady = alipayConfigured();
  const payHint =
    query.pay === "pending"
      ? "跳回本页还不算付款成功。请点「我已支付，查单」，以支付宝查询结果为准。"
      : query.pay === "closed"
        ? "上一笔订单已关闭且未扣款。如需解锁，请重新点击下方套餐发起支付。"
        : undefined;

  return (
    <Frame>
      <div className="stage">
      {draft.unlocked === 1 ? (
        <>
          <UnlockedQuote
            quote={quote}
            source={draft.source}
            credits={credits}
            categoryName={kind}
            trades={trades}
          />
          <PayPanel
            mode="more"
            draftId={draft.id}
            credits={credits}
            source={draft.source}
            pending={pending.filter((item) => item.sku === "pack3")}
            payReady={payReady}
          />
        </>
      ) : (
        <PayPanel
          mode="locked"
          draftId={draft.id}
          {...lockedView(quote)}
          credits={credits}
          source={draft.source}
          categoryName={kind}
          categoryId={category}
          brief={draft.brief}
          pending={pending}
          payHint={payHint}
          payReady={payReady}
        />
      )}
      </div>
    </Frame>
  );
}
