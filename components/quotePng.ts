export type LongQuote = {
  title: string;
  suggestedRange: string;
  biggestGap: string;
  summary: string;
  tiers: { name: string; priceLabel: string; includes: string[]; cuts: string[] }[];
  gaps: { title: string; fix: string }[];
  paymentPlan: { deposit: string; balance: string; note: string };
  wechatCopy: string;
  objectionReply: string;
  kits?: { kind: string; title: string; body: string }[];
};

export function downloadQuotePng(quote: LongQuote, origin: string) {
  const href = renderQuotePng(quote, origin);
  if (!href) return;
  const link = document.createElement("a");
  link.href = href;
  link.download = "开口价.png";
  link.click();
}

export function renderQuotePng(quote: LongQuote, origin: string): string | null {
  const width = 1080;
  const pad = 72;
  const inner = width - pad * 2;
  const font = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
  const measured = document.createElement("canvas").getContext("2d");
  if (!measured) return null;
  const pen = measured;

  function wrap(text: string, size: number, weight: string): string[] {
    pen.font = `${weight} ${size}px ${font}`;
    const out: string[] = [];
    for (const para of text.split("\n")) {
      let line = "";
      const source = para.length ? para : " ";
      for (const ch of source) {
        const next = line + ch;
        if (pen.measureText(next).width > inner && line) {
          out.push(line);
          line = ch.trim() ? ch : "";
        } else {
          line = next;
        }
      }
      out.push(line);
    }
    return out;
  }

  type Block = { text: string; size: number; color: string; weight: string; gap: number };
  const blocks: Block[] = [
    { text: "开口价", size: 28, color: "#b8432f", weight: "700", gap: 18 },
    { text: quote.title, size: 54, color: "#1e1a16", weight: "700", gap: 12 },
    { text: quote.suggestedRange, size: 40, color: "#1f6b4a", weight: "700", gap: 16 },
    { text: quote.summary, size: 28, color: "#3d342c", weight: "400", gap: 28 },
  ];
  for (const tier of quote.tiers) {
    blocks.push({
      text: `${tier.name}  ${tier.priceLabel}`,
      size: 34,
      color: "#1e1a16",
      weight: "700",
      gap: 8,
    });
    blocks.push({
      text: `包含：${tier.includes.join("、")}`,
      size: 26,
      color: "#3d342c",
      weight: "400",
      gap: 4,
    });
    blocks.push({
      text: tier.cuts.length ? `砍掉：${tier.cuts.join("、")}` : "这一档不砍范围",
      size: 26,
      color: "#74685c",
      weight: "400",
      gap: 18,
    });
  }
  blocks.push({ text: `最大漏项：${quote.biggestGap}`, size: 28, color: "#b8432f", weight: "700", gap: 10 });
  for (const gap of quote.gaps) {
    blocks.push({
      text: `${gap.title}：${gap.fix}`,
      size: 26,
      color: "#3d342c",
      weight: "400",
      gap: 8,
    });
  }
  blocks.push({
    text: `定金 ${quote.paymentPlan.deposit}`,
    size: 26,
    color: "#1e1a16",
    weight: "400",
    gap: 6,
  });
  blocks.push({
    text: `尾款 ${quote.paymentPlan.balance}`,
    size: 26,
    color: "#1e1a16",
    weight: "400",
    gap: 6,
  });
  blocks.push({ text: quote.paymentPlan.note, size: 26, color: "#74685c", weight: "400", gap: 22 });
  blocks.push({ text: "发给客户", size: 28, color: "#b8432f", weight: "700", gap: 8 });
  blocks.push({ text: quote.wechatCopy, size: 28, color: "#1e1a16", weight: "400", gap: 16 });
  blocks.push({ text: `客户嫌贵：${quote.objectionReply}`, size: 26, color: "#3d342c", weight: "400", gap: 28 });
  if (quote.kits?.length) {
    blocks.push({ text: "这次带着去开单", size: 34, color: "#b8432f", weight: "700", gap: 14 });
    for (const kit of quote.kits) {
      blocks.push({
        text: `${kit.kind} · ${kit.title}`,
        size: 30,
        color: "#1e1a16",
        weight: "700",
        gap: 8,
      });
      blocks.push({
        text: kit.body,
        size: 26,
        color: "#3d342c",
        weight: "400",
        gap: 16,
      });
    }
  }
  blocks.push({ text: `${origin} · 开口价`, size: 24, color: "#74685c", weight: "400", gap: 8 });
  blocks.push({ text: "报价草稿，不是发票或法律意见。", size: 22, color: "#94887c", weight: "400", gap: 0 });

  let height = 88;
  const laid = blocks.map((block) => {
    const lines = wrap(block.text, block.size, block.weight);
    const lineHeight = Math.round(block.size * 1.45);
    const used = lines.length * lineHeight + block.gap;
    const top = height;
    height += used;
    return { block, lines, lineHeight, top };
  });
  height += 64;
  if (height > 16000) height = 16000;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fffaf3";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#b8432f";
  ctx.fillRect(0, 0, width, 16);

  for (const item of laid) {
    if (item.top > height - 40) break;
    ctx.fillStyle = item.block.color;
    ctx.font = `${item.block.weight} ${item.block.size}px ${font}`;
    ctx.textBaseline = "top";
    item.lines.forEach((line, index) => {
      const y = item.top + index * item.lineHeight;
      if (y < height - 28) ctx.fillText(line, pad, y);
    });
  }

  return canvas.toDataURL("image/png");
}
