import type { Metadata } from "next";
import { Frame } from "@/components/Frame";
import { NewForm } from "@/components/NewForm";

export const metadata: Metadata = { title: "写一单" };

export default function NewPage() {
  return (
    <Frame>
      <div className="page-head">
        <p className="eyebrow">新的一单</p>
        <h1>描述这一单</h1>
        <p className="lede">用你平时跟朋友说话的方式写。先免费看见区间和最大漏项，成稿留到付款之后。</p>
      </div>
      <NewForm />
    </Frame>
  );
}
