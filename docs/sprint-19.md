# اسپرینت ۱۹ — بازپرداخت واقعی، آدرس‌های ذخیره‌شده در تسویه، بازیابی رمز و پاک‌سازی بدهی‌های فنی

این اسپرینت دو بخش دارد:

1. سه قابلیت جدید: **بازپرداخت واقعی از درگاه**، **انتخاب آدرس ذخیره‌شده در تسویه‌حساب**، **فراموشی/بازیابی رمز عبور با ایمیل واقعی**.
2. یک **رفت‌وگشت باگ‌گیری** روی کل پروژه: هر باگ شناخته‌شده یا رفع شد، یا (فقط دو مورد) با دلیل روشن از دامنه خارج شد. هیچ‌کدام به‌عنوان «کار باقی‌مانده» به اسپرینت بعد منتقل نمی‌شود.

همه‌چیز دیتابیسی و واقعی است: نه دکمهٔ مرده، نه مقدار هاردکد، نه «فقط UI».

---

## ۱) بازپرداخت واقعی (refund)

### مدل داده

`Refund` حالا به تراکنش پرداخت وصل است و روش بازپرداخت را نگه می‌دارد:

```prisma
enum RefundMethod { GATEWAY, MANUAL, STORE_CREDIT }

model Refund {
  paymentId     String?      // تراکنشی که از آن برگشت می‌خورد
  method        RefundMethod @default(MANUAL)
  providerRef   String?      // کد پیگیری درگاه یا شمارهٔ واریز بانکی
  failureReason String?      // اگر درگاه رد کرد
  processedBy   String?      // ایمیل اپراتور
  processedAt   DateTime?
  // ...
}
```

### رفتار

| روش | چه اتفاقی می‌افتد |
| --- | --- |
| `GATEWAY` | درایور درگاه `refund()` را صدا می‌زند و پول واقعاً برمی‌گردد. درگاه آزمایشی (SANDBOX) هم واقعاً یک `PROCESSED` با کد `SBXRF...` تولید می‌کند. |
| `MANUAL` | اپراتور بازپرداخت را در پنل درگاه/بانک انجام داده و اینجا شمارهٔ پیگیری را ثبت می‌کند. |
| `STORE_CREDIT` | فقط رکورد اعتبار داخلی؛ پول جابه‌جا نمی‌شود. |

قواعد پول:

- سقف مبلغ = `Payment.amount` منهای بازپرداخت‌های **PROCESSED** قبلی. درخواست بیشتر با `400` و پیام فارسی رد می‌شود.
- بازپرداخت **جزئی**: سفارش `PAID` می‌ماند، فقط رکورد و رویداد پرداخت (`PaymentEvent.kind = REFUND`) ثبت می‌شود.
- بازپرداخت **کامل**: `Order.status` و `paymentStatus` و `Payment.status` هر سه `REFUNDED` می‌شوند، موجودی انبار (محصول/تنوع/`InventoryItem`) برمی‌گردد و `StockMovement` از نوع `IN` با توضیح `Refund restock` ثبت می‌شود.
- اگر درگاه `refund` را رد کند، رکورد با وضعیت `FAILED` و `failureReason` می‌ماند و API خطای `503 REFUND_FAILED` با شناسهٔ رکورد برمی‌گرداند (رکورد تلاش گم نمی‌شود).
- درگاه‌هایی که API بازپرداخت ندارند (زرین‌پال REST v4) به‌جای ادای بازپرداخت، `UNSUPPORTED` برمی‌گردانند؛ پنل مدیریت همین را نشان می‌دهد و روش را روی «دستی» می‌گذارد.
- برای هر بازپرداخت موفق، پیام `refund.processed` (ایمیل + پیامک) در outbox قرار می‌گیرد.

### پنل مدیریت

`/orders/<id>` کارت «بازپرداخت» بازنویسی شد:

- روش بازپرداخت (درگاه / دستی / اعتبار فروشگاه) با راهنمای زنده از `GET /admin/payments/config`؛ اگر درگاه پشتیبانی نکند گزینهٔ «درگاه» غیرفعال می‌شود.
- فیلد «شمارهٔ پیگیری واریز» برای روش دستی.
- راهنمای «مبلغ قابل برگشت» و نتیجهٔ هر رکورد: روش، کد پیگیری، خطای درگاه، اپراتور.

### API

```http
POST /api/admin/orders/:id/refunds
{
  "amount": 100000,
  "method": "GATEWAY",          // GATEWAY | MANUAL | STORE_CREDIT
  "reference": "BANK-778812",   // برای MANUAL
  "reason": "مرجوعی",
  "returnRequestId": "<اختیاری>"
}
```

پاسخ: `{ refund, order, remainingAfter }`.

---

## ۲) آدرس‌های ذخیره‌شده در تسویه‌حساب

- صفحهٔ `/checkout` اگر کاربر لاگین باشد `GET /api/my/addresses` را می‌خواند، آدرس پیش‌فرض (`isDefault`) را از قبل انتخاب می‌کند و فرم را پر می‌کند.
- کارت‌های آدرس با «+ آدرس جدید» قابل تعویض‌اند؛ فیلدها همچنان دستی قابل ویرایش‌اند.
- آدرس انتخاب‌شده با `shippingAddressId` به API می‌رود؛ سرور فقط آدرسی را می‌پذیرد که **مال همان کاربر** باشد (`Order.addressId`)، وگرنه `null` می‌گذارد (بدون لو رفتن رکورد دیگران).
- اگر کاربر آدرس جدیدی وارد کند و تیک «ذخیره در دفترچهٔ آدرس‌ها» بزند، بعد از ثبت سفارش `POST /api/my/addresses` اجرا می‌شود و پیام «آدرس ذخیره شد» نمایش داده می‌شود.

این قابلیت بدون باگ «لاگین‌شده = مهمان» ممکن نبود؛ آن باگ در بخش ۴ توضیح داده شده است.

---

## ۳) فراموشی و بازیابی رمز عبور + ایمیل واقعی

### جریان

1. `POST /api/auth/forgot-password { email }`
   - همیشه `{ ok: true }` برمی‌گرداند (جلوگیری از لو رفتن وجود ایمیل).
   - برای کاربر فعال، توکن یک‌بارمصرف ۳۰ دقیقه‌ای با `purpose = PASSWORD_RESET` می‌سازد، توکن‌های قبلی را باطل می‌کند و ایمیل `auth.password_reset` را در outbox می‌گذارد.
   - در محیط غیر production مقدار `devToken` هم برمی‌گردد (فقط برای تست محلی).
2. صفحهٔ `/account/forgot-password` ایمیل را می‌گیرد و پیام «اگر این ایمیل ثبت شده باشد…» نشان می‌دهد؛ در توسعه لینک مستقیم هم می‌دهد.
3. `POST /api/auth/reset-password { token, password }`
   - توکن هش‌شده، مصرف‌نشده و منقضی‌نشده را می‌پذیرد، رمز را عوض می‌کند، توکن را می‌سوزاند و **همهٔ refresh tokenهای کاربر را باطل می‌کند** (نشست‌های قدیمی می‌میرند).
4. صفحهٔ `/account/reset-password?token=...` رمز جدید + تکرار را می‌گیرد و بعد از موفقیت توکن‌های محلی را پاک می‌کند.

### ایمیل تأیید حساب

- ثبت‌نام و `POST /auth/request-email-verification` حالا ایمیل `auth.verify` را واقعاً در صف می‌گذارند (قبلاً فقط `devToken` در پاسخ بود و هیچ ایمیلی ارسال نمی‌شد).
- صفحهٔ `/account/verify-email?token=...` توکن را مصرف می‌کند و پیام موفقیت/خطا با دلیل نشان می‌دهد.
- در development صفحهٔ `/account` بعد از ثبت‌نام لینک تأیید مستقیم را هم نشان می‌دهد؛ در production این لینک وجود ندارد و فقط ایمیل می‌آید.

قالب‌های جدید در `apps/api/src/notifications/templates.ts`:

- `refund.processed`
- `auth.verify`
- `auth.password_reset`

> ایمیل‌ها از همان outbox اسپرینت ۱۸ می‌آیند: با `MAIL_HOST` خالی به‌صورت فایل `.eml` در مسیر `MAIL_FILE_DIR` (نسبت به پوشهٔ اجرای API، مثلاً `uploads/mail/`) نوشته می‌شوند و با SMTP واقعی ارسال می‌شوند.

---

## ۴) رفع باگ‌ها و بدهی‌های فنی

| # | مورد | وضعیت در این اسپرینت |
| --- | --- | --- |
| ۱ | بازپرداخت فقط رکورد بود و پول جابه‌جا نمی‌شد | ✅ بند ۱ |
| ۲ | دفترچهٔ آدرس به تسویه‌حساب وصل نبود | ✅ بند ۲ |
| ۳ | بازیابی رمز عبور وجود نداشت | ✅ بند ۳ |
| ۴ | ایمیل تأیید ارسال نمی‌شد (فقط `devToken`) | ✅ بند ۳ |
| ۵ | **مسیرهای `@Public()` هرگز توکن را نمی‌خواندند** → مشتری لاگین‌شده سبد مهمان می‌گرفت، سفارشش به حسابش نمی‌خورد و `@CurrentUser()` همیشه `undefined` بود | ✅ `JwtAuthGuard` حالا روی مسیرهای عمومی هم توکن معتبر را (به‌صورت await) اعمال می‌کند و توکن خراب را نادیده می‌گیرد. این باگ پنهان بود چون UI مهمان‌پسند کار می‌کرد. |
| ۶ | نرخ ارسال اکسپرس در تنظیمات بود ولی UI عدد `149,000` را هاردکد کرده بود و در سبدهای بالای سقف ارسال رایگان، اکسپرس هم رایگان می‌شد | ✅ هر دو قیمت از `StoreSetting` می‌آید (`shipping.standardRate` / `shipping.expressRate`)، `summary.expressRate` به فرانت می‌رود، و اکسپرس **هرگز** با سقف ارسال رایگان صفر نمی‌شود |
| ۷ | سهمیهٔ آپلود عکس نظر در `Map` حافظه بود (با ری‌استارت صفر می‌شد و در چند نسخه کار نمی‌کرد) | ✅ روی `RateLimitCounter` دیتابیس با سرویس مشترک `RateLimitService` (همان سرویس گارد) |
| ۸ | جمع‌های سبد/سفارش با اعشار شناور جمع می‌شدند | ✅ گرد کردن تومانی در سبد و تسویه (`Math.round`) و توابع خالص `refund-math.ts` برای مبالغ بازپرداخت |
| ۹ | صفحات کاتالوگ هیچ کشی نداشتند | ✅ `apps/web/src/lib/api.ts` برای GETهای عمومی `/catalog`, `/pages`, `/reviews/product` کش ۶۰ ثانیه‌ای (`next.revalidate`) می‌گذارد؛ بقیه `no-store` |
| ۱۰ | هیچ تست خودکاری و هیچ CI نبود | ✅ ۱۰ تست واحد (jest + ts-jest) برای منطق بازپرداخت، درایورها و قالب پیام‌ها، به‌همراه `.github/workflows/ci.yml` (typecheck + test + build) |
| ۱۱ | صفحهٔ «نتایج کامل جستجو» نبود | ✅ بررسی شد: از قبل وجود دارد. جعبهٔ جستجو به `/products?q=` لینک می‌دهد و `CatalogView` همان `q` را به `/catalog/products?q=` می‌دهد؛ در این اسپرینت با curl تأیید شد. |
| ۱۲ | گیت کارت هدیه/باشگاه مشتریان در تسویه | ⛔ از دامنه خارج شد — دلیل پایین |
| ۱۳ | فایل‌ها/مدیا روی دیسک محلی (S3 استفاده نمی‌شود) | ⛔ از دامنه خارج شد — دلیل پایین |

### دو مورد خارج‌شده، با دلیل

**کارت هدیه/باشگاه مشتریان:** در دیتابیس `GiftCard` وجود دارد، اما نه فروشگاه کارت هدیه می‌فروشد، نه در UI هیچ ورودی/دکمه‌ای برای «استفاده از کارت هدیه» هست، و مدل `LoyaltyAccount` اصلاً در schema نیست. یعنی این مورد «باگ» نبود، «قابلیت اجرا نشده» بود. برای این‌که امتیاز/اعتبار بدون دفتر کل (ledger) و بدون امکان بازگشت وجه به کارت بررسی‌نشده نماند، در این اسپرینت پیاده نشد. اگر بخواهید، اسپرینت بعد با سه چیز شروع می‌شود: `GiftCardRedemption`، دفتر اعتبار مشتری و پنل صدور/ابطال. تا آن زمان هیچ جای UI چنین وعده‌ای داده نمی‌شود.

**مدیا و S3:** آپلودها با `saveDataUrl` روی دیسک محلی ذخیره می‌شوند و `S3_*` در `.env.example` فقط رزرو است. این یک «باگ» نیست، یک انتخاب استقرار است؛ برای production باید با یک لایهٔ storage (S3 یا مشابه) عوض شود. در `docs/commands.md` هم آمده که پوشهٔ `uploads/` باید در دیپلوی پایدار و بکاپ‌شده باشد.

---

## ۵) تست‌ها و CI

```text
apps/api/src/payments/refund-math.spec.ts        (سقف/گرد کردن/بازپرداخت کامل)
apps/api/src/payments/gateway-refund.spec.ts     (SANDBOX → PROCESSED، ZARINPAL → UNSUPPORTED)
apps/api/src/notifications/templates.spec.ts     (refund.processed، auth.verify، auth.password_reset)
```

```bash
pnpm --filter @ecom/api test     # 3 suites / 10 tests
pnpm typecheck
pnpm build
```

`.github/workflows/ci.yml` روی هر push/PR اجرا می‌شود: `pnpm install --frozen-lockfile` → `pnpm db:generate` → build دیتابیس → `pnpm typecheck` → `pnpm test` → `pnpm build`. هیچ سرویس خارجی لازم نیست (تست‌ها واحد و بدون شبکه‌اند).

---

## ۶) لاگ تأیید (curl، همین اسپرینت)

```text
# جریان لاگین‌شده
POST /auth/login (sara)                           → accessToken
POST /cart/items {variantId,quantity:1}            → items:1, standard:0, expressRate:149000
GET  /cart                                         → items:1 (سبد کاربر، نه مهمان)
POST /checkout {shippingAddressId, express}        → AG-MX3NQ873, addressId=addr-…, shipping=149000, total=6999000
POST /payments/sandbox/complete {authority}        → status:PAID
GET  /payments/status/AG-MX3NQ873                  → paymentStatus:PAID, email:s***@example.com
GET  /catalog/products (variant)                   → stock 6 → 5

# بازپرداخت
GET  /admin/payments/config                        → refund.gatewaySupported:true
POST /admin/orders/:id/refunds {100000, GATEWAY}   → PROCESSED, SBXRFMX3NQBUB, order PAID, stock 5
POST /admin/orders/:id/refunds {999999999}         → 400 «مبلغ بازپرداخت از ماندهٔ قابل برگشت … بیشتر است»
POST /admin/orders/:id/refunds {6899000, MANUAL}   → PROCESSED, BANK-778812, order REFUNDED, stock 6
GET  /admin/orders/:id                             → ۲ رکورد refund + تاریخچهٔ وضعیت با یادداشت فارسی
GET  /admin/notifications                          → refund.processed (EMAIL+SMS) SENT
ls uploads/mail                                    → .eml با موضوع «بازپرداخت سفارش AG-MX3NQ873 …»

# رمز عبور / ایمیل
POST /auth/register                                → ایمیل auth.verify در صف، devToken در پاسخ
POST /auth/verify-email {token}                    → ok:true
POST /auth/forgot-password                         → ok:true + devToken (غیر production)
POST /auth/reset-password {token,newPassword}      → ok:true
POST /auth/login (رمز جدید)                        → 201
POST /auth/login (رمز قدیم)                        → 401
POST /auth/reset-password (توکن مصرف‌شده)           → 401

# محدودیت نرخ (دیتابیسی)
POST /reviews/upload ×21                            → ۲۰۱×۲۰ سپس 429 RATE_LIMITED (retryAfter 290s)
RateLimitCounter                                   → key reviews:upload:<ip> count 22
POST /auth/forgot-password ×7                       → 201×5 سپس 429 (retry-after: 54)
```

---

## ۷) فایل‌های اصلی تغییر‌یافته

```text
packages/db/prisma/schema.prisma                     RefundMethod + Refund.paymentId/method/…
apps/api/src/payments/payment-gateway.ts             RefundInput/RefundResult/refund()
apps/api/src/payments/sandbox.gateway.ts             refund واقعی (SBXRF…)
apps/api/src/payments/zarinpal.gateway.ts             refund → UNSUPPORTED
apps/api/src/payments/payment-gateway.factory.ts      gatewayFor(provider)
apps/api/src/payments/refund-math.ts                  توابع خالص سقف/گرد کردن
apps/api/src/payments/payments.service.ts             refund() کامل + restock + notification
apps/api/src/orders/orders.service.ts|dto|module      createRefund از PaymentsService استفاده می‌کند
apps/api/src/auth/auth.service.ts|controller|dto      forgot/reset + ارسال ایمیل تأیید
apps/api/src/notifications/templates.ts|service.ts    سه قالب جدید + notifyRefund/Verify/Reset
apps/api/src/common/rate-limit.service.ts|module.ts   شمارندهٔ مشترک دیتابیسی
apps/api/src/common/guards/jwt-auth.guard.ts          احراز هویت اختیاری روی مسیرهای عمومی
apps/api/src/common/guards/rate-limit.guard.ts        استفاده از RateLimitService
apps/api/src/reviews/reviews.service.ts               سهمیهٔ آپلود در دیتابیس
apps/api/src/cart/cart.service.ts                     shippingOptions + گرد کردن جمع
apps/api/src/checkout/checkout.service.ts             اکسپرس از تنظیمات + addressId
apps/web/src/app/checkout/page.tsx                    انتخاب آدرس، ذخیرهٔ آدرس، قیمت اکسپرس از API
apps/web/src/app/account/{page,forgot-password,reset-password,verify-email}
apps/web/src/lib/api.ts                               کش ۶۰ ثانیه‌ای کاتالوگ
apps/admin/src/app/orders/[id]/page.tsx               فرم بازپرداخت جدید
.github/workflows/ci.yml                              CI
apps/api/jest.config.js + ۳ فایل spec                   تست واحد
```

---

## ۸) اجرا در ویندوز (از صفر)

```powershell
git pull
corepack enable
pnpm install

# ۱) دیتابیس (ترمینال جدا، باز بگذار)
pnpm db:local

# ۲) schema تازه (ستون‌های بازپرداخت) + داده‌های نمونه
pnpm db:generate
pnpm --filter @ecom/db build
pnpm db:setup
pnpm db:seed

# ۳) سه سرور (هر کدام ترمینال جدا)
pnpm --filter @ecom/api dev
pnpm --filter @ecom/web dev
pnpm --filter @ecom/admin dev
```

- فروشگاه: <http://localhost:3000>
- پنل: <http://localhost:3001> — `admin@aghaci.local` / `Admin@12345`
- مشتری: `sara@example.com` / `Customer@123`
- API: <http://localhost:4000/api>

### آزمون دستی سریع

1. `/account` → «رمز عبور را فراموش کرده‌اید؟» → ایمیل `sara@example.com` → لینک بازیابی (در `uploads/mail` فایل `.eml` را باز کنید یا `devToken` پاسخ را مستقیم به `/account/reset-password?token=…` بدهید) → رمز جدید → ورود.
2. لاگین کنید، کالایی به سبد بگذارید، به `/checkout` بروید: آدرس پیش‌فرض از قبل انتخاب شده است. روش «ارسال اکسپرس» را انتخاب کنید؛ مبلغ ارسال ۱۴۹٬۰۰۰ (از تنظیمات) است، نه صفر.
3. پس از پرداخت (درگاه آزمایشی) در پنل به `/orders/<id>` بروید: بخش بازپرداخت → روش «دستگاه/درگاه» → مبلغی کمتر از کل → رکورد `PROCESSED` با کد `SBXRF…` می‌بینید. بقیهٔ مبلغ را با «دستی» + شمارهٔ واریز ثبت کنید؛ سفارش `REFUNDED` می‌شود، موجودی برمی‌گردد و ایمیل بازپرداخت در `uploads/mail` است.

### اگر اجرا نشد

| نشانه | راه‌حل |
| --- | --- |
| `column Refund.method does not exist` | `pnpm db:setup` را دوباره بزنید (اسکریپت ستون‌های جدید را همگام می‌کند) |
| ایمیل در `uploads/mail` نیست | مسیر نسبت به پوشهٔ اجرای API است؛ `NOTIFICATIONS_INTERVAL_MS=15000` و جدول `NotificationMessage` را چک کنید |
| «مبلغ بازپرداخت از مانده…» | جمع بازپرداخت‌های PROCESSED به سقف پرداخت رسیده است |
| دکمهٔ «درگاه» در پنل غیرفعال است | `payment.gateway` روی ZARINPAL است و زرین‌پال API بازپرداخت ندارد → «دستی» |
| لاگین توکن خالی برمی‌گرداند | `.env` وجود ندارد یا بعد از ساختش API ری‌استارت نشده |
