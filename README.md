# 开口价

自由职业、家教、设计和校园摄影，把一单生意说成三档报价：友好价、标准价、底气价。免费看到建议区间和最大漏项，付费解锁微信文案、收款节奏和长图。

这是支付宝 AI 付 PAYATHON 2026 **Vibe Pay（AI 应用收款）** 作品，形态是**网页应用**，不是 Skill Pay。收费是次数，不是自动续费。

- 单次解锁 ¥9.90：只打开当前这一单
- 三单包 ¥19.90：打开当前这一单，并留下 2 次额度

价格写在服务端 [`lib/skus.ts`](lib/skus.ts)。前端改金额不会改变实付。

提交平台前先看 [`VIBE_PAY.md`](VIBE_PAY.md)：表单粘贴文案、官方对照清单、评委演示脚本。自检接口：`GET /api/status`（不返回密钥）。

## 演示脚本

1. 打开首页，点「写这一单」。
2. 点「填入家教示例」，生成。页面只出现区间和一条漏项，三档价是空条，不是打码后的正文。
3. 点「单次解锁」。先记下订单号，再去支付宝。
4. 付完回到成稿。若回跳丢了，打开「找回」，粘贴订单号。
5. 成稿页能看到长图，也可以下载。长图宽 1080 像素，底部带本站链接，报价、微信文案和开单底稿在同一张图里。

## 本地运行

需要 Node.js 20 以上。

```bash
npm install
cp .env.example .env
npm run dev
```

Windows 没有 `cp` 时，把 `.env.example` 复制成 `.env`。

报价默认走 DeepSeek：`https://api.deepseek.com`，模型 `deepseek-flash`，并打开深度思考。把密钥写进 `LLM_API_KEY`。思考会多花一些时间，写单页有进度。不填密钥，或接口暂时失败时，按描述生成本地成稿，页面会标明，付款、解锁和长图仍然能走完。

```bash
npm test
npm run build
npm start
```

## 沙箱收款

签名、下单和异步通知验签使用官方 [`alipay-sdk`](https://github.com/alipay/alipay-sdk-nodejs-all)，业务代码不自己拼 RSA。

1. 在支付宝开放平台创建应用，加签方式选 RSA2（公钥模式）。
2. 开通电脑网站支付。沙箱账号见开放平台的沙箱入口。
3. 配置支付宝密钥（二选一，环境变量优先，**切勿提交到仓库**）：
   - 方式 A（推荐，正式/沙箱通用）：把 `ALIPAY_APP_ID`、`ALIPAY_PRIVATE_KEY`、`ALIPAY_PUBLIC_KEY` 填进 `.env`（私钥可写成一行，换行用 `\n`，支持 PKCS8/PKCS1 自动识别；**支付宝公钥不是应用公钥**）。
   - 方式 B（本机沙箱）：放到项目根 `.alipay-sandbox.json`（已加入 `.gitignore`，可用 `npx -y @alipay/alipay-aipay@latest install` 生成）。
   - 两者都为空时，`POST /api/pay/create` 返回 `503`，页面会明确提示密钥未接上，不会假装已支付。
4. `ALIPAY_GATEWAY` 保持沙箱地址：`https://openapi-sandbox.dl.alipaydev.com/gateway.do`。
5. 用沙箱买家付款。同步回跳不可信。放行只发生在两处：`/api/pay/notify` 验签通过，或回跳、找回、页面上的「我已支付，查单」调用 `alipay.trade.query` 确认 `TRADE_SUCCESS` / `TRADE_FINISHED`。下单时设置 `timeout_express=30m`，超时未付由支付宝关单。
6. 通知对不上金额或 `app_id` 时返回 `failure`，不发货。同一订单号重复通知只发货一次。核对的是 `app_id`、`out_trade_no`、`total_amount` 和 `trade_status`。
7. 付款成功后，成稿页给出支付宝交易号（`trade_no`）。它和商户订单号（`out_trade_no`，KKJ 开头）不是同一个号。

接入步骤以[网页应用收款产品接入指南](https://aipay.alipay.com/docs/vibe-pay/ai-web-app-payment-qianyi/ai-web-app-payment-integration-guide.html)为准：`alipay.trade.page.pay` 下单，`returnUrl` 只负责跳回，`notifyUrl` 先验签再发货，通知丢失时用 `alipay.trade.query` 补查。

本地 `http://localhost:3000` 收不到支付宝的异步通知。回跳和「查单」仍会主动向支付宝查询并补发。要让通知直接打到本机，把 `APP_BASE_URL` 设成公网 HTTPS 根地址。

官方也提供接入技能，可在项目里执行，按提示完成沙箱和签约：

```bash
npx -y @alipay/alipay-aipay@latest install
```

## 正式收款

1. 完成开放平台入驻，并签约电脑网站支付。个人可按平台当时开放的个人收款方式申请。
2. `ALIPAY_GATEWAY` 改为 `https://openapi.alipay.com/gateway.do`。
3. 换成正式应用的 ID、应用私钥、支付宝公钥。
4. `APP_BASE_URL` 改为线上 HTTPS 根地址，例如 `https://your.domain`。通知地址是 `{APP_BASE_URL}/api/pay/notify`。
5. 用自己的支付宝付一笔小额，确认成稿解锁，再给真实用户用。

不要用脚本伪造成交或刷单，赛规会因此取消资格。

## 链路

发现首页 → `/new` 描述 → 模型或本地草稿入库 → `/q/[id]` 只下发区间和一条漏项 → `alipay.trade.page.pay`（`FAST_INSTANT_TRADE_PAY`）→ 通知验签或查单 → 解锁成稿和长图 → 成稿页展示支付宝 `trade_no`。

订单号在跳转支付宝之前展示。找回不依赖原来的浏览器，订单号就是取货凭证，不要公开贴出。

| 能力 | 路径 |
| --- | --- |
| 下单 | `POST /api/pay/create` → `alipay.trade.page.pay` |
| 异步通知 | `POST /api/pay/notify`（`checkNotifySignV2` 验签后发货） |
| 同步回跳 | `GET /pay/return`（查单，不信同步参数） |
| 主动查单 | `POST /api/pay/query`（`alipay.trade.query`） |
| 关闭未付单 | `POST /api/pay/close`（关单前先查单，已付自动补发） |
| 退款与查退 | `POST /api/pay/refund` / `POST /api/pay/refund-query` |
| 订单找回 | `/orders` + `POST /api/orders/recover` |
| 收款自检 | `GET /api/status`（不返回密钥） |

声明：报价是草稿，不是法律、税务或发票建议。不代开发票，不代用户向客户收款。
