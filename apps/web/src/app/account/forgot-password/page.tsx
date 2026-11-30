"use client";

import Link from "next/link";
import { useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.message ?? "ارسال لینک بازیابی ناموفق بود");
      }
      setSent(true);
      setDevToken(data?.devToken ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در ارسال لینک");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell py-16">
      <div className="mx-auto max-w-md rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-8">
        <h1 className="display-lg">بازیابی رمز عبور</h1>
        <p className="mt-2 text-xs leading-6 text-[var(--muted)]">
          ایمیل حساب خود را وارد کنید؛ اگر حسابی با این ایمیل وجود داشته باشد، لینک تعیین رمز جدید (۳۰ دقیقه معتبر)
          برایتان ارسال می‌شود.
        </p>

        {sent ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl bg-[var(--background)] px-4 py-4 text-sm leading-7">
              اگر این ایمیل در سیستم ثبت شده باشد، پیام بازیابی در صف ارسال قرار گرفت. صندوق ورودی و اسپم را بررسی
              کنید.
            </div>
            {devToken ? (
              <div className="rounded-2xl border border-dashed border-[var(--line)] px-4 py-3 text-[11px] leading-6 text-[var(--muted)]">
                محیط توسعه: ایمیل واقعی ارسال نشد یا فایل آن در <code dir="ltr">uploads/mail</code> است. می‌توانید
                مستقیم از این لینک استفاده کنید:
                <Link
                  href={`/account/reset-password?token=${encodeURIComponent(devToken)}`}
                  className="mt-2 block break-all text-[var(--accent)] underline"
                >
                  تعیین رمز جدید
                </Link>
              </div>
            ) : null}
            <Link href="/account" className="btn w-full justify-center">
              بازگشت به ورود
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="field-label" htmlFor="email">
                ایمیل
              </label>
              <input
                id="email"
                type="email"
                dir="ltr"
                required
                className="field"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
            </div>
            {error ? <p className="text-xs text-[var(--danger)]">{error}</p> : null}
            <button type="submit" disabled={busy} className="btn btn-primary w-full disabled:opacity-60">
              {busy ? "در حال ارسال…" : "ارسال لینک بازیابی"}
            </button>
            <Link href="/account" className="block text-center text-[11px] text-[var(--muted)]">
              بازگشت به ورود
            </Link>
          </form>
        )}
      </div>
    </main>
  );
}
