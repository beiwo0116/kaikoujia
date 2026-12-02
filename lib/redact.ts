import type { Quote } from "./quote";

/** 未付款页面允许出现的字段。其余内容不得下发到浏览器。 */
export function lockedView(quote: Quote): {
  title: string;
  suggestedRange: string;
  biggestGap: string;
} {
  return {
    title: quote.title,
    suggestedRange: quote.suggestedRange,
    biggestGap: quote.biggestGap,
  };
}
