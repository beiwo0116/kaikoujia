"use client";

import { usePathname, useRouter } from "next/navigation";

export function BackLink() {
  const router = useRouter();
  const path = usePathname();
  if (path === "/") return null;

  function goBack() {
    const ref = document.referrer;
    let sameOrigin = false;
    try {
      sameOrigin = Boolean(ref) && new URL(ref).origin === window.location.origin;
    } catch {
      sameOrigin = false;
    }
    if (sameOrigin) {
      router.back();
      return;
    }
    router.push(path.startsWith("/q/") ? "/new" : "/");
  }

  return (
    <button type="button" className="back" onClick={goBack}>
      返回
    </button>
  );
}
