import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { unlockWithCredit } from "@/lib/fulfill";
import { DRAFT_ID_RE } from "@/lib/ids";
import { readSessionId } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { draftId?: string };
  try {
    body = (await request.json()) as { draftId?: string };
  } catch {
    return NextResponse.json({ error: "请求无效" }, { status: 400 });
  }
  const draftId = body.draftId ?? "";
  if (!DRAFT_ID_RE.test(draftId)) {
    return NextResponse.json({ error: "请求无效" }, { status: 400 });
  }
  const sessionId = await readSessionId();
  if (!sessionId) {
    return NextResponse.json({ error: "找不到这一单" }, { status: 404 });
  }
  const result = unlockWithCredit(getDb(), sessionId, draftId);
  if (!result.ok && result.reason === "no_credit") {
    return NextResponse.json({ error: "没有剩余额度" }, { status: 402 });
  }
  if (!result.ok) {
    return NextResponse.json({ error: "找不到这一单" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
