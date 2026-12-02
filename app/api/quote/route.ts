import { NextResponse } from "next/server";
import { isCategory } from "@/lib/categories";
import { countRecentDrafts, getDb, insertDraft } from "@/lib/db";
import { createDraftId } from "@/lib/ids";
import { generateQuote, QuoteRefused } from "@/lib/quote";
import { readOrCreateSessionId } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  let body: { category?: string; brief?: string };
  try {
    body = (await request.json()) as { category?: string; brief?: string };
  } catch {
    return NextResponse.json({ error: "请求无效" }, { status: 400 });
  }
  const category = body.category ?? "";
  const brief = (body.brief ?? "").trim();
  if (!isCategory(category) || brief.length < 4 || brief.length > 800) {
    return NextResponse.json({ error: "请写清这一单，4 到 800 字。" }, { status: 400 });
  }
  const sessionId = await readOrCreateSessionId();
  const db = getDb();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  if (countRecentDrafts(db, sessionId, since) >= 30) {
    return NextResponse.json({ error: "今天生成太多了，明天再来。" }, { status: 429 });
  }
  try {
    const generated = await generateQuote({ category, brief });
    const id = createDraftId();
    insertDraft(db, {
      id,
      sessionId,
      category,
      brief,
      quote: generated.quote,
      source: generated.source,
    });
    return NextResponse.json({ id });
  } catch (error) {
    if (error instanceof QuoteRefused) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    const message = error instanceof Error ? error.message : "";
    if (error instanceof Error && error.name === "AbortError") {
      return NextResponse.json({ error: "模型超时，请再试一次。" }, { status: 502 });
    }
    if (message.includes("401") || message.includes("403")) {
      return NextResponse.json({ error: "模型密钥没有通过，请检查 LLM_API_KEY。" }, { status: 502 });
    }
    return NextResponse.json({ error: "生成失败，请再试一次。" }, { status: 502 });
  }
}
