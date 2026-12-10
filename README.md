# MELO Fashion — فروشگاه پوشاک

Monorepo for a production-oriented fashion e-commerce platform (storefront + admin + API) built for
the **MELO / ملو** brand.

## Brand assets
- Logo lockup (cream background): `apps/web/public/brand/melo-logo.png`
- Monogram used in the header, admin shell and login: `apps/web/public/brand/melo-mark.png`
- Favicon: `apps/web/src/app/icon.png` · share card: `apps/web/public/brand/melo-og.png`
- Admin app has its own copies under `apps/admin/public/brand/`
- Colours: brown `#5b3a29`, tan `#d3b498`, cream `#f7f1e8`; the Persian name is **ملو**, the Latin
  wordmark is **MELO** with the **FASHION** sub-line.

## Stack
- `apps/web`: Next.js App Router storefront (catalog, CMS renderer, cart/checkout, account/orders, reviews/wishlist hooks)
- `apps/admin`: Next.js App Router admin shell + CMS pages
- `apps/api`: NestJS REST API, Swagger, JWT+refresh, RBAC, audit, rate-limit guard
- `packages/db`: Prisma schema/client/seed (PostgreSQL)
- `packages/*`: shared types/validation/utils/ui/config
- `infra/docker-compose.yml`: PostgreSQL + MinIO (S3-compatible)

## Prerequisites
- Node.js >= 20
- pnpm >= 10
- Docker Desktop (for local Postgres/MinIO)

## Local setup
1. Copy `.env.example` to `.env` and adjust secrets/URLs if needed.
   `DATABASE_URL` defaults to the bundled Postgres (`pnpm db:start` to run it in the background, `pnpm db:stop`
   to shut it down, `pnpm db:status`/`pnpm db:wait` to inspect it; `pnpm db:local` runs the same server in the foreground, port 55432); the Docker alternative is
   commented out. `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` (default `admin@melo.local` /
   `Admin@12345`) are the credentials the seed creates for the admin panel.
2. Start infrastructure:
   ```powershell
   docker compose -f infra/docker-compose.yml up -d
   ```
3. Install dependencies:
   ```powershell
   pnpm install
   ```
4. Generate the Prisma client, create the schema and seed (DB must be up):
   ```powershell
   pnpm db:generate                     # WASM-based generator (no binaries.prisma.sh download)
   pnpm --filter @ecom/db build         # the API consumes @ecom/db types from dist/
   pnpm db:setup                        # DDL from schema.prisma + drift repair (idempotent)
   pnpm db:seed
   ```
   `pnpm db:reset` drops and recreates the public schema when you want a clean slate.
   No local Postgres? `pnpm db:local` starts a throwaway PostgreSQL 18 on port 55432.
5. Run apps:
   ```powershell
   pnpm dev
   ```

## URLs
- Storefront: http://localhost:3000
- Admin: http://localhost:3001
- API: http://localhost:4000/api
- Swagger: http://localhost:4000/api/docs
- MinIO console: http://localhost:9001
- Uploaded media files: `apps/api/uploads/` (served at `/uploads/...`, 8 MB limit, gitignored)

## Implemented sprint foundations (see `docs/`)
- Sprint 0 foundation; Sprint 1 auth/RBAC/core; Sprint 2 catalog; Sprint 3 variants/attributes/storefront catalog; Sprint 4 DB-backed CMS/Page Builder rendered by storefront; Sprint 5 templates/redirects; Sprint 6 cart/checkout/sandbox payment; Sprint 7 inventory/anti-oversell; Sprint 8 orders/returns/invoices; Sprint 9 pricing/promotions/discounts + CRM/marketing schema foundation; Sprint 10 CRM/reviews/wishlist/marketing read foundations; Sprint 11 auth hardening (lockout, email verification tokens, rate limiting) + marketing ops foundations. Sprint 12 premium storefront redesign + shipping rules; Sprint 13 admin workspace, visual page builder and store settings. Sprint 14 customer account panel: premium sidebar layout, order timeline, address book CRUD, wishlist, loyalty tiers, profile & password (see `docs/sprint-14.md`). Sprint 15 media library + image picker, users & roles, reports with CSV export and printable invoices (see `docs/sprint-15.md`). Sprint 16 storefront phase 2: faceted colour/size/brand filters, product compare (max 3), recently viewed rail and gift wrap + gift note through cart → checkout → order (see `docs/sprint-16.md`). Sprint 17 review photos (public upload + lightbox + admin thumbnails), SEO (sitemap/robots, Product & Organization JSON-LD, canonicals, OG card) and loading skeletons + dark mode (see `docs/sprint-17.md`). Sprint 18 real payment gateways (sandbox + Zarinpal REST with callbacks, idempotent verification and public result page), transactional email/SMS outbox with retries and admin queue, DB-backed rate limiting and structured JSON logging with request ids (see `docs/sprint-18.md`). Sprint 19 real refunds (gateway refund where supported, partial refunds, restock on full refund, honest manual fallback and refund notifications), saved addresses in checkout (order linked to the chosen address), forgot/reset password with real verification emails, plus the bug sweep: optional auth on public routes, express shipping priced from settings, DB-backed upload quota, rounded totals, catalog caching, unit tests and CI (see `docs/sprint-19.md`). (Auth lockout recovery and Persian login errors shipped as part of Sprint 13 hardening.)

Operational command reference (setup, DB, payments, notifications, logging, troubleshooting): `docs/commands.md`.
Brand guide (logo files, colours, where the brand is used, how to change it): `docs/branding.md`.

## Verification status
Every sprint is verified locally with `pnpm typecheck`, `pnpm build`, `pnpm --filter @ecom/api test` and a curl pass over the affected endpoints (see the verification log in each `docs/sprint-*.md`). CI (`.github/workflows/ci.yml`) runs the same typecheck, unit tests and production builds on every push and pull request. Environments that cannot reach the registry still need the manual setup steps; treat migrations, seed and the runtime smoke checks as required before production use.

## Troubleshooting
- **`[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: @prisma/client`** — harmless: `pnpm-workspace.yaml`
  declares `allowBuilds: {'@prisma/client': false, prisma: false}` on purpose. Prisma's postinstall would run
  `prisma generate` and download native engines from `binaries.prisma.sh`; this repo uses a Rust-free client
  generated by `pnpm db:generate` instead. Pull the latest `master` if the message still appears, then run
  `pnpm install && pnpm db:generate`.
- **`Account temporarily locked due to failed login attempts` (403)** — five wrong passwords lock an account
  (`AUTH_LOCKOUT_MAX_ATTEMPTS`, default 5) for `AUTH_LOCKOUT_MINUTES` (default 15). Clear it immediately:
  `pnpm user:unlock` (all accounts) or `pnpm user:unlock --email=admin@melo.local`. Wrong password?
  `pnpm user:passwd --email=admin@melo.local --password=Admin@12345` resets it, or `pnpm db:seed` re-applies
  `ADMIN_BOOTSTRAP_PASSWORD` and clears the lockout. Inspect accounts with `pnpm user:list`.
- **Payment / email / SMS configuration** — the sandbox gateway, file-based email transport and
  log-based SMS transport work with no external accounts; switch to Zarinpal / SMTP / Kavenegar from
  the admin panel or `.env`. Full command reference: `docs/commands.md`.
- **Hydration warning about `cz-shortcut-listen` on `<body>`** — a browser extension injects that attribute before
  React hydrates. Both layouts set `suppressHydrationWarning`; the message is harmless and disappears in incognito.
- **`22P05 ... has no equivalent in encoding "WIN1252"` while seeding** — the Postgres cluster was created with
  the Windows ANSI code page, so it cannot store Persian text. Run `pnpm db:reset` (the script recreates the
  database as UTF8 automatically) or `rm -rf packages/db/.pgdata && pnpm db:local:fresh` for a fresh UTF8 cluster.
  New clusters are always initialised with `--encoding=UTF8 --locale=C` and connections force `client_encoding=UTF8`.
- **`P2022` / `column Product.brand does not exist`** — the database predates the current `schema.prisma`.
  `pnpm db:setup` now detects missing columns and adds them (`ALTER TABLE ... ADD COLUMN`) without dropping data.
  After pulling schema changes run `pnpm db:generate && pnpm --filter @ecom/db build && pnpm db:setup`.
- **`Cannot find module './app.module'` from `apps/api/dist/main.js`** — stale incremental build on Windows.
  Delete `apps/api/dist` and `apps/api/tsconfig.tsbuildinfo`, then `pnpm --filter @ecom/api build`.
- **`ERR_PNPM_IGNORED_BUILDS: @embedded-postgres/windows-x64`** — pnpm blocks dependency postinstall scripts.
  Run `pnpm approve-builds` and allow the package (already listed in `pnpm-workspace.yaml`).
