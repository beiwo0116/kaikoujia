"use client";

import { useEffect, useState } from "react";
import { renderQuotePng, type LongQuote } from "./quotePng";

export function QuoteLongImage(props: { quote: LongQuote; note: string }) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    try {
      setSrc(renderQuotePng(props.quote, window.location.origin) ?? "");
    } catch {
      setSrc("");
    }
  }, [props.quote]);

  return (
    <figure className="longfig">
      <figcaption>
        <span className="kicker">长图</span>
        {props.note}
      </figcaption>
      <div className="longframe">
        {src ? <img src={src} alt="开口价长图，宽 1080 像素，可直接发到微信" /> : <p className="hint">长图还在画，稍等片刻。</p>}
      </div>
    </figure>
  );
}
