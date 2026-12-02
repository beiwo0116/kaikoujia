export const SKUS = {
  single: {
    id: "single",
    amount: "9.90",
    name: "单次解锁",
    subject: "开口价单次解锁",
    credits: 0,
  },
  pack3: {
    id: "pack3",
    amount: "19.90",
    name: "三单包",
    subject: "开口价三单包",
    credits: 3,
  },
} as const;

export type SkuId = keyof typeof SKUS;

export function getSku(id: string): (typeof SKUS)[SkuId] | null {
  if (id === "single" || id === "pack3") return SKUS[id];
  return null;
}
