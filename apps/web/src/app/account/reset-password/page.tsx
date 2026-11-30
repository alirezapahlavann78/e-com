"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api";

function ResetInner() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setError("دو رمز وارد‌شده یکسان نیستند.");
      return;
    }
    if (password.length < 8) {
      setError("رمز جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message ?? "تغییر رمز ناموفق بود");
      // Old sessions are revoked server-side, so drop local tokens too.
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تغییر رمز ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-8 text-center">
        <h1 className="display-lg">لینک نامعتبر</h1>
        <p className="mt-3 text-xs leading-6 text-[var(--muted)]">توکن بازیابی در آدرس وجود ندارد.</p>
        <Link href="/account/forgot-password" className="btn btn-primary mt-6 inline-flex">
          درخواست لینک جدید
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-8">
      <h1 className="display-lg">تعیین رمز جدید</h1>
      {done ? (
        <>
          <p className="mt-3 rounded-2xl bg-[var(--background)] px-4 py-4 text-sm leading-7">
            رمز عبور تغییر کرد و همهٔ نشست‌های قبلی بسته شدند. حالا با رمز جدید وارد شوید.
          </p>
          <Link href="/account" className="btn btn-primary mt-6 w-full justify-center">
            ورود با رمز جدید
          </Link>
        </>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="field-label" htmlFor="password">
              رمز جدید
            </label>
            <input
              id="password"
              type="password"
              dir="ltr"
              required
              minLength={8}
              className="field"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="confirm">
              تکرار رمز جدید
            </label>
            <input
              id="confirm"
              type="password"
              dir="ltr"
              required
              minLength={8}
              className="field"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </div>
          {error ? <p className="text-xs text-[var(--danger)]">{error}</p> : null}
          <button type="submit" disabled={busy} className="btn btn-primary w-full disabled:opacity-60">
            {busy ? "در حال ذخیره…" : "ذخیره رمز جدید"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="shell py-16">
      <div className="mx-auto max-w-md">
        <Suspense fallback={<div className="text-center text-sm text-[var(--muted)]">در حال بارگذاری…</div>}>
          <ResetInner />
        </Suspense>
      </div>
    </main>
  );
}
