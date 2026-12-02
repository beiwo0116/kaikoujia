import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { AlipaySdk } from "alipay-sdk";
import { EXAMPLES, TUTOR_EXAMPLE } from "../lib/categories";
import { AlipayNotConfigured, alipayConfigured, createPayUrl } from "../lib/alipay";
import { findPendingOrder, listSessionPackTrades, openDatabase } from "../lib/db";
import { acceptNotify } from "../lib/notify";
import { fulfillVerifiedTrade, unlockWithCredit } from "../lib/fulfill";
import { normalizeAmount, sameAmount } from "../lib/money";
import { fallbackQuote, generateQuote, parseQuote, QuoteRefused } from "../lib/quote";
import { kitsFor, withKits } from "../lib/kits";
import { lockedView } from "../lib/redact";
import { getPayStatus } from "../lib/payStatus";
import { getSku, SKUS } from "../lib/skus";

const APP_ID = "2021000000000001";

function tempDb() {
  const dir = mkdtempSync(path.join(tmpdir(), "kkj-"));
  const db = openDatabase(path.join(dir, "t.sqlite"));
  return {
    db,
    close() {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

function seed(db: ReturnType<typeof openDatabase>, sku: "single" | "pack3", amount: string) {
  const now = new Date().toISOString();
  const sessionId = "ses_" + "a".repeat(24);
  const draftId = "dft_" + "b".repeat(24);
  const outTradeNo = sku === "single" ? "kkjseedorder0001" : "kkjseedorder0002";
  db.prepare(`INSERT INTO sessions (id, credits, created_at) VALUES (?, 0, ?)`).run(sessionId, now);
  db.prepare(
    `INSERT INTO drafts (id, session_id, category, brief, quote_json, source, unlocked, created_at)
     VALUES (?, ?, 'tutor', 'brief', '{}', 'fallback', 0, ?)`,
  ).run(draftId, sessionId, now);
  db.prepare(
    `INSERT INTO orders (out_trade_no, session_id, draft_id, sku, amount, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
  ).run(outTradeNo, sessionId, draftId, sku, amount, now);
  return { sessionId, draftId, outTradeNo };
}

test("金额按两位小数比较，不接受多出来的小数", () => {
  assert.equal(normalizeAmount("9.9"), "9.90");
  assert.equal(sameAmount("19.90", "19.9"), true);
  assert.throws(() => normalizeAmount("0"));
  assert.throws(() => normalizeAmount("9.999"));
  assert.throws(() => normalizeAmount("9.90元"));
});

test("价格只来自服务端价目，客户端传的名字对不上就拒绝", () => {
  assert.equal(getSku("single")?.amount, SKUS.single.amount);
  assert.equal(getSku("pack3")?.amount, "19.90");
  assert.equal(getSku("0.01"), null);
});

test("未解锁视图不包含成稿正文", () => {
  const quote = fallbackQuote({ category: "tutor", brief: TUTOR_EXAMPLE });
  const locked = lockedView(quote);
  const packed = JSON.stringify(locked);
  assert.equal(packed.includes(quote.wechatCopy), false);
  assert.equal(packed.includes(quote.objectionReply), false);
  assert.equal(packed.includes(quote.kits[0].body.slice(0, 24)), false);
  assert.equal(locked.suggestedRange, "200–280 元/次");
  assert.equal(locked.biggestGap.includes("改期"), true);
});

test("不同品类不会都变成家教单", () => {
  const design = fallbackQuote({ category: "design", brief: EXAMPLES.design });
  const photo = fallbackQuote({ category: "photo", brief: EXAMPLES.photo });
  const dev = fallbackQuote({ category: "dev", brief: EXAMPLES.dev });
  assert.equal(design.title.includes("海报"), true);
  assert.equal(design.suggestedRange.includes("元/张"), true);
  assert.equal(design.kits.some((kit) => kit.kind === "设计模板"), true);
  assert.equal(photo.biggestGap.includes("精修"), true);
  assert.equal(photo.kits.some((kit) => kit.kind === "摄影技巧"), true);
  assert.equal(dev.biggestGap.includes("后台"), true);
  assert.equal(dev.kits.some((kit) => kit.title.includes("点单")), true);
  assert.equal(JSON.stringify(design).includes("当堂练"), false);
  assert.equal(JSON.stringify(design).includes("初二数学"), false);
  assert.equal(JSON.stringify(photo).includes("初二数学"), false);
  assert.notEqual(design.biggestGap, photo.biggestGap);
});

test("设计底稿按要求生成，不套同一张空规格", () => {
  const poster = kitsFor("design", EXAMPLES.design).map((kit) => kit.body).join("\n");
  assert.equal(poster.includes("主视觉"), true);
  assert.equal(poster.includes("延展"), true);
  assert.equal(poster.includes("加入我们"), true);
  assert.equal(poster.includes("不能送印"), true);

  const phone = kitsFor("design", "给奶茶店做三张新品图，只发朋友圈，不要印刷。心里价 900。")
    .map((kit) => kit.body)
    .join("\n");
  assert.equal(phone.includes("奶茶"), true);
  assert.equal(phone.includes("朋友圈"), true);
  assert.equal(phone.includes("3 件") || phone.includes("3件") || phone.includes("三"), true);
  assert.equal(phone.includes("297"), false);
  assert.equal(phone.includes("CMYK"), false);

  const shots = kitsFor("photo", "毕业照，2 个人，精修 8 张。心里价 400。")
    .map((kit) => kit.body)
    .join("\n");
  assert.equal(shots.includes("人：2 个"), true);
  assert.equal(shots.includes("精修 8 张"), true);
  assert.equal(shots.includes("精修 15"), false);
});

test("换一句要求后，报价和底稿仍写这一单", () => {
  const milk = fallbackQuote({
    category: "design",
    brief: "给奶茶店做三张新品图，只发朋友圈，不要印刷。心里价 900。",
  });
  const milkText = `${milk.wechatCopy}\n${milk.kits.map((kit) => kit.body).join("\n")}`;
  assert.equal(milkText.includes("奶茶"), true);
  assert.equal(milkText.includes("朋友圈"), true);
  assert.equal(milkText.includes("招新"), false);
  assert.equal(milk.kits.length, 3);
  assert.ok(milk.kits.every((kit) => kit.body.length > 80));

  const wedding = fallbackQuote({
    category: "dev",
    brief: "做一个婚礼邀请页，能看时间和地点，不要后台。心里价 2000。",
  });
  const weddingText = `${wedding.wechatCopy}\n${wedding.kits.map((kit) => kit.body).join("\n")}`;
  assert.equal(weddingText.includes("婚礼"), true);
  assert.equal(wedding.biggestGap.includes("后台"), true);
  assert.equal(weddingText.includes("点单"), false);
  assert.ok(wedding.kits.every((kit) => kit.body.length > 80));

  const physics = fallbackQuote({
    category: "tutor",
    brief: "初三物理浮力，每周一次，每次 90 分钟。心里价 150。",
  });
  const physicsText = `${physics.wechatCopy}\n${physics.kits.map((kit) => kit.body).join("\n")}`;
  assert.equal(physicsText.includes("浮力"), true);
  assert.equal(physics.wechatCopy.includes("浮力"), true);
  assert.equal(physicsText.includes("一次函数"), false);

  const still = fallbackQuote({
    category: "photo",
    brief: "产品静物，8 件商品，精修 12 张。心里价 1200。",
  });
  const stillText = `${still.wechatCopy}\n${still.kits.map((kit) => kit.body).join("\n")}`;
  assert.equal(stillText.includes("静物") || stillText.includes("8"), true);
  assert.equal(stillText.includes("12"), true);
  assert.equal(stillText.includes("毕业"), false);
  assert.ok(still.kits.every((kit) => kit.body.length > 80));

  const sample = fallbackQuote({ category: "design", brief: EXAMPLES.design });
  assert.ok(milk.wechatCopy.split("\n").length >= 3);
  assert.ok(milk.wechatCopy.length >= sample.wechatCopy.length * 0.6);
});
test("报价三档必须从低到高", () => {
  const quote = fallbackQuote({ category: "design", brief: "一张海报，想收八百。" });
  assert.equal(quote.tiers[0].price <= quote.tiers[1].price, true);
  assert.equal(quote.tiers[1].price <= quote.tiers[2].price, true);
  const broken = structuredClone(quote) as unknown as { tiers: { price: number }[] };
  broken.tiers[0].price = 99999;
  assert.equal(parseQuote(broken), null);
});

test("假发票与代开发票请求直接拒绝", async () => {
  await assert.rejects(
    () => generateQuote({ category: "other", brief: "帮我做一张假发票" }),
    QuoteRefused,
  );
  await assert.rejects(
    () => generateQuote({ category: "design", brief: "做一张海报，顺便帮我代开发票" }),
    QuoteRefused,
  );
});

test("模型生成了专属底稿时不被本地模板覆盖，缺失时才回退本地", () => {
  const base = fallbackQuote({ category: "dev", brief: "做一个社团报名页。心里价 1500。" });
  const customKits = [
    { kind: "页面", title: "社团报名表单字段", use: "开发时对照", body: "1. 姓名\n2. 学号\n3. 社团部门" },
    { kind: "验收", title: "社团报名验收", use: "交付前检查", body: "1. 手机可填\n2. 可导出 CSV" },
  ];
  const kept = withKits({ ...base, kits: customKits }, "dev", "做一个社团报名页。心里价 1500。");
  assert.equal(kept.kits[0].title, "社团报名表单字段");

  const filled = withKits({ ...base, kits: [] }, "dev", "做一个社团报名页。心里价 1500。");
  assert.ok(filled.kits.length >= 2);
});

test("三单包只入账一次，并先扣一次打开当前草稿", () => {
  const { db, close } = tempDb();
  try {
    const seeded = seed(db, "pack3", "19.90");
    const trade = {
      outTradeNo: seeded.outTradeNo,
      appId: APP_ID,
      totalAmount: "19.90",
      tradeStatus: "TRADE_SUCCESS",
      tradeNo: "202611180001",
    };
    const first = fulfillVerifiedTrade(db, trade, APP_ID);
    const second = fulfillVerifiedTrade(db, trade, APP_ID);
    const credits = db.prepare(`SELECT credits FROM sessions WHERE id = ?`).get(seeded.sessionId) as {
      credits: number;
    };
    const draft = db.prepare(`SELECT unlocked FROM drafts WHERE id = ?`).get(seeded.draftId) as {
      unlocked: number;
    };
    assert.equal(first.ok && first.state, "fulfilled");
    assert.equal(second.ok && second.state, "already");
    assert.equal(credits.credits, 2);
    assert.equal(draft.unlocked, 1);
  } finally {
    close();
  }
});

test("金额或应用号不一致时不发货", () => {
  const { db, close } = tempDb();
  try {
    const seeded = seed(db, "single", "9.90");
    const mismatch = fulfillVerifiedTrade(
      db,
      {
        outTradeNo: seeded.outTradeNo,
        appId: APP_ID,
        totalAmount: "0.01",
        tradeStatus: "TRADE_SUCCESS",
      },
      APP_ID,
    );
    const wrongApp = fulfillVerifiedTrade(
      db,
      {
        outTradeNo: seeded.outTradeNo,
        appId: "other-app",
        totalAmount: "9.90",
        tradeStatus: "TRADE_SUCCESS",
      },
      APP_ID,
    );
    const draft = db.prepare(`SELECT unlocked FROM drafts WHERE id = ?`).get(seeded.draftId) as {
      unlocked: number;
    };
    assert.equal(mismatch.ok, false);
    assert.equal(wrongApp.ok, false);
    assert.equal(draft.unlocked, 0);
  } finally {
    close();
  }
});

test("待支付通知不解锁", () => {
  const { db, close } = tempDb();
  try {
    const seeded = seed(db, "single", "9.90");
    const result = fulfillVerifiedTrade(
      db,
      {
        outTradeNo: seeded.outTradeNo,
        appId: APP_ID,
        totalAmount: "9.90",
        tradeStatus: "WAIT_BUYER_PAY",
      },
      APP_ID,
    );
    const order = db.prepare(`SELECT status FROM orders WHERE out_trade_no = ?`).get(seeded.outTradeNo) as {
      status: string;
    };
    assert.equal(result.ok && result.state, "pending");
    assert.equal(order.status, "pending");
  } finally {
    close();
  }
});

test("额度解锁只扣一次", () => {
  const { db, close } = tempDb();
  try {
    const seeded = seed(db, "single", "9.90");
    db.prepare(`UPDATE sessions SET credits = 2 WHERE id = ?`).run(seeded.sessionId);
    const first = unlockWithCredit(db, seeded.sessionId, seeded.draftId);
    const second = unlockWithCredit(db, seeded.sessionId, seeded.draftId);
    const credits = db.prepare(`SELECT credits FROM sessions WHERE id = ?`).get(seeded.sessionId) as {
      credits: number;
    };
    assert.equal(first.ok && first.already, false);
    assert.equal(second.ok && second.already, true);
    assert.equal(credits.credits, 1);
  } finally {
    close();
  }
});

test("异步通知先验签，重复通知不重复发货", () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const sdk = new AlipaySdk({
    appId: APP_ID,
    // SDK formatKey 不处理末尾换行，PEM 必须先 trim
    privateKey: privateKey.trim(),
    keyType: "PKCS8",
    alipayPublicKey: publicKey.trim(),
  });
  const { db, close } = tempDb();
  try {
    const seeded = seed(db, "pack3", "19.90");
    const payload = {
      app_id: APP_ID,
      out_trade_no: seeded.outTradeNo,
      total_amount: "19.90",
      trade_status: "TRADE_SUCCESS",
      trade_no: "202611180099",
      sign_type: "RSA2",
    };
    const content = Object.keys(payload)
      .sort()
      .map((key) => `${key}=${payload[key as keyof typeof payload]}`)
      .join("&");
    const sign = createSign("RSA-SHA256").update(content, "utf8").sign(privateKey, "base64");
    const signed = { ...payload, sign };
    const ok = acceptNotify(db, sdk, signed, APP_ID);
    const again = acceptNotify(db, sdk, signed, APP_ID);
    const tampered = acceptNotify(db, sdk, { ...signed, total_amount: "0.01" }, APP_ID);
    const credits = db.prepare(`SELECT credits FROM sessions WHERE id = ?`).get(seeded.sessionId) as {
      credits: number;
    };
    assert.equal(ok.http, "success");
    assert.equal(again.http, "success");
    assert.equal(again.result && again.result.ok && again.result.state, "already");
    assert.equal(tampered.http, "failure");
    assert.equal(credits.credits, 2);
  } finally {
    close();
  }
});

test("收款自检不泄露密钥，本机默认收不到异步通知", () => {
  const prev = {
    configFile: process.env.ALIPAY_CONFIG_FILE,
    appId: process.env.ALIPAY_APP_ID,
    priv: process.env.ALIPAY_PRIVATE_KEY,
    pub: process.env.ALIPAY_PUBLIC_KEY,
    base: process.env.APP_BASE_URL,
    gateway: process.env.ALIPAY_GATEWAY,
    llm: process.env.LLM_API_KEY,
  };
  try {
    process.env.ALIPAY_CONFIG_FILE = path.join(tmpdir(), "kkj-missing-config.json");
    delete process.env.ALIPAY_APP_ID;
    delete process.env.ALIPAY_PRIVATE_KEY;
    delete process.env.ALIPAY_PUBLIC_KEY;
    delete process.env.LLM_API_KEY;
    process.env.APP_BASE_URL = "http://localhost:3000";
    process.env.ALIPAY_GATEWAY = "https://openapi-sandbox.dl.alipaydev.com/gateway.do";
    const status = getPayStatus();
    assert.equal(status.track, "Vibe Pay");
    assert.equal(status.product, "开口价");
    assert.equal(status.payMethod, "alipay.trade.page.pay");
    assert.equal(status.productCode, "FAST_INSTANT_TRADE_PAY");
    assert.equal(status.timeoutExpress, "30m");
    assert.equal(status.alipayConfigured, false);
    assert.equal(status.configSource, "none");
    assert.equal(status.llmConfigured, false);
    assert.equal(status.gateway, "sandbox");
    assert.equal(status.publicNotifyLikely, false);
    assert.equal(status.notifyUrl, "http://localhost:3000/api/pay/notify");
    assert.ok(!JSON.stringify(status).includes("BEGIN"));
    assert.throws(
      () => createPayUrl({ outTradeNo: "KKJtest00000001", amount: "9.90", subject: "开口价单次解锁" }),
      AlipayNotConfigured,
    );
  } finally {
    for (const [key, value] of Object.entries({
      ALIPAY_CONFIG_FILE: prev.configFile,
      ALIPAY_APP_ID: prev.appId,
      ALIPAY_PRIVATE_KEY: prev.priv,
      ALIPAY_PUBLIC_KEY: prev.pub,
      APP_BASE_URL: prev.base,
      ALIPAY_GATEWAY: prev.gateway,
      LLM_API_KEY: prev.llm,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("环境变量可配置正式/沙箱密钥并生成合规 page.pay 链接", () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const prev = {
    configFile: process.env.ALIPAY_CONFIG_FILE,
    appId: process.env.ALIPAY_APP_ID,
    priv: process.env.ALIPAY_PRIVATE_KEY,
    pub: process.env.ALIPAY_PUBLIC_KEY,
    base: process.env.APP_BASE_URL,
    gateway: process.env.ALIPAY_GATEWAY,
  };
  try {
    process.env.ALIPAY_CONFIG_FILE = path.join(tmpdir(), "kkj-missing-config.json");
    process.env.ALIPAY_APP_ID = APP_ID;
    process.env.ALIPAY_PRIVATE_KEY = privateKey.trim().replace(/\n/g, "\\n");
    process.env.ALIPAY_PUBLIC_KEY = publicKey.trim().replace(/\n/g, "\\n");
    process.env.ALIPAY_GATEWAY = "https://openapi-sandbox.dl.alipaydev.com/gateway.do";

    process.env.APP_BASE_URL = "https://kaikoujia.example.com";
    assert.equal(alipayConfigured(), true);
    assert.equal(getPayStatus().configSource, "env");
    const pubUrl = new URL(
      createPayUrl({ outTradeNo: "KKJenvtest000001", amount: "9.90", subject: "开口价单次解锁" }),
    );
    assert.equal(pubUrl.searchParams.get("method"), "alipay.trade.page.pay");
    assert.equal(pubUrl.searchParams.get("return_url"), "https://kaikoujia.example.com/pay/return");
    assert.equal(pubUrl.searchParams.get("notify_url"), "https://kaikoujia.example.com/api/pay/notify");
    const biz = JSON.parse(pubUrl.searchParams.get("biz_content") ?? "{}") as Record<string, string>;
    assert.equal(biz.product_code, "FAST_INSTANT_TRADE_PAY");
    assert.equal(biz.timeout_express, "30m");
    assert.equal(biz.total_amount, "9.90");

    process.env.APP_BASE_URL = "http://localhost:3000";
    const localUrl = new URL(
      createPayUrl({ outTradeNo: "KKJenvtest000002", amount: "19.90", subject: "开口价三单包" }),
    );
    assert.equal(localUrl.searchParams.get("notify_url"), null);
    assert.equal(localUrl.searchParams.get("return_url"), "http://localhost:3000/pay/return");
  } finally {
    for (const [key, value] of Object.entries({
      ALIPAY_CONFIG_FILE: prev.configFile,
      ALIPAY_APP_ID: prev.appId,
      ALIPAY_PRIVATE_KEY: prev.priv,
      ALIPAY_PUBLIC_KEY: prev.pub,
      APP_BASE_URL: prev.base,
      ALIPAY_GATEWAY: prev.gateway,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("TRADE_CLOSED 标记关单不解锁，超 25 分钟待支付单不再复用", () => {
  const { db, close } = tempDb();
  try {
    const seeded = seed(db, "single", "9.90");
    const closed = fulfillVerifiedTrade(
      db,
      {
        outTradeNo: seeded.outTradeNo,
        appId: APP_ID,
        totalAmount: "9.90",
        tradeStatus: "TRADE_CLOSED",
      },
      APP_ID,
    );
    const order = db.prepare(`SELECT status FROM orders WHERE out_trade_no = ?`).get(seeded.outTradeNo) as {
      status: string;
    };
    const draft = db.prepare(`SELECT unlocked FROM drafts WHERE id = ?`).get(seeded.draftId) as {
      unlocked: number;
    };
    assert.equal(closed.ok && closed.state, "closed");
    assert.equal(order.status, "closed");
    assert.equal(draft.unlocked, 0);

    const oldIso = new Date(Date.now() - 26 * 60 * 1000).toISOString();
    db.prepare(
      `INSERT INTO orders (out_trade_no, session_id, draft_id, sku, amount, status, created_at)
       VALUES (?, ?, ?, 'single', '9.90', 'pending', ?)`,
    ).run("KKJexpiredorder01", seeded.sessionId, seeded.draftId, oldIso);
    assert.equal(findPendingOrder(db, seeded.draftId, "single"), undefined);

    const freshIso = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    db.prepare(
      `INSERT INTO orders (out_trade_no, session_id, draft_id, sku, amount, status, created_at)
       VALUES (?, ?, ?, 'single', '9.90', 'pending', ?)`,
    ).run("KKJfreshorder0001", seeded.sessionId, seeded.draftId, freshIso);
    assert.equal(findPendingOrder(db, seeded.draftId, "single")?.out_trade_no, "KKJfreshorder0001");
  } finally {
    close();
  }
});

test("三单包额度解锁后续草稿时也能查到关联支付宝交易号", () => {
  const { db, close } = tempDb();
  try {
    const seeded = seed(db, "pack3", "19.90");
    fulfillVerifiedTrade(
      db,
      {
        outTradeNo: seeded.outTradeNo,
        appId: APP_ID,
        totalAmount: "19.90",
        tradeStatus: "TRADE_SUCCESS",
        tradeNo: "20261124000888",
      },
      APP_ID,
    );
    const packTrades = listSessionPackTrades(db, seeded.sessionId);
    assert.equal(packTrades.length, 1);
    assert.equal(packTrades[0].tradeNo, "20261124000888");
    assert.equal(packTrades[0].viaCredit, true);
  } finally {
    close();
  }
});

test("退款事件通知确认收到但不发货，卖家不匹配拒收", () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const sdk = new AlipaySdk({
    appId: APP_ID,
    privateKey: privateKey.trim(),
    keyType: "PKCS8",
    alipayPublicKey: publicKey.trim(),
  });
  const signParams = (payload: Record<string, string>) => {
    const content = Object.keys(payload)
      .sort()
      .map((key) => `${key}=${payload[key]}`)
      .join("&");
    const sign = createSign("RSA-SHA256").update(content, "utf8").sign(privateKey, "base64");
    return { ...payload, sign };
  };
  const { db, close } = tempDb();
  try {
    const seeded = seed(db, "single", "9.90");
    const base = {
      app_id: APP_ID,
      out_trade_no: seeded.outTradeNo,
      total_amount: "9.90",
      trade_status: "TRADE_SUCCESS",
      trade_no: "202611180100",
      sign_type: "RSA2",
      seller_id: "2088000000000001",
    };
    const seller = { sellerId: "2088000000000001", sellerEmail: "" };
    const refundEvent = acceptNotify(
      db,
      sdk,
      signParams({ ...base, refund_fee: "9.90", out_biz_no: "RF001" }),
      APP_ID,
      seller,
    );
    const wrongSeller = acceptNotify(
      db,
      sdk,
      signParams({ ...base, seller_id: "2088999999999999" }),
      APP_ID,
      seller,
    );
    const paid = acceptNotify(db, sdk, signParams(base), APP_ID, seller);
    const draft = db.prepare(`SELECT unlocked FROM drafts WHERE id = ?`).get(seeded.draftId) as {
      unlocked: number;
    };
    assert.equal(refundEvent.http, "success");
    assert.equal(wrongSeller.http, "failure");
    assert.equal(paid.http, "success");
    assert.equal(draft.unlocked, 1);
  } finally {
    close();
  }
});
