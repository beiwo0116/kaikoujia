import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "开口价",
    template: "%s · 开口价",
  },
  description:
    "开口价：自由职业报价成稿。免费看区间与漏项，支付宝解锁三档价、微信文案与长图。PAYATHON 2026 Vibe Pay 作品。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4ecdf",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
