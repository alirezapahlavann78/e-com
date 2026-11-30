# برند MELO FASHION — راهنمای اعمال و تغییر

این فایل توضیح می‌دهد برند جدید («MELO / ملو») کجای پروژه نشسته و اگر بعداً خواستید عوضش کنید چه چیزهایی را باید هم‌زمان تغییر بدهید.

## هویت برند

| مورد | مقدار |
| --- | --- |
| نام فارسی | **ملو** (در متن‌های فارسی، ایمیل‌ها، سئو و پیام‌ها) |
| لوگوتایپ لاتین | **MELO** با زیرنویس **FASHION** |
| رنگ قهوه‌ای اصلی | `#5b3a29` |
| رنگ تان مکمل | `#d3b498` |
| پس‌زمینهٔ کرم لوگو | `#f7f1e8` (تقریباً همان `--background` سایت) |

## فایل‌های لوگو

```text
apps/web/public/brand/melo-logo.png     لوگوی کامل (مونوگرام + MELO + FASHION) روی زمینهٔ کرم
apps/web/public/brand/melo-mark.png     مونوگرام (هدر، پنل مدیریت، صفحهٔ ورود)
apps/web/public/brand/melo-og.png       کارت اشتراک‌گذاری ۱۲۰۰×۶۳۰
apps/web/src/app/icon.png               فاوآیکون ۵۱۲×۵۱۲ (جای icon.svg قبلی)
apps/admin/public/brand/…               همان دو فایل برای پنل مدیریت
```

فایل اصلی لوگو (۲۱۰۰×۱۵۰۰) در همین اسپرینت به این نسخه‌ها تبدیل شده است: برش مونوگرام، تبدیل
پس‌زمینهٔ سفید به کرم برند و ساخت فاوآیکون/کارت اجتماعی. اگر لوگوی جدیدی آمد، همین سه فایل را
بازسازی کنید؛ کد به مسیرها اشاره می‌کند و جای دیگری تصویر برند هاردکد نشده است.

## جای استفاده

| محل | فایل | چه چیزی نشان داده می‌شود |
| --- | --- | --- |
| هدر فروشگاه | `apps/web/src/components/header-client.tsx` | مونوگرام + لوگوتایپ متنی از CMS (`header.brand`) با تگ‌لاین |
| فوتر فروشگاه | `apps/web/src/components/site-chrome.tsx` | لوگوی کامل روی کارت کرم + نام برند |
| صورت‌حساب چاپی | `apps/admin/src/app/orders/[id]/invoice/page.tsx` | `MELO / FASHION` + نام فروشگاه از تنظیمات |
| پنل مدیریت | `apps/admin/src/components/admin-shell.tsx` | مونوگرام در نوار کنار |
| ورود پنل | `apps/admin/src/app/login/page.tsx` | مونوگرام + `MELO · ADMIN` |
| ایمیل‌ها | `apps/api/src/notifications/templates.ts` | هدر تیره با `MELO / FASHION` و امضای پایین |
| سئو | `apps/web/src/app/layout.tsx`, `opengraph-image.tsx`, `json-ld.tsx` | title/OG/Organization (نام «ملو»، alternateName «MELO») |
| داده اولیه | `packages/db/prisma/seed.ts` | برند محصولات، لوگوی CMS، نام فروشگاه و صفحات ثابت |

## چیزهایی که با تغییر برند عوض شدند

- تمام متن فارسی «آگاهی» به «ملو» و همهٔ `AGHACI`/`Aghaci` به `MELO`/`Melo` تبدیل شد (کد، سئو، ایمیل، فاکتور، مستندات).
- دامنهٔ ایمیل و ادمین پیش‌فرض: `admin@melo.local` / `no-reply@melo.local` (رمز نمونه همان `Admin@12345`).
- نام دیتابیس پیش‌فرض: `ecom_melo`؛ نام پکیج ریشه: `melo-fashion`؛ باکت S3 نمونه: `ecom-melo`.
- فاوآیکون از `icon.svg` به `icon.png` (خروجی لوگو) تغییر کرد.

> اگر روی نصب قبلی داده دارید و نمی‌خواهید دیتابیس را از دست بدهید، دو راه دارید:
> `ALTER DATABASE ecom_aghaci RENAME TO ecom_melo;` یا فقط `DATABASE_URL` قدیمی را در `.env` نگه دارید.
> بقیهٔ برند مستقل از دیتابیس است.

## بازبینی

```bash
pnpm typecheck && pnpm test && pnpm build
pnpm db:setup && pnpm db:seed     # اگر دیتابیس تازه است
```

سپس `/`، `/account`، `/login` پنل و یک ایمیل آزمایشی (`/account/forgot-password`) را ببینید:
مونوگرام در هدر، لوگوی کامل در فوتر، فاوآیکون در تب مرورگر و `MELO / FASHION` در ایمیل باید دیده شود.
