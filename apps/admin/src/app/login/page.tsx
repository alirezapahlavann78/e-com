"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ThemeToggle } from "../../components/theme-toggle";
import { Button, Input, Label } from "../../components/ui";
import { ApiError, adminApi, setAdminTokens } from "../../lib/api";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@melo.local");
  const [password, setPassword] = useState("Admin@12345");
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setHint("");
    setBusy(true);
    try {
      const res = await adminApi<{ accessToken: string; refreshToken: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setAdminTokens(res.accessToken, res.refreshToken);
      router.push("/");
    } catch (exception) {
      const apiError = exception instanceof ApiError ? exception : null;
      const code = String(apiError?.payload?.code ?? "");
      const retryAfter = Number(apiError?.payload?.retryAfterMinutes ?? 0);

      if (code === "ACCOUNT_LOCKED") {
        setError(
          retryAfter > 0
            ? `حساب شما به دلیل تلاش‌های ناموفق تا ${retryAfter} دقیقه دیگر قفل است.`
            : "حساب شما به دلیل تلاش‌های ناموفق موقتاً قفل شده است.",
        );
        setHint("برای رفع فوری قفل، در ترمینال پروژه دستور «pnpm user:unlock» را اجرا کنید (یا رمز را با «pnpm user:passwd» بازنشانی کنید).");
      } else if (apiError?.status === 429) {
        setError("تعداد تلاش‌های ورود بیش از حد مجاز است.");
        setHint("حدود یک دقیقه صبر کنید و دوباره تلاش کنید.");
      } else if (code === "INVALID_CREDENTIALS") {
        const left = Number(apiError?.payload?.remainingAttempts ?? 0);
        setError("ایمیل یا رمز عبور نادرست است.");
        const devHint = typeof apiError?.payload?.hint === "string" ? apiError.payload.hint : "";
        if (devHint) setHint(devHint);
        else if (left > 0) setHint(`تا قفل شدن حساب ${left} تلاش دیگر باقی مانده است.`);
      } else {
        setError(apiError?.message ?? "ورود ناموفق بود. اتصال سرور (API) و مقدار DATABASE_URL را بررسی کنید.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section
        className="relative hidden overflow-hidden bg-[#191512] p-14 text-[#f3ece2] lg:flex lg:flex-col lg:justify-between"
        style={{ backgroundImage: "url(/media/hero/atelier.jpg)", backgroundSize: "cover", backgroundPosition: "center" }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-[#15110d]/95 via-[#15110d]/70 to-[#15110d]/35" />
        <div className="relative">
          <p className="text-[11px] tracking-[0.4em] text-[#d9b98f]">MELO · ADMIN</p>
          <h1 className="mt-8 max-w-md text-4xl font-bold leading-[1.35]">
            مدیریت فروشگاه،
            <br />
            از ایده تا ارسال.
          </h1>
          <p className="mt-5 max-w-sm text-[13px] leading-7 text-[#d6cabd]">
            سفارش‌ها، موجودی، مشتریان و صفحه‌ساز تصویری — همه در یک پنل، متصل به داده واقعی فروشگاه.
          </p>
        </div>
        <div className="relative grid max-w-sm grid-cols-3 gap-4 border-t border-white/15 pt-6 text-[11px] text-[#cdbfae]">
          <div>
            <p className="text-lg font-bold text-white">آنی</p>
            <p className="mt-1">به‌روزرسانی موجودی</p>
          </div>
          <div>
            <p className="text-lg font-bold text-white">زنده</p>
            <p className="mt-1">پیش‌نمایش صفحه‌ساز</p>
          </div>
          <div>
            <p className="text-lg font-bold text-white">امن</p>
            <p className="mt-1">دسترسی نقش‌محور</p>
          </div>
        </div>
      </section>

      <section className="flex items-center justify-center bg-[var(--background)] px-5 py-14">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Image
                src="/brand/melo-mark.png"
                alt="MELO"
                width={800}
                height={578}
                className="h-11 w-auto rounded-2xl ring-1 ring-black/5"
              />
              <div>
                <p className="text-[13px] font-bold tracking-[0.3em]">MELO</p>
                <p className="mt-0.5 text-[11px] text-[var(--muted)]">پنل مدیریت فروشگاه</p>
              </div>
            </div>
            <ThemeToggle />
          </div>

          <h2 className="text-xl font-bold">خوش برگشتید</h2>
          <p className="mt-1 text-[12px] text-[var(--muted)]">برای ادامه وارد حساب مدیریتی خود شوید.</p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <Label htmlFor="email">ایمیل</Label>
              <Input id="email" dir="ltr" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="password">رمز عبور</Label>
              <Input id="password" dir="ltr" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error ? (
              <div className="rounded-xl bg-[var(--danger)]/10 px-3 py-2 text-[12px] leading-6 text-[var(--danger)]">
                <p>{error}</p>
                {hint ? <p className="mt-1 text-[11px] text-[var(--danger)]/80">{hint}</p> : null}
              </div>
            ) : null}
            <Button type="submit" className="w-full py-2.5" disabled={busy}>
              {busy ? "در حال ورود…" : "ورود به پنل"}
            </Button>
          </form>

          <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3 text-[11px] leading-5 text-[var(--muted)]">
            <p className="font-semibold text-[var(--foreground)]">حساب نمایشی مدیر</p>
            <p dir="ltr" className="mt-1">admin@melo.local · Admin@12345</p>
          </div>
        </div>
      </section>
    </main>
  );
}
