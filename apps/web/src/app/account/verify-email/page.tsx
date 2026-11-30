"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api";

function VerifyInner() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage("توکن تأیید در آدرس وجود ندارد.");
      return;
    }
    fetch(`${API}/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message ?? "تأیید ایمیل ناموفق بود");
        setState("ok");
      })
      .catch((cause: Error) => {
        setState("error");
        setMessage(cause.message);
      });
  }, [token]);

  return (
    <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-8 text-center">
      {state === "loading" ? <p className="text-sm text-[var(--muted)]">در حال بررسی لینک تأیید…</p> : null}
      {state === "ok" ? (
        <>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success)]/12 text-2xl text-[var(--success)]">
            ✓
          </div>
          <h1 className="display-lg mt-4">ایمیل تأیید شد</h1>
          <p className="mt-3 text-xs leading-6 text-[var(--muted)]">
            از این پس اطلاع‌رسانی سفارش‌ها و بازیابی رمز به این ایمیل ارسال می‌شود.
          </p>
          <Link href="/account" className="btn btn-primary mt-6 inline-flex">
            رفتن به حساب
          </Link>
        </>
      ) : null}
      {state === "error" ? (
        <>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--danger)]/10 text-2xl text-[var(--danger)]">
            ✕
          </div>
          <h1 className="display-lg mt-4">لینک معتبر نیست</h1>
          <p className="mt-3 text-xs leading-6 text-[var(--muted)]">{message}</p>
          <p className="mt-2 text-[11px] text-[var(--muted)]">لینک‌ها یک‌بارمصرف‌اند و ۲۴ ساعت اعتبار دارند.</p>
          <Link href="/account" className="btn mt-6 inline-flex">
            رفتن به حساب
          </Link>
        </>
      ) : null}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="shell py-16">
      <div className="mx-auto max-w-md">
        <Suspense fallback={<div className="text-center text-sm text-[var(--muted)]">در حال بارگذاری…</div>}>
          <VerifyInner />
        </Suspense>
      </div>
    </main>
  );
}
