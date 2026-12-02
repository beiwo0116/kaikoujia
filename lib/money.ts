/** 把支付宝金额和库里的金额都归一成两位小数字符串再比较。 */
export function normalizeAmount(value: string): string {
  const raw = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new Error("bad amount");
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error("bad amount");
  }
  return n.toFixed(2);
}

export function sameAmount(a: string, b: string): boolean {
  return normalizeAmount(a) === normalizeAmount(b);
}
