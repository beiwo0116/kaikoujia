"use client";

import { useMemo, useState } from "react";
import { categoryLabel, type CategoryId } from "@/lib/categories";
import { previewBrief } from "@/lib/kits";
import { fallbackQuote } from "@/lib/quote";
import { QuoteLongImage } from "./QuoteLongImage";

const SAMPLE_TABS: CategoryId[] = ["tutor", "design", "dev", "photo"];

export function PaidSample(props: { category?: CategoryId; brief?: string; interactive?: boolean }) {
  const [selected, setSelected] = useState<CategoryId>(props.category ?? "tutor");
  const category = props.interactive ? selected : (props.category ?? "tutor");
  const brief = previewBrief(category, props.interactive ? undefined : props.brief);
  const quote = useMemo(() => fallbackQuote({ category, brief }), [category, brief]);
  const label = categoryLabel(category);

  return (
    <article className="sheet sample">
      <header className="sheet-head">
        <div>
          <p className="sheet-brand">长图示例</p>
          <p className="sheet-meta">{label} · 宽 1080，可发微信</p>
        </div>
        <p className="sample-seal">示例</p>
      </header>
      <div className="sheet-body stack">
        <p className="sheet-foot sample-lead">
          报价、发给客户的话、开单底稿排在同一张图里。框内可以滑动。你自己的描述会另画一张，付款后下载。
        </p>
        {props.interactive ? (
          <div className="sample-tabs" role="tablist" aria-label="切换示例品类">
            {SAMPLE_TABS.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={category === id}
                className={category === id ? "sample-tab on" : "sample-tab"}
                onClick={() => setSelected(id)}
              >
                {categoryLabel(id)}
              </button>
            ))}
          </div>
        ) : null}
        <QuoteLongImage quote={quote} note="往下滑动看完整张。" />
      </div>
    </article>
  );
}
