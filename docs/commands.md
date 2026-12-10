# دفترچهٔ دستورات پروژه — MELO FASHION (ملو)

همهٔ دستورهای لازم برای نصب، اجرا، دیتابیس، پرداخت، پیام‌ها و عیب‌یابی، با توضیح کوتاه هر کدام.
دستورها را از **ریشهٔ پروژه** (`e-commerc-melo`) اجرا کن. نسخهٔ PowerShell ویندوز و معادل macOS/Linux هر دو آمده‌اند.

> هر دستور با `pnpm` اجرا می‌شود و pnpm از طریق Corepack فعال می‌شود:
> ```powershell
> corepack enable
> pnpm -v
> ```

---

> **برند:** نام فارسی سایت «ملو» و لوگوتایپ لاتین آن «MELO / FASHION» است. فایل‌های لوگو در
> `apps/web/public/brand/` و `apps/admin/public/brand/` هستند (`melo-logo.png` = لوگوی کامل،
> `melo-mark.png` = مونوگرام، `melo-og.png` = کارت اشتراک‌گذاری). فاوآیکون `apps/web/src/app/icon.png`
> و ایمیل‌ها/فاکتورها هم با همان لوگوتایپ متنی برند شده‌اند. برای تغییر رنگ برند، متغیرهای CSS در
> `apps/web/src/app/globals.css` و `apps/admin/src/app/globals.css` را ببینید.

## ۱) نصب اولیه (یک‌بار)

```powershell
git clone https://github.com/alirezapahlavann78/e-com.git
cd e-com
corepack enable
pnpm install
```

| دستور | توضیح |
| --- | --- |
| `pnpm install` | نصب همهٔ وابستگی‌های monorepo (api، web، admin، db) |

### ساخت فایل `.env`

```powershell
Copy-Item .env.example .env      # ویندوز
cp .env.example .env             # مک/لینوکس
```

بعد داخل `.env` حداقل این‌ها را مقدار بده (بقیه پیش‌فرض خوب دارند):

```env
JWT_ACCESS_SECRET=یک-رشته-تصادفی-بلند
JWT_REFRESH_SECRET=یک-رشته-تصادفی-دیگر
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/ecom_melo
```

> `.env` در `.gitignore` است و هرگز کامیت نمی‌شود. بدون آن، API بالا می‌آید ولی **لاگین توکن خالی برمی‌گرداند** (خطای secret).

---

## ۲) دیتابیس محلی (بدون Docker)

پروژه یک PostgreSQL 18 جاسازی‌شده (`embedded-postgres`) دارد که روی پورت **55432** بالا می‌آید.

### روشن‌کردن دیتابیس (دو گزینه)

**گزینهٔ پیشنهادی — پس‌زمینه، بدون ترمینال باز:**

```powershell
pnpm db:start
pnpm db:status     # ببینید روی چه پورت/دیتابیسی بالاست
pnpm db:stop       # هر وقت کارتان تمام شد
```

`db:start` سرور را detached اجرا می‌کند، تا وقتی پورت پاسخ بدهد صبر می‌کند، pid را در
`packages/db/.pglogs/daemon.pid` و لاگ را در `packages/db/.pglogs/postgres.log` می‌گذارد.

**گزینهٔ دیگر — جلوِ چشم، در ترمینال جدا (باز نگه دار):**

```powershell
pnpm db:local
```

خروجی موفق (هر دو حالت):

```
✔ PostgreSQL ready on postgresql://postgres:postgres@127.0.0.1:55432/ecom_melo (db encoding: UTF8)
```

> اگر `pnpm db:start` بالا نیامد، ۱۵ خط آخر `packages/db/.pglogs/postgres.log` را ببینید؛
> اغلب آنتی‌ویروس مسیر باینری‌های `embedded-postgres` را بلاک می‌کند و راه‌حل، Docker است.

**ترمینال ۲ — ساخت ساختار و دادهٔ نمونه:**

```powershell
pnpm db:generate                 # ساخت Prisma Client (بدون دانلود موتور از binaries.prisma.sh)
pnpm --filter @ecom/db build     # خروجی dist برای مصرف API
pnpm db:setup                    # ساخت/به‌روزرسانی جدول‌ها از schema.prisma (idempotent)
pnpm db:seed                     # دادهٔ نمونه: محصول، دسته، صفحه، نظر، سفارش، کاربر
```

| دستور | توضیح |
| --- | --- |
| `pnpm db:start` | روشن‌کردن Postgres جاسازی‌شده **در پس‌زمینه** (پیشنهادی) |
| `pnpm db:start:fresh` | مثل `db:start` ولی کلاستر را پاک می‌کند و از نو با UTF8 می‌سازد (دادهٔ لوکال پاک می‌شود) |
| `pnpm db:status` | وضعیت سرور، پورت، pid و مسیر لاگ (`accepting` / `starting up` / `not accepting`) |
| `pnpm db:wait` | صبر تا وقتی سرور کوئری قبول کند (برای اسکریپت/CI) |
| `pnpm db:stop` | خاموش‌کردن سرور — چه با `db:start` بالا آمده باشد چه با `db:local` |
| `pnpm db:local` | روشن‌کردن Postgres جاسازی‌شده در ترمینالِ باز (داده در `packages/db/.pgdata`) |
| `pnpm db:local:fresh` | پاک‌کردن کلاستر و ساخت دوباره با UTF8 (دادهٔ لوکال پاک می‌شود) |
| `pnpm db:generate` | تولید Prisma Client |
| `pnpm db:setup` | اعمال DDL از schema + ترمیم ستون‌های جاافتاده |
| `pnpm db:reset` | پاک‌کردن schema عمومی و ساخت دوباره |
| `pnpm db:seed` | دادهٔ نمونه؛ چندبار اجرا بی‌خطر است |
| `pnpm setup` | زنجیرهٔ کامل: generate + build + setup + seed (دیتابیس باید روشن باشد) |

### کلاستر و پوشهٔ داده

- پیش‌فرض: `packages/db/.pgdata` (مگر `PG_DATA_DIR` ست شده باشد).
- `pnpm db:start:fresh` دیگر پوشهٔ قبلی را به‌زور حذف نمی‌کند: یک پوشهٔ تازه
  `.pgdata-<timestamp>` می‌سازد و مسیر فعال را در `packages/db/.pglogs/data-dir` ثبت می‌کند؛
  همهٔ دستورهای بعدی (`db:start`, `db:stop`, `db:local`, `db:status`) همان را می‌خوانند.
- پوشهٔ قبلی اگر آزاد باشد حذف می‌شود؛ اگر ویندوز/آنتی‌ویروس قفلش کرده باشد، دست‌نخورده می‌ماند و
  فقط یک هشدار چاپ می‌شود (بعداً می‌توانید دستی پاکش کنید). اجرای بعدی `db:start` تلاش می‌کند
  پوشه‌های `.pgdata-*` بلااستفاده را جمع کند.

> **تغییر برند:** نام دیتابیس پیش‌فرض حالا `ecom_melo` است. اگر دیتابیس قبلی (`ecom_aghaci`) را با داده
> دارید، یا `DATABASE_URL` را دست نزنید یا یک‌بار نامش را عوض کنید:
> ```powershell
> psql $env:DATABASE_URL -c "ALTER DATABASE ecom_aghaci RENAME TO ecom_melo;"
> ```
> (بدون `psql` هم می‌توانید دیتابیس را پاک و از نو بسازید: `pnpm db:local:fresh && pnpm db:setup && pnpm db:seed`.)
> جزئیات برند در `docs/branding.md`.

### بعد از هر تغییر در `schema.prisma`

```powershell
pnpm db:generate
pnpm --filter @ecom/db build
pnpm db:setup
```

> اگر API ارور `Property 'xxx' does not exist` داد یعنی کلاینت قدیمی است؛ همین سه دستور را بزن و API را ری‌استارت کن.

---

## ۳) اجرای پروژه

```powershell
pnpm dev
```

| سرویس | آدرس |
| --- | --- |
| فروشگاه | http://localhost:3000 |
| پنل مدیریت | http://localhost:3001 |
| API | http://localhost:4000/api |
| مستندات Swagger | http://localhost:4000/api/docs |
| فایل‌های آپلودی | `apps/api/uploads/` → `/uploads/...` |

اجرای تک‌تک اپ‌ها:

```powershell
pnpm --filter @ecom/api dev
pnpm --filter @ecom/web dev
pnpm --filter @ecom/admin dev
```

---

## ۴) حساب‌ها و دسترسی

| نقش | ایمیل | رمز |
| --- | --- | --- |
| مدیر | `admin@melo.local` | `Admin@12345` |
| مشتری نمونه | `sara@example.com` / `reza@example.com` | `Customer@123` |

```powershell
pnpm user:list                                   # فهرست کاربران
pnpm user:unlock                                 # باز کردن قفل همهٔ حساب‌ها
pnpm --filter @ecom/db exec node scripts/account.mjs unlock --email=admin@melo.local
pnpm --filter @ecom/db exec node scripts/account.mjs passwd --email=admin@melo.local --password=Admin@12345
```

> قفل بعد از ۵ رمز اشتباه (`AUTH_LOCKOUT_MAX_ATTEMPTS`) به مدت ۱۵ دقیقه فعال می‌شود.
> `pnpm user:unlock --email=...` در بعضی نسخه‌های pnpm آرگومان را می‌خورد؛ شکل `--filter ... exec node` مطمئن است.

---

## ۵) پرداخت (درگاه)

تنظیم درگاه دو جا انجام می‌شود و **تنظیم دیتابیس اولویت دارد**:

1. پنل مدیریت → تنظیمات → «درگاه پرداخت» (کلید `payment.gateway`)
2. متغیرهای `.env`:

```env
PAYMENT_PROVIDER=SANDBOX          # SANDBOX | ZARINPAL
PAYMENT_AMOUNT_UNIT=TOMAN         # قیمت‌ها تومان‌اند؛ برای زرین‌پال ×۱۰ ریال می‌شود
API_PUBLIC_URL=http://localhost:4000/api
ZARINPAL_MERCHANT_ID=             # کد پذیرنده
ZARINPAL_SANDBOX=true             # هاست sandbox.zarinpal.com
```

- **SANDBOX** (پیش‌فرض): صفحهٔ تأیید داخلی `/checkout/sandbox`؛ سفارش فقط بعد از تأیید همان صفحه PAID می‌شود. هیچ پول واقعی جابه‌جا نمی‌شود.
- **ZARINPAL**: درخواست واقعی به REST v4؛ آدرس بازگشت باید در پنل زرین‌پال ثبت شود:
  `http://<دامنه>/api/payments/callback/zarinpal`
- اگر زرین‌پال انتخاب شود و merchant id خالی باشد، سفارش ساخته می‌شود ولی پرداخت با خطای واضح (`503 PAYMENT_GATEWAY_ERROR`) برمی‌گردد؛ می‌توان بعداً از `/checkout/result` دکمهٔ «پرداخت مجدد» را زد.

### هزینهٔ ارسال و بازپرداخت

- نرخ ارسال از «تنظیمات» می‌آید (کلیدهای `shipping.standardRate` و `shipping.expressRate`) و در `GET /api/cart` به‌صورت `summary.shippingAmount` و `summary.expressRate` برمی‌گردد. هیچ عددی در فرانت هاردکد نیست.
- اکسپرس همیشه پول دارد، حتی وقتی جمع سبد از سقف ارسال رایگان (`shipping.freeThreshold`) گذشته باشد؛ ارسال رایگان فقط برای روش استاندارد است.
- بازپرداخت از پنل: `/orders/<id>` → کارت «بازپرداخت» → روش را انتخاب کنید:
  - **درگاه (خودکار)**: درگاه باید `refund()` داشته باشد (درگاه آزمایشی دارد، زرین‌پال ندارد و پیام راهنما می‌دهد).
  - **دستی (واریز بانکی)**: شمارهٔ پیگیری واریز را وارد کنید.
  - **اعتبار فروشگاه**: فقط رکورد داخلی، بدون حرکت پول.
- بازپرداخت جزئی سفارش را `PAID` نگه می‌دارد؛ بازپرداخت کامل `REFUNDED` می‌کند و موجودی انبار را برمی‌گرداند. سقف مجاز در پاسخ خطای فارسی گزارش می‌شود.

معادل curl:

```powershell
curl -X POST "http://127.0.0.1:4000/api/admin/orders/<ORDER_ID>/refunds" `
  -H "Content-Type: application/json" -H "Authorization: Bearer <ADMIN_TOKEN>" `
  -d '{\"amount\":100000,\"method\":\"GATEWAY\",\"reason\":\"مرجوعی\"}'
```

مسیر تست دستی بدون پنل مدیریت:

```powershell
# 1) افزودن کالا به سبد مهمان
curl -X POST "http://127.0.0.1:4000/api/cart/items?guestToken=demo-1" `
  -H "Content-Type: application/json" -d '{\"productId\":\"<ID>\",\"quantity\":1}'

# 2) ثبت سفارش و گرفتن redirectUrl/authority
curl -X POST "http://127.0.0.1:4000/api/checkout" -H "Content-Type: application/json" `
  -d '{\"guestToken\":\"demo-1\",\"email\":\"qa@example.com\",\"shippingAddress\":{\"fullName\":\"تست\",\"phone\":\"09121234567\",\"province\":\"تهران\",\"city\":\"تهران\",\"address1\":\"خیابان ۱\",\"country\":\"ایران\"}}'

# 3) تأیید درگاه آزمایشی
curl -X POST "http://127.0.0.1:4000/api/payments/sandbox/complete" `
  -H "Content-Type: application/json" -d '{\"authority\":\"SBX-...\",\"outcome\":\"success\"}'

# 4) وضعیت سفارش
curl "http://127.0.0.1:4000/api/payments/status/AG-XXXX"
```

---

## ۶) ایمیل و پیامک تراکنشی

هر پیام در جدول `NotificationMessage` ثبت می‌شود و worker هر ۱۵ ثانیه صف را پردازش می‌کند.

```env
# ایمیل — اگر MAIL_HOST خالی باشد، پیام‌ها به‌صورت فایل .eml ذخیره می‌شوند
MAIL_HOST=
MAIL_PORT=587
MAIL_SECURE=false
MAIL_USER=
MAIL_PASSWORD=
MAIL_FROM="ملو <no-reply@melo.local>"
MAIL_FILE_DIR=uploads/mail

# پیامک — اگر کلید خالی باشد، متن با پیشوند [sms:log] در لاگ ثبت می‌شود
KAVENEGAR_API_KEY=
KAVENEGAR_SENDER=

NOTIFICATIONS_INTERVAL_MS=15000   # 0 = worker خاموش (ارسال دستی از پنل)
NOTIFICATIONS_MAX_ATTEMPTS=5
```

- مسیر فایل‌های ایمیل آزمایشی نسبت به **پوشهٔ اجرای API** است: اگر `pnpm --filter @ecom/api dev` را از ریشه اجرا کنید، فایل‌ها در `uploads/mail/*.eml` ساخته می‌شوند (با هر کلاینت ایمیلی باز می‌شوند). پوشهٔ `uploads/` را در دیپلوی بکاپ بگیرید؛ فایل‌ها روی دیسک محلی‌اند.
- ایمیل‌های حساب: `auth.verify` (تأیید ایمیل) و `auth.password_reset` (بازیابی رمز، ۳۰ دقیقه اعتبار). لینک‌ها بر اساس `NEXT_PUBLIC_STOREFRONT_URL` ساخته می‌شوند: `<storefront>/account/verify-email?token=…` و `<storefront>/account/reset-password?token=…`.
- در `NODE_ENV=development` پاسخ `POST /auth/forgot-password` مقدار `devToken` هم دارد؛ در production ندارد و فقط ایمیل می‌آید.
- پنل مدیریت → «پیام‌ها»: فهرست صف، تعداد تلاش، خطای آخرین تلاش، «ارسال دوباره»، «لغو»، «ارسال آزمایشی».
- خاموش‌کردن کانال: تنظیمات → «پیام‌های تراکنشی».

---

## ۷) لاگ و مانیتورینگ

```env
LOG_LEVEL=info        # debug | info | warn | error
LOG_FORMAT=pretty     # برای خواندن محلی؛ در سرور خالی بگذار (JSON خط‌به‌خط)
SLOW_REQUEST_MS=1500  # درخواست کندتر از این مقدار به‌عنوان warn ثبت می‌شود
```

نمونهٔ خط لاگ:

```json
{"time":"2026-11-20T14:16:08.847Z","level":"info","service":"api","context":"http","message":"http.request","requestId":"6cac2f06-…","method":"POST","path":"/api/payments/sandbox/complete","status":201,"durationMs":41}
```

- هر پاسخ هدر `x-request-id` دارد و همان شناسه در بدنهٔ خطا هم برمی‌گردد.
- روی سرور: `LOG_FORMAT` را خالی بگذار و با `jq` فیلتر کن:

```bash
node dist/main.js | jq -c 'select(.status >= 400)'
```

---

## ۸) ساخت، بررسی тип و تست

```powershell
pnpm typecheck                                   # همهٔ اپ‌ها
pnpm test                                        # تست‌های همهٔ پکیج‌ها (turbo)
pnpm --filter @ecom/api build                    # nest build
pnpm --filter @ecom/web build                    # next build (sitemap/robots/OG هم چک می‌شوند)
pnpm --filter @ecom/admin build
pnpm --filter @ecom/api test                     # jest: refund-math، gateway-refund، templates (۱۰ تست)
```

---

## ۹) عیب‌یابی سریع

| نشانه | علت | راه‌حل |
| --- | --- | --- |
| `Could not resolve host: github.com` | DNS/شبکهٔ سیستم، نه گیت | `nslookup github.com`، عوض‌کردن DNS (`1.1.1.1`)، VPN، `ipconfig /flushdns` |
| `ECONNREFUSED 127.0.0.1:55432` / `P1001 Can't reach database server` | دیتابیس روشن نیست | `pnpm db:start` (پس‌زمینه) یا `pnpm db:local` در ترمینال جدا؛ بعد `pnpm db:setup && pnpm db:seed` |
| `ENOTEMPTY` / `EPERM` روی `packages\db\.pgdata` | ویندوز اجازهٔ حذف نمی‌دهد چون سرور قبلی/آنتی‌ویروس فایل‌ها را قفل کرده | از نسخهٔ فعلی لازم نیست حذف شود: `pnpm db:start:fresh` کلاستر تازه در پوشه‌ای جدید می‌سازد و مسیر را در `.pglogs/data-dir` ثبت می‌کند؛ پوشهٔ قفل‌شده بعداً قابل حذف دستی است |
| `57P03 the database system is starting up` | سرور بالا آمده ولی هنوز در حال startup/recovery است (بعد از خاموشی ناگهانی یا بوت ویندوز) | چند ثانیه صبر کنید؛ از نسخهٔ فعلی `db:setup`/`db:seed`/`user:*` خودشان تا ۹۰ ثانیه صبر می‌کنند. دستی: `pnpm db:wait` |
| `22P05 ... WIN1252` | کلاستر با انکودینگ ویندوز ساخته شده | `pnpm db:reset` یا `pnpm db:local:fresh` |
| `P2022` / `column ... does not exist` | دیتابیس از schema عقب است | `pnpm db:generate && pnpm --filter @ecom/db build && pnpm db:setup` |
| `column "paymentId" referenced in foreign key constraint does not exist` هنگام `db:setup` | دیتابیس قدیمی است و جدولش (مثلاً `Refund`) ستون تازهٔ schema را ندارد | دیتابیس را از نو بسازید: `pnpm db:reset && pnpm db:seed` — یا اگر داده مهم است، اول `ALTER TABLE "Refund" ADD COLUMN "paymentId" TEXT;` و بعد `pnpm db:setup`. از نسخهٔ فعلی، `db:setup` خودش این ستون‌ها را قبل از کلیدهای خارجی تعمیر می‌کند. |
| `relation "User" does not exist` | جدول‌ها ساخته نشده‌اند | `pnpm db:setup && pnpm db:seed` |
| لاگین توکن خالی برمی‌گرداند | `.env` نیست یا secretها خالی‌اند | ساخت `.env` و **ری‌استارت API** |
| `EADDRINUSE :4000` | نسخهٔ قبلی API زنده است | بستن پروسهٔ پورت (پایین) |
| `Cannot find module './app.module'` | بیلد incremental کهنه | حذف `apps/api/dist` و `tsconfig.tsbuildinfo` سپس build |
| `401 Invalid credentials` در ورود ادمین | ایمیل/رمز با کاربر seed‌شده یکی نیست، یا API به دیتابیس دیگری وصل است | `pnpm user:list` ببینید چه ایمیلی وجود دارد؛ سپس `pnpm db:seed` (ادمین از `ADMIN_BOOTSTRAP_EMAIL` ساخته/بازنشانی می‌شود) یا `pnpm user:passwd --email=… --password=…` |
| `403 Account temporarily locked` | قفل بعد از رمز اشتباه | `pnpm user:unlock` |
| پیام‌ها در صف می‌مانند | worker خاموش یا فاصله زیاد | `NOTIFICATIONS_INTERVAL_MS` را چک کن یا از پنل «پردازش صف» |
| `429 RATE_LIMITED` | محدودیت نرخ همان مسیر | هدرهای `retry-after` را ببین؛ جدول `RateLimitCounter` |
| لینک بازیابی «Invalid or expired reset token» | توکن مصرف‌شده/منقضی است یا از درخواست قبلی است | دوباره `/account/forgot-password` |
| `column Refund.method does not exist` | دیتابیس از schema عقب است | `pnpm db:generate && pnpm --filter @ecom/db build && pnpm db:setup` |
| «مبلغ بازپرداخت از ماندهٔ قابل برگشت…» | سقف بازپرداخت پر شده | مبلغ را کم کنید یا رکوردهای PROCESSED را ببینید |
| سبد لاگین‌شده خالی می‌شود | توکن منقضی یا API قدیمی زنده است | دوباره لاگین و API را ری‌استارت کنید (رفع باگ در S19) |

آزادکردن پورت (ویندوز):

```powershell
netstat -ano | findstr :4000
taskkill /PID <PID> /F
```

مک/لینوکس:

```bash
ss -ltnp | grep :4000
kill -9 <PID>
```

---

## ۱۰) برند و مستندات

راهنمای لوگو، رنگ‌ها و همهٔ جاهایی که برند استفاده شده: `docs/branding.md`.
لوگوها: `apps/web/public/brand/` و `apps/admin/public/brand/` — فاوآیکون: `apps/web/src/app/icon.png`.

## ۱۱) مستندات اسپرینت‌ها

`docs/sprint-0.md` تا `docs/sprint-19.md` — هر فایل شرح اسپرینت، تصمیم‌ها و نتیجهٔ تست‌های همان مرحله است.
خلاصهٔ معماری و راه‌اندازی کلی: `README.md`.
