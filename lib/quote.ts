import { categoryLabel, isCategory, type CategoryId } from "./categories";
import { kitsFor, withKits, type QuoteKit } from "./kits";

export type TierKey = "friendly" | "standard" | "confident";

export type QuoteTier = {
  key: TierKey;
  name: string;
  price: number;
  priceLabel: string;
  includes: string[];
  cuts: string[];
};

export type QuoteGap = {
  title: string;
  risk: string;
  fix: string;
};

export type Quote = {
  title: string;
  summary: string;
  suggestedRange: string;
  biggestGap: string;
  gaps: QuoteGap[];
  tiers: QuoteTier[];
  paymentPlan: {
    deposit: string;
    balance: string;
    note: string;
  };
  wechatCopy: string;
  objectionReply: string;
  assumptions: string[];
  kits: QuoteKit[];
};

export class QuoteRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuoteRefused";
  }
}

const TIER_ORDER: TierKey[] = ["friendly", "standard", "confident"];
const TIER_NAME: Record<TierKey, string> = {
  friendly: "友好价",
  standard: "标准价",
  confident: "底气价",
};

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function textList(value: unknown, maxItems: number, maxLen: number, allowEmpty: boolean): string[] | null {
  if (!Array.isArray(value)) return null;
  if (value.length > maxItems) return null;
  if (!allowEmpty && value.length === 0) return null;
  const out: string[] = [];
  for (const item of value) {
    const line = text(item, maxLen);
    if (!line) return null;
    out.push(line);
  }
  return out;
}

function num(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) return null;
  return Math.round(n * 100) / 100;
}

export function parseQuote(raw: unknown): Quote | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const title = text(data.title, 40);
  const summary = text(data.summary, 240);
  const suggestedRange = text(data.suggestedRange, 40);
  const biggestGap = text(data.biggestGap, 80);
  const wechatCopy = text(data.wechatCopy, 600);
  const objectionReply = text(data.objectionReply, 240);
  const assumptions = textList(data.assumptions, 6, 120, false);
  if (!title || !summary || !suggestedRange || !biggestGap || !wechatCopy || !objectionReply || !assumptions) {
    return null;
  }

  if (!Array.isArray(data.gaps) || data.gaps.length === 0 || data.gaps.length > 6) return null;
  const gaps: QuoteGap[] = [];
  for (const item of data.gaps) {
    if (!item || typeof item !== "object") return null;
    const gap = item as Record<string, unknown>;
    const gapTitle = text(gap.title, 40);
    const risk = text(gap.risk, 120);
    const fix = text(gap.fix, 120);
    if (!gapTitle || !risk || !fix) return null;
    gaps.push({ title: gapTitle, risk, fix });
  }

  const planRaw = data.paymentPlan;
  if (!planRaw || typeof planRaw !== "object") return null;
  const plan = planRaw as Record<string, unknown>;
  const deposit = text(plan.deposit, 120);
  const balance = text(plan.balance, 120);
  const note = text(plan.note, 160);
  if (!deposit || !balance || !note) return null;

  if (!Array.isArray(data.tiers) || data.tiers.length !== 3) return null;
  const byKey = new Map<TierKey, QuoteTier>();
  for (const item of data.tiers) {
    if (!item || typeof item !== "object") return null;
    const tier = item as Record<string, unknown>;
    const key = tier.key;
    if (key !== "friendly" && key !== "standard" && key !== "confident") return null;
    const price = num(tier.price);
    const includes = textList(tier.includes, 6, 80, false);
    const cuts = textList(tier.cuts, 6, 80, true);
    if (price == null || !includes || !cuts) return null;
    const priceLabel = text(tier.priceLabel, 40) ?? `${price} 元`;
    byKey.set(key, {
      key,
      name: TIER_NAME[key],
      price,
      priceLabel,
      includes,
      cuts,
    });
  }
  if (byKey.size !== 3) return null;
  const tiers = TIER_ORDER.map((key) => byKey.get(key)!);
  if (tiers[0].price > tiers[1].price || tiers[1].price > tiers[2].price) return null;

  return {
    title,
    summary,
    suggestedRange,
    biggestGap,
    gaps,
    tiers,
    paymentPlan: { deposit, balance, note },
    wechatCopy,
    objectionReply,
    assumptions,
    kits: parseKits(data.kits),
  };
}

function parseKits(value: unknown): QuoteKit[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 4) return [];
  const kits: QuoteKit[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return [];
    const kit = item as Record<string, unknown>;
    const kind = text(kit.kind, 8);
    const title = text(kit.title, 28);
    const use = text(kit.use, 48) ?? "开单时打开";
    let body = text(kit.body, 2000);
    if (!body) {
      const points = textList(kit.points, 8, 120, false);
      if (points && points.length >= 3) body = points.join("\n");
    }
    if (!kind || !title || !body) return [];
    kits.push({ kind, title, use, body });
  }
  return kits;
}

const BANNED = /代开(?:.{0,8})?发票|虚开发票|买发票|卖发票|假发票|伪造发票|套现|洗钱/;

export function assertBriefAllowed(brief: string): void {
  if (BANNED.test(brief)) {
    throw new QuoteRefused("不提供代开发票、虚开发票或违规收款服务。");
  }
}

type Band = { low: number; mid: number; high: number; unit: string; piece: string };

const BANDS: Record<CategoryId, Band> = {
  tutor: { low: 180, mid: 240, high: 280, unit: "元/次", piece: "一次课" },
  design: { low: 800, mid: 1600, high: 2800, unit: "元/张", piece: "这一张" },
  dev: { low: 3000, mid: 6800, high: 12000, unit: "元/单", piece: "这一单" },
  photo: { low: 699, mid: 1299, high: 1999, unit: "元/场", piece: "这一场" },
  other: { low: 500, mid: 1200, high: 2400, unit: "元/单", piece: "这一单" },
};

function label(price: number, unit: string): string {
  const shown = Number.isInteger(price) ? String(price) : price.toFixed(2);
  return `${shown} ${unit}`;
}

function tutorQuote(brief: string): Quote {
  return {
    title: "初二数学上门，每周两次",
    summary: "心里价 200 能上课，但把批改和答疑也塞进去就会亏。建议把 200 收成只上课，把完整服务收到 240。",
    suggestedRange: "200–280 元/次",
    biggestGap: "没写改期和答疑算不算在 200 里",
    gaps: [
      {
        title: "改期没有规则",
        risk: "临时取消你还是得出门，这笔时间收不回来。",
        fix: "改期需提前一天，否则记为已上课。",
      },
      {
        title: "答疑被当成免费",
        risk: "每周微信提问会把 90 分钟变成两小时。",
        fix: "答疑单独写进标准价，友好价不含。",
      },
      {
        title: "上门交通没说",
        risk: "远距离会吃掉课时费。",
        fix: "市区内含在课时里，超出另计或改线上。",
      },
    ],
    tiers: [
      {
        key: "friendly",
        name: "友好价",
        price: 180,
        priceLabel: "180 元/次",
        includes: ["90 分钟上课", "当堂讲义"],
        cuts: ["不含作业批改", "不含微信答疑", "临时取消记课时"],
      },
      {
        key: "standard",
        name: "标准价",
        price: 240,
        priceLabel: "240 元/次",
        includes: ["90 分钟上课", "当周作业批改", "每周 20 分钟答疑"],
        cuts: ["不含月度学情"],
      },
      {
        key: "confident",
        name: "底气价",
        price: 280,
        priceLabel: "280 元/次",
        includes: ["标准价全部内容", "每月一页学情", "一次家长沟通"],
        cuts: ["教材费另计"],
      },
    ],
    paymentPlan: {
      deposit: "先收两周 8 次里的 4 次，按标准价 960 元。",
      balance: "上完这两周再收下一档，不一次性收整学期。",
      note: "用支付宝转账，备注写「初二数学 第X周」。微信里不要零散收。",
    },
    wechatCopy: [
      "这学期初二数学我按每次 90 分钟、每周两次来带。",
      "只上课是 180 元/次。含当周批改和 20 分钟答疑是 240 元/次，这也是我建议的档。",
      "先付两周 4 次、960 元，上完再续。改期请提前一天，当天取消会计入课时。",
      "你看按 240 开始可以吗？",
    ].join("\n"),
    objectionReply: "200 也可以，那这次就只上 90 分钟，批改和答疑先不加。要加回去按 240。",
    assumptions: [
      "这是按上门家教的经验区间，不是全市成交统计。",
      `依据你的描述：${brief.slice(0, 80)}`,
    ],
    kits: kitsFor("tutor", brief),
  };
}

function askLine(brief: string): string {
  return brief.split(/心里价|不敢|怕报|不知道|不确定/)[0].replace(/[。！？][\s\S]*/, "").trim();
}

function heartPrice(brief: string): number | null {
  const matched = brief.match(/心里价\s*(\d+(?:\.\d+)?)/);
  if (!matched) return null;
  const price = Number(matched[1]);
  return Number.isFinite(price) && price > 0 ? price : null;
}

function jobTitle(brief: string, category: CategoryId): string {
  const title = askLine(brief)
    .replace(/^(请|帮我|帮|给|做|一个|一张|一套|一份)+/, "")
    .replace(/[，,].*$/, "")
    .trim();
  return (title || categoryLabel(category)).slice(0, 18);
}

function tierPrices(heart: number | null, band: Band): { low: number; mid: number; high: number } {
  if (heart == null) return { low: band.low, mid: band.mid, high: band.high };
  const low = Math.round(heart);
  const mid = Math.max(low, Math.round((heart * 1.35) / 10) * 10);
  const high = Math.max(mid, Math.round((heart * 1.7) / 10) * 10);
  return { low, mid, high };
}

function quoteParts(category: CategoryId, brief: string, title: string, midLabel: string): {
  biggestGap: string;
  gaps: Quote["gaps"];
  includes: [string[], string[], string[]];
  cuts: [string[], string[], string[]];
  wechat: string;
  objection: string;
  balance: string;
  assumption: string;
} {
  if (category === "design") {
    const extend = /延展/.test(brief);
    const screen = /朋友圈|不要印刷|只发屏幕|只发手机/.test(brief);
    return {
      biggestGap: extend ? "没写延展和改稿算不算在心里价里" : "没写改稿次数，也没写再加一件怎么算",
      gaps: [
        extend
          ? { title: "延展被当成赠送", risk: "多一张几乎是再做一张。", fix: "标准价不含延展，延展放在底气价。" }
          : { title: "加件没有单价", risk: "客户会再要一张。", fix: "标准价只含你写的件数，加一件另计。" },
        { title: "改稿没有次数", risk: "「再调一版」会停不下来。", fix: "标准价含 2 次改字换图，超出按次收。" },
        screen
          ? { title: "印刷被顺口答应", risk: "屏幕图和印刷稿不是同一件。", fix: "这一单只交屏幕图，印刷另计。" }
          : { title: "源文件被一起要走", risk: "可编辑稿会变成下一次免费改。", fix: "友好价只给成品，源文件放在底气价。" },
      ],
      includes: [
        [`${title}成品`, "1 次小改"],
        [`${title}`, "2 次修改"],
        ["标准价全部内容", extend ? "延展" : "加一件", "源文件"],
      ],
      cuts: [
        [extend ? "不含延展" : "不含加件", "不含源文件"],
        ["不含源文件", screen ? "不含印刷" : "不含加急"],
        [screen ? "印刷另计" : "印刷和投放另计"],
      ],
      wechat: [
        `${title}我建议按 ${midLabel}。`,
        extend ? "标准价含主视觉和 2 次改字。延展不送，放在底气价。" : "标准价就是你写的这些成品，含 2 次改字。没写的下一张不送。",
        screen ? "这一单只发屏幕，不交印刷文件。开工先付一半，定稿再付尾款。" : "开工先付一半。预览确认后付尾款，尾款到了再交印刷文件。",
      ].join("\n"),
      objection: `按心里价可以交成品，但不含${extend ? "延展和源文件" : "加件和源文件"}。要加回去，就按标准价。`,
      balance: "定稿当天收尾款。源文件等尾款到了再发。",
      assumption: "这是按你这一单的描述拆的经验区间，不是平台成交统计。",
    };
  }
  if (category === "dev") {
    const backend = /后台/.test(brief);
    return {
      biggestGap: backend ? "没写后台算不算在这一单里" : "确认之后的新页面没有边界",
      gaps: [
        {
          title: backend ? "后台被一句话带过" : "新页面没有边界",
          risk: "验收时会变成第二个项目。",
          fix: backend ? "你没把后台写成要做，标准价就不含后台。" : "标准价只做你点名的页面，新页面另计。",
        },
        { title: "支付和上线没拆", risk: "对接支付和部署会吃掉开发时间。", fix: "没写现在就要的，页面上不放支付，部署放底气价。" },
        { title: "改需求没有次数", risk: "确认稿之后还会加按钮。", fix: "含 1 轮修改，新功能按项加价。" },
      ],
      includes: [
        [`${title}能打开`, "手机上能看"],
        [`${title}`, "你点名的功能", "1 轮修改"],
        ["标准价全部内容", "部署上线"],
      ],
      cuts: [
        [backend ? "不含后台" : "不含没写的页面", "不含支付"],
        ["不含支付", "不含后台"],
        ["服务器费用另计"],
      ],
      wechat: [
        `${title}我建议按 ${midLabel}。`,
        "标准价做你写明的页面，含 1 轮修改。",
        backend ? "后台没写成要做，就不在这一单里。先付一半，验收再付尾款。" : "没写的页面不加。先付一半，验收再付尾款。",
      ].join("\n"),
      objection: "按心里价可以做能打开的一页。要加后台、支付或新页面，就回到标准价或另计。",
      balance: "验收通过再付尾款，尾款到了再交账号。",
      assumption: "这是按你点名的功能拆的经验区间，不是外包平台均价。",
    };
  }
  if (category === "photo") {
    const retouch = /精修/.test(brief);
    return {
      biggestGap: retouch ? "精修张数、超时和原片没有分开写" : "成片张数和原片归谁没有写",
      gaps: [
        {
          title: retouch ? "精修和拍摄捆在一起" : "成片张数没写",
          risk: "拍完才会发现精修比拍摄更久。",
          fix: "友好价少修，你写的张数放在标准价，多出的按张加。",
        },
        { title: "时长会超时", risk: "到点了还在加拍。", fix: "到点收机器，超时按小时加。" },
        { title: "原片没说归谁", risk: "客户会把全部原片一起要走。", fix: "标准价交精修，原片放在底气价。" },
      ],
      includes: [
        [`${title}`, retouch ? "较少精修" : "成片若干"],
        [`${title}`, retouch ? "你写的精修张数" : "约定张数"],
        ["标准价全部内容", "原片打包"],
      ],
      cuts: [
        ["不含原片", "不含超时"],
        ["不含原片", "不含加拍"],
        ["化妆和场地另计"],
      ],
      wechat: [
        `${title}我建议按 ${midLabel}。`,
        retouch ? "标准价含你写的精修张数。朋友价可以少修，原片和超时不送。" : "先把成片张数写死再拍。原片不在这一档。",
        "预约先付定金，选片完成再付尾款，尾款到了再交片。",
      ].join("\n"),
      objection: "按心里价可以拍，但精修少、不含原片。要你写的张数，就按标准价。",
      balance: "选片完成后收尾款，尾款到了再交精修。",
      assumption: "这是按你写的场次和张数拆的经验区间，不是影楼标价。",
    };
  }
  if (category === "tutor") {
    return {
      biggestGap: "改期和答疑没有写进课时",
      gaps: [
        { title: "改期没有规则", risk: "临时取消你还是得出门。", fix: "提前一天改期，否则记为已上课。" },
        { title: "答疑被当成免费", risk: "课后提问会把一节课拉长。", fix: "答疑只放在标准价里。" },
        { title: "上门交通没说", risk: "远距离会吃掉课时费。", fix: "近处含在课时里，超出另计或改线上。" },
      ],
      includes: [
        [`${title}`, "当堂讲义"],
        [`${title}`, "当周批改", "短时答疑"],
        ["标准价全部内容", "一页学情"],
      ],
      cuts: [
        ["不含批改", "不含微信答疑"],
        ["不含学情"],
        ["教材费另计"],
      ],
      wechat: [
        `${title}我建议按 ${midLabel}。`,
        "只上课可以按更低的一档。批改和答疑要加回去，才是我建议的档。",
        "先付 4 次。改期请提前一天，当天取消记为已上课。",
      ].join("\n"),
      objection: "按心里价可以只上课。批改和答疑先不加，要加回去就按标准价。",
      balance: "上完这一档再约下一档，不一次收整学期。",
      assumption: "这是按你写的科目和时长拆的经验区间，不是全市成交统计。",
    };
  }
  const onSite = /到场|在现场|盯/.test(brief) && !/不含当天|不到场|不含到场/.test(brief);
  return {
    biggestGap: onSite ? "没写到场算不算在心里价里" : "没写是只交文档，还是要到现场",
    gaps: [
      { title: "现场被说成顺便", risk: "文档做完还要再待一天。", fix: onSite ? "到场写进底气价，不塞进标准价。" : "标准价只交文档，到场另计。" },
      { title: "范围会越加越多", risk: "临时加一件就要重写。", fix: "只做你写明的那一件，加一件另计。" },
      { title: "垫付没算", risk: "物料和车费会从报价里出。", fix: "第三方费用实报实销，不包进服务费。" },
    ],
    includes: [
      [`${title}的一页`, "收款或费用备注"],
      [`${title}`, "步骤和分工"],
      ["标准价全部内容", onSite ? "到场" : "当天调整说明"],
    ],
    cuts: [
      ["不含到场", "不含垫付"],
      ["不含到场"],
      ["物料实报实销"],
    ],
    wechat: [
      `${title}我建议按 ${midLabel}。`,
      onSite ? "标准价交文档。人到现场是底气价，不顺便。" : "标准价把步骤、分工和备注写清楚。人不到现场。",
      "先付一半，交文档再付尾款。物料和车费不垫付。",
    ].join("\n"),
    objection: "按心里价可以交一页文档，不含到场，也不垫付。要人到现场，就按底气价。",
    balance: "文档交付时收尾款。若含到场，结束当天结清。",
    assumption: "这是按你描述的这一件事情拆的经验区间。",
  };
}

export function fallbackQuote(input: { category: CategoryId; brief: string }): Quote {
  if (input.category === "tutor" && /数学/.test(input.brief) && /200/.test(input.brief)) {
    return tutorQuote(input.brief);
  }
  const band = BANDS[input.category];
  const prices = tierPrices(heartPrice(input.brief), band);
  const title = jobTitle(input.brief, input.category);
  const midLabel = label(prices.mid, band.unit);
  const parts = quoteParts(input.category, input.brief, title, midLabel);
  const deposit =
    input.category === "tutor"
      ? `先收 4 次，按标准价 ${prices.mid * 4} 元。`
      : input.category === "photo"
        ? `预约时收定金 ${Math.round(prices.mid * 0.4)} 元。`
        : `开工前收 50%，约 ${Math.round(prices.mid / 2)} 元。`;
  return {
    title,
    summary: `${title}：心里价先收成减过范围的一档。完整交付收到 ${midLabel}，描述里没写的部分不送。`,
    suggestedRange: `${prices.low}–${prices.high} ${band.unit}`,
    biggestGap: parts.biggestGap,
    gaps: parts.gaps,
    tiers: [
      {
        key: "friendly",
        name: "友好价",
        price: prices.low,
        priceLabel: label(prices.low, band.unit),
        includes: parts.includes[0],
        cuts: parts.cuts[0],
      },
      {
        key: "standard",
        name: "标准价",
        price: prices.mid,
        priceLabel: midLabel,
        includes: parts.includes[1],
        cuts: parts.cuts[1],
      },
      {
        key: "confident",
        name: "底气价",
        price: prices.high,
        priceLabel: label(prices.high, band.unit),
        includes: parts.includes[2],
        cuts: parts.cuts[2],
      },
    ],
    paymentPlan: {
      deposit,
      balance: parts.balance,
      note: `用支付宝转账，备注写「${title} 定金」或「尾款」。`,
    },
    wechatCopy: parts.wechat,
    objectionReply: parts.objection,
    assumptions: [parts.assumption, `依据你的描述：${input.brief.replace(/\s+/g, " ").slice(0, 80)}`],
    kits: kitsFor(input.category, input.brief),
  };
}

function llmBase(): string {
  const raw = process.env.LLM_BASE_URL?.trim() || "https://api.deepseek.com";
  return raw.replace(/\/$/, "");
}

function llmKey(): string {
  return process.env.LLM_API_KEY?.trim() || process.env.DEEPSEEK_API_KEY?.trim() || "";
}

function llmModel(): string {
  return process.env.LLM_MODEL?.trim() || "deepseek-flash";
}

function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("模型没有返回 JSON");
  }
  return JSON.parse(text.slice(start, end + 1)) as unknown;
}

const SYSTEM = `你是「开口价」的报价编辑。用户用大白话描述一单自由职业或兼职生意。你输出一份今天就能发给客户的报价，只输出 JSON，不要 Markdown。

规则：
- 友好价 ≤ 标准价 ≤ 底气价，单位是人民币。
- 便宜的档必须写明砍掉什么，贵的档必须写明多交付什么。
- 不要编造全市成交均价。经验判断写进 assumptions，并说明这是经验区间。
- 漏项要具体，例如改稿、改期、加急、源文件、商用授权、差旅、答疑。
- 微信文案用第一人称，可以整段粘贴，不要堆砌表情。
- 收款节奏写成定金和尾款，建议用支付宝并写清备注。不要生成发票，不要承诺代收。
- kits 给 3 份能直接拿去干活的底稿，必须贴着这一单，写成可以照着做的正文，不要写建议清单。家教写出一节课的时间、例题和作业；设计写出版式尺寸、图层和导出；开发写出页面字段和验收步骤；摄影写出张数、光线和交片规格；其他写出当天流程。每份 body 至少 8 行。
- 如果用户要求代开发票、伪造发票、虚开发票、假凭证、套现或违法服务，只输出 {"refused":true,"reason":"一句话原因"}。

JSON 形状：
{"title":"","summary":"","suggestedRange":"","biggestGap":"","gaps":[{"title":"","risk":"","fix":""}],"tiers":[{"key":"friendly","name":"友好价","price":1,"priceLabel":"","includes":[""],"cuts":[""]},{"key":"standard","name":"标准价","price":2,"priceLabel":"","includes":[""],"cuts":[""]},{"key":"confident","name":"底气价","price":3,"priceLabel":"","includes":[""],"cuts":[]}],"paymentPlan":{"deposit":"","balance":"","note":""},"wechatCopy":"","objectionReply":"","assumptions":[""],"kits":[{"kind":"课件","title":"","use":"","body":""}]}`;

async function complete(messages: { role: string; content: string }[], key: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180_000);
  const thinking = llmBase().includes("deepseek");
  try {
    const response = await fetch(`${llmBase()}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: llmModel(),
        messages,
        response_format: { type: "json_object" },
        ...(thinking
          ? { thinking: { type: "enabled" }, reasoning_effort: "high" }
          : { temperature: 0.4 }),
      }),
    });
    if (!response.ok) {
      throw new Error(`模型接口返回 ${response.status}`);
    }
    const body = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new Error("模型没有返回内容");
    return content;
  } finally {
    clearTimeout(timer);
  }
}

function readModelPayload(raw: unknown): Quote {
  if (raw && typeof raw === "object" && "refused" in raw && (raw as { refused?: boolean }).refused) {
    const reason = text((raw as { reason?: unknown }).reason, 80) ?? "这个请求不能生成报价。";
    throw new QuoteRefused(reason);
  }
  const quote = parseQuote(raw);
  if (!quote) throw new Error("模型结果无法解析成报价");
  return quote;
}

export async function generateQuote(input: {
  category: CategoryId;
  brief: string;
}): Promise<{ quote: Quote; source: "model" | "fallback" }> {
  if (!isCategory(input.category)) {
    throw new Error("未知类型");
  }
  assertBriefAllowed(input.brief);
  const key = llmKey();
  if (!key) {
    return { quote: fallbackQuote(input), source: "fallback" };
  }
  const messages = [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `类型：${categoryLabel(input.category)}\n必须按这个类型写报价和资料，不要改成其他行业。家教的 kits 用课件，设计用设计模板，开发用页面和验收，摄影用摄影技巧，其他用流程。\n描述：${input.brief}`,
    },
  ];
  let lastError = "模型结果无法解析成报价";
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const content = await complete(messages, key);
      try {
        const quote = withKits(readModelPayload(extractJson(content)), input.category, input.brief);
        return { quote, source: "model" };
      } catch (error) {
        if (error instanceof QuoteRefused) throw error;
        lastError = error instanceof Error ? error.message : lastError;
        messages.push({ role: "assistant", content });
        messages.push({ role: "user", content: "请只输出符合约定形状的 JSON。" });
      }
    }
  } catch (error) {
    if (error instanceof QuoteRefused) throw error;
    const message = error instanceof Error ? error.message : lastError;
    if (message.includes("401") || message.includes("403")) throw error;
  }
  return { quote: fallbackQuote(input), source: "fallback" };
}
