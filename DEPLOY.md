# 「开口价」公网 HTTPS 托管部署指南

「开口价」使用 **Node.js 22+（内置 `node:sqlite`）** 存储报价草稿、订单与额度，因此**不要用无状态的 Vercel / Netlify Serverless**（每次冷启动会清空本地 SQLite），推荐使用支持 **Dockerfile + 持久存储卷（Volume）** 的托管平台。

项目根目录已准备好：
- `Dockerfile`（Node 22 + 自动构建生产产物 + 监听 `0.0.0.0:$PORT`）
- `.dockerignore`（自动排除 `.env`、`.alipay-sandbox.json`、`data/`，防止私钥进入镜像）
- `docker-compose.yml`（自有云服务器一键部署）

---

## 方案一：Zeabur（最推荐，中文界面、国内直连快、自带免费 HTTPS）

### 第 1 步：把代码推到 GitHub（推荐私有仓库）

`.gitignore` 已经排除了 `.env`、`.alipay-sandbox.json` 和 `data/`，推送前可用 `git status` 确认里面**没有** `.env` 或密钥文件：

```powershell
cd D:\CursorProject\kaikoujia
git init
git add .
git status   # 确认没有 .env、.alipay-sandbox.json、data/
git commit -m "init kaikoujia vibe pay"
```

在 GitHub 新建一个私有仓库（例如 `kaikoujia`），把代码推上去：

```powershell
git branch -M main
git remote add origin https://github.com/你的用户名/kaikoujia.git
git push -u origin main
```

### 第 2 步：在 Zeabur 导入部署

1. 打开 https://zeabur.com 并用 GitHub 登录。
2. 新建 Project（区域优先选 **香港 / 东京 / 新加坡**，国内与支付宝回调都快）。
3. 点 **Add Service → Git**，选择你刚建的 `kaikoujia` 仓库（Zeabur 会自动识别根目录的 `Dockerfile` 开始构建）。

### 第 3 步：绑定公网域名

1. 点进刚创建的 `kaikoujia` 服务 → 切到 **Networking（网络）** 标签页。
2. 点击 **Generate Domain（生成域名）**，填写一个好记的前缀（如 `kaikoujia`），得到类似：  
   `https://kaikoujia.zeabur.app`

### 第 4 步：挂载持久存储卷（防止重启丢订单）

1. 切到 **Volumes / Disks（存储卷）** 标签页。
2. 新建一个存储卷，挂载路径填：`/app/data`（与环境变量 `DATA_DIR=/app/data` 对应）。

### 第 5 步：配置环境变量（最关键）

切到 **Variables（环境变量）** 标签页，逐条添加（值直接从你本机 `D:\CursorProject\kaikoujia\.env` 对应行复制，**不要多带引号或空格**）：

| 变量名 | 填写说明 |
| --- | --- |
| `APP_BASE_URL` | 填第 3 步拿到的公网 HTTPS 地址（末尾不加 `/`，例如 `https://kaikoujia.zeabur.app`） |
| `ALIPAY_GATEWAY` | `https://openapi.alipay.com/gateway.do`（正式收款） |
| `ALIPAY_APP_ID` | `2021007121616325` |
| `ALIPAY_KEY_TYPE` | `PKCS8` |
| `ALIPAY_PRIVATE_KEY` | 从本机 `.env` 复制正式应用私钥（纯单行字符串） |
| `ALIPAY_PUBLIC_KEY` | 从本机 `.env` 复制正式支付宝公钥 |
| `DATA_DIR` | `/app/data` |
| `LLM_BASE_URL` | `https://api.deepseek.com` |
| `LLM_MODEL` | `deepseek-flash` |
| `LLM_API_KEY` | 可选；不填则自动走本地成稿引擎 |

保存变量后，点一次 **Redeploy / Restart** 让新环境变量生效。

### 第 6 步：线上自检（必须确认）

浏览器访问 `https://你的域名/api/status`，确认返回里包含：
- `"alipayConfigured": true`
- `"configSource": "env"`
- `"gateway": "production"`
- `"publicNotifyLikely": true`
- `"notifyUrl": "https://你的域名/api/pay/notify"`

首页顶部应显示绿色提示：**「Vibe Pay 收款已就绪 · 正式 · 异步通知地址是公网」**。

---

## 方案二：Railway（海外通用，同样支持 Dockerfile + 持久卷）

1. 打开 https://railway.app 用 GitHub 登录 → **New Project → Deploy from GitHub repo** 选择 `kaikoujia`。
2. 在服务的 **Settings → Networking** 点 **Generate Domain** 拿到 `https://xxx.up.railway.app`。
3. 在服务的 **Volumes** 挂载一个 Volume 到 `/app/data`。
4. 在 **Variables** 按上表填入相同的环境变量（其中 `APP_BASE_URL` 填生成的 Railway HTTPS 域名）。
5. 部署完成后访问 `https://xxx.up.railway.app/api/status` 自检。

---

## 方案三：自有云服务器（阿里云 / 腾讯云轻量服务器）

如果你已有带公网 IP 和域名的 Linux 云服务器（已装 Docker）：

1. 把代码传到服务器（不要用 Git 传 `.env`，直接在服务器上新建 `.env` 填入上述变量）。
2. 在项目根目录执行：
   ```bash
   docker compose up -d --build
   ```
3. 用 Nginx 或 Caddy 把你的 HTTPS 域名反代到 `127.0.0.1:3000`（确保转发 `X-Forwarded-Proto` 和 `X-Forwarded-Host`）。
4. 访问 `https://你的域名/api/status` 确认自检通过。

---

## 上线后最后一步（提交 PAYATHON 2026）

把线上稳定的公网 HTTPS 地址填进 PAYATHON 2026 作品提交页的「应用链接」即可。  
如果此前已经在本地完成过一笔正式收款并拿到交易号，无需为了凑数刷单；线上地址可供评委和真实用户 24 小时体验与付款。
