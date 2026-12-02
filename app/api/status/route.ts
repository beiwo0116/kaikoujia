import { NextResponse } from "next/server";
import { getPayStatus } from "@/lib/payStatus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(getPayStatus());
}
