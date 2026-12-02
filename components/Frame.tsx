import Link from "next/link";
import { BackLink } from "@/components/BackLink";

export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      <header className="top">
        <div className="top-lead">
          <BackLink />
          <Link href="/" className="logo">
          <span className="mark" aria-hidden="true">
            开
          </span>
          开口价
        </Link>
        </div>
        <nav>
          <Link href="/new">写一单</Link>
          <Link href="/orders">找回</Link>
        </nav>
      </header>
      {children}
      <footer className="foot">
        <span className="mark" aria-hidden="true">
          注
        </span>
        <span>
          支付宝 AI 付 PAYATHON 2026 · Vibe Pay 网页应用。报价草稿，供你发给客户之前自己看一眼。不是法律、税务或发票建议。不代开发票，也不代你向客户收款。
        </span>
      </footer>
    </div>
  );
}
