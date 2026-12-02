# 开口价 · Vibe Pay 提交清单

赛道：**Vibe Pay（AI 应用收款）**，产品形态：**网页应用**。  
不是 Skill Pay（Agent Skill 商品），不要按 Skill 上架表单提交。

## 平台表单可直接粘贴

| 字段 | 填写 |
| --- | --- |
| 赛道 / 产品类型 | Vibe Pay · 网页应用 |
| 作品名 | 开口价 |
| 一句话 | 自由职业把一单生意说成三档价与微信文案，免费看区间与漏项，支付宝解锁成稿与长图。 |
| 介绍（约 120 字） | 开口价面向家教、设计、开发和校园摄影。用户用大白话写下这一单，模型或本地引擎给出建议总价区间和最大漏项；三档价、微信文案、开单底稿与 1080 宽长图在付款后打开。单次解锁 ¥9.90，三单包 ¥19.90。价格写在服务端，验签或查单成功才发货，成稿页展示支付宝交易号。 |
| 收款方式 | 电脑网站支付 `alipay.trade.page.pay`（`FAST_INSTANT_TRADE_PAY`） |
| 演示地址 | 填公网 HTTPS 根地址（与 `APP_BASE_URL` 一致） |
| 支付宝交易号 | 付一笔真实/沙箱成功后，在成稿页复制 `trade_no` |

## 对照官方「网页应用收款」自检

1. 下单：`alipay.trade.page.pay`，`product_code=FAST_INSTANT_TRADE_PAY`，`timeout_express=30m`；未配支付宝密钥时 `POST /api/pay/create` 返回 `503`
2. `returnUrl` → `/pay/return`：只负责跳回并触发查单，**不**凭同步参数发货；公网代理下按 `APP_BASE_URL` / 转发头重定向，不跳回 `localhost`
3. `notifyUrl` → `/api/pay/notify`：`checkNotifySignV2` 验签，再核对 `app_id` / `out_trade_no` / `total_amount` / `trade_status`（及可选卖家号），不匹配返回 `failure`
4. 补查与关单：`alipay.trade.query`（回跳、找回、「我已支付，查单」）；`alipay.trade.close`（关单前先查单，已付不误关）
5. 幂等：同一 `out_trade_no` 重复通知只发货一次；`TRADE_CLOSED` 仅同步关单态不发货
6. 成稿展示支付宝 `trade_no`，与商户单号 `KKJ…` 分开展示并各自可复制；三单包额度解锁的后续单也展示关联 `trade_no`

自检接口（不泄露密钥）：`GET /api/status`

## 演示脚本（评委 90 秒）

1. 首页看「Vibe Pay 收款已就绪」与可切换品类的付费样例长图（家教 / 设计 / 开发 / 摄影）。
2. 「写这一单」→ 填入家教示例 → 生成 → 只见建议总价区间与最大漏项，三档价是空条。
3. 「单次解锁」→ 记下 `KKJ` 商户订单号 → 去支付宝付。
4. 回跳或点「我已支付，查单」→ 打开三档价、微信文案、开单底稿、1080 长图，以及支付宝交易号 `trade_no`。
5. 另开无痕浏览器，「找回」粘贴商户订单号 → 不依赖原浏览器仍能打开成稿。

## 上线前必做

1. 复制 `.env.example` → `.env`，填入沙箱或正式密钥（或使用项目根 `.alipay-sandbox.json`，环境变量优先，切勿公开私钥）与 `APP_BASE_URL`（公网 HTTPS）。
2. `npm test` / `npm run build` / `npm start`。
3. 用沙箱或小额实付跑通一单，保存成稿页上的 `trade_no` 填入参赛平台。
4. 不要伪造成交、不要脚本刷单。

接入细节以 [网页应用收款产品接入指南](https://aipay.alipay.com/docs/vibe-pay/ai-web-app-payment-qianyi/ai-web-app-payment-integration-guide.html) 为准。
