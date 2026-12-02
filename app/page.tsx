import Link from "next/link";
import { Frame } from "@/components/Frame";
import { PaidSample } from "@/components/PaidSample";
import { PayReadyBadge } from "@/components/PayReadyBadge";
import { SKUS } from "@/lib/skus";

export default function HomePage() {
  return (
    <Frame>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Vibe Pay · PAYATHON 2026</p>
          <h1>把心里价，说成今天就能发出去的一单。</h1>
          <p className="lede">
            家教、设计、开发和校园摄影最常亏在两件事：不敢报价，报了又漏项。开口价把它收成三档价、一段微信文案；用支付宝电脑网站支付解锁成稿和长图。
          </p>
          <PayReadyBadge />
          <div className="actions">
            <Link className="btn" href="/new">
              写这一单
            </Link>
            <Link className="btn ghost" href="/orders">
              我付过，找回成稿
            </Link>
          </div>
          <ol className="steps">
            <li>
              <b>01 写下</b>
              <span>用大白话描述这一单</span>
            </li>
            <li>
              <b>02 看漏项</b>
              <span>免费看见区间和最大缺口</span>
            </li>
            <li>
              <b>03 解锁</b>
              <span>验签或查单通过后打开成稿</span>
            </li>
          </ol>
        </div>
      </section>
      <section className="loop" aria-label="Vibe Pay 收款闭环">
        <p className="loop-kicker">网页应用收款闭环</p>
        <ol className="loop-steps">
          <li>
            <strong>免费</strong>
            <span>区间 + 最大漏项</span>
          </li>
          <li>
            <strong>下单</strong>
            <span>page.pay · 服务端锁价</span>
          </li>
          <li>
            <strong>放行</strong>
            <span>异步验签或 trade.query</span>
          </li>
          <li>
            <strong>发货</strong>
            <span>成稿 · 长图 · trade_no</span>
          </li>
        </ol>
      </section>
      <PaidSample interactive />
      <section className="plans">
        <article className="plan">
          <p className="plan-kicker">这一单</p>
          <h2>单次解锁</h2>
          <p className="plan-price">¥{SKUS.single.amount}</p>
          <p>只打开当前这一单的成稿和长图。</p>
        </article>
        <article className="plan plan-ink">
          <p className="plan-kicker">接着开</p>
          <h2>三单包</h2>
          <p className="plan-price">¥{SKUS.pack3.amount}</p>
          <p>打开当前这一单，并留下 2 次额度。</p>
        </article>
      </section>
    </Frame>
  );
}
