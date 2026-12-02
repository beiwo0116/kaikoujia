import Link from "next/link";
import { Frame } from "@/components/Frame";

export default function NotFound() {
  return (
    <Frame>
      <h1>没有这一单</h1>
      <p className="lede">报价只在生成它的浏览器里，或者凭订单号找回。</p>
      <Link className="btn" href="/new">
        写一单
      </Link>
    </Frame>
  );
}
