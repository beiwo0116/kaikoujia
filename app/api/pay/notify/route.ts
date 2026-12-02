import { expectedAppId, expectedSeller, getAlipay } from "@/lib/alipay";
import { getDb } from "@/lib/db";
import { acceptNotify } from "@/lib/notify";

export const runtime = "nodejs";

function plain(body: "success" | "failure") {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

async function parseNotifyParams(request: Request): Promise<Record<string, string>> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const params: Record<string, string> = {};
    for (const [key, value] of form.entries()) {
      if (typeof value === "string") params[key] = value;
    }
    return params;
  }
  const raw = await request.text();
  const params: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(raw).entries()) {
    params[key] = value;
  }
  return params;
}

export async function POST(request: Request) {
  try {
    const params = await parseNotifyParams(request);
    if (Object.keys(params).length === 0) return plain("failure");
    const outcome = acceptNotify(getDb(), getAlipay(), params, expectedAppId(), expectedSeller());
    return plain(outcome.http);
  } catch {
    return plain("failure");
  }
}
