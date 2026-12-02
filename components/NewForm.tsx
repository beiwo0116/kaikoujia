"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES, EXAMPLE_SETS, isStockExample, type CategoryId } from "@/lib/categories";

const HINTS: Record<CategoryId, string> = {
  tutor: "课时与答疑",
  design: "稿面与改稿",
  dev: "范围与交付",
  photo: "场次与成片",
  other: "你来定义",
};

function stageFor(value: number): string {
  if (value < 18) return "在读你的描述";
  if (value < 48) return "深度思考这一单";
  if (value < 74) return "整理三档价和底稿";
  return "排成可发送的长图";
}

export function NewForm() {
  const router = useRouter();
  const [category, setCategory] = useState<CategoryId>("tutor");
  const [brief, setBrief] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    setProgress(6);
    const timer = window.setInterval(() => {
      const seconds = (Date.now() - started) / 1000;
      setProgress(Math.min(92, 6 + seconds * 0.9));
    }, 400);
    return () => window.clearInterval(timer);
  }, [busy]);

  function choose(next: CategoryId) {
    setCategory(next);
    setBrief((current) => {
      if (current.trim() && !isStockExample(current)) return current;
      return EXAMPLE_SETS[next][0];
    });
  }

  function fillExample() {
    const set = EXAMPLE_SETS[category];
    const index = set.indexOf(brief.trim());
    const next = index === -1 ? 0 : (index + 1) % set.length;
    setBrief(set[next]);
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ category, brief }),
      });
      const data = (await response.json()) as { id?: string; error?: string };
      if (!response.ok || !data.id) {
        setError(data.error || "生成失败");
        setBusy(false);
        return;
      }
      setProgress(100);
      router.push(`/q/${data.id}`);
    } catch {
      setError("网络中断了，请再试一次。");
      setBusy(false);
    }
  }

  const label = CATEGORIES.find((item) => item.id === category)?.label ?? "这一类";
  const exampleSet = EXAMPLE_SETS[category];
  const exampleIndex = exampleSet.indexOf(brief.trim());
  const exampleLabel =
    exampleIndex === -1
      ? `填入${label}示例`
      : `换一条${label}示例 ${exampleIndex + 1}/${exampleSet.length}`;
  const stage = stageFor(progress);

  return (
    <form
      className="stack panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void submit();
      }}
    >
      <div className="tiles" role="group" aria-label="这一单是什么">
        {CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === category ? "tile on" : "tile"}
            aria-pressed={item.id === category}
            onClick={() => choose(item.id)}
          >
            <strong>{item.label}</strong>
            <span>{HINTS[item.id]}</span>
          </button>
        ))}
      </div>
      <label className="field">
        <span className="field-row">
          <span className="field-label">用大白话描述</span>
          <span className="count">{brief.trim().length}/800</span>
        </span>
        <textarea
          value={brief}
          maxLength={800}
          rows={6}
          placeholder={EXAMPLE_SETS[category][0]}
          onChange={(event) => setBrief(event.target.value)}
        />
      </label>
      <button type="button" className="text-btn" onClick={fillExample}>
        {exampleLabel}
      </button>
      {error ? <p className="error">{error}</p> : null}
      {busy ? (
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          aria-valuetext={stage}
        >
          <div className="progress-track">
            <span style={{ width: `${Math.round(progress)}%` }} />
          </div>
          <p>{stage}</p>
        </div>
      ) : null}
      <button type="submit" className="btn" disabled={busy || brief.trim().length < 4}>
        {busy ? "深度思考中…" : "生成报价"}
      </button>
      <p className="hint">生成免费。深度思考会多等一会儿，看清区间和最大漏项之后，再决定要不要解锁。</p>
    </form>
  );
}
