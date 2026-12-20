# Thard Studio — Marketing Website & Custom CMS (v1.7.3)

Full-stack marketing website, app showcase, blog, and custom admin CMS for **Thard Studio**, built with React 19, TypeScript, Vite 8, Tailwind CSS v4, Express, Drizzle ORM, and PostgreSQL (with an automatic in-memory fallback when database credentials are not set).

---

## What's Done (Recent Highlights: v1.6.4 – v1.7.3)

- **Version 1.7.1 – 1.7.3 (Search, Seeding & Favicon Fixes)**
  - `robots.txt` now allows `/api/public/` while keeping `/api/` closed (default template, admin editor defaults, and automatic insertion for saved custom rules via `src/lib/robotsTxt.ts`).
  - Demo content (apps, blog posts, upcoming apps, sections/FAQ, pricing plans, media, contact messages, and demo user) is now seeded only on a brand-new install so deleted items stay deleted after server restarts.
  - Server-rendered pages and `index.html` now declare `/favicon.ico` icon links instead of inline `data:image/svg+xml` URIs; `/favicon.ico` serves uploaded logos directly (HTTP 200, traversal-safe fallback) and client loading no longer flashes the fallback SVG icon.
- **Global Reusable Categories & UX Polish**
  - Added shared `CategorySelect` dropdown backed by `/api/admin/categories` across Apps, Blog, and Blog Import so saved categories are reusable globally.
  - Added app-wide `ErrorBoundary`, lazy-loaded admin modules, live unread messages badge, drag-and-drop media uploads with search & validation, error/retry states (including `/changelog` and `/blog`), and two-step delete confirmations across Apps, Pages, Upcoming Apps, Media, Messages, and Users.
- **Version 1.7.0 & Performance**
  - Lazy-loaded `/admin` bundle so public visitors do not download CMS code.
  - Persisted the active admin tab in the URL (`?tab=`) and added the logged-in user's avatar to the admin sidebar.
  - Upgraded global search (`Ctrl+K` / `⌘K`) with keyboard navigation and automatic scroll-into-view.
- **App Detail Layout & Rich Formatting**
  - Moved the app category badge above the title on `/apps/:slug` and resized the title/subtitle stack to align with the app icon height (removed duplicate category pill below the divider).
  - Fixed `RichMarkdown` formatting for app "About" descriptions and Markdown text: preserves single line breaks (`<br />`), turns Unicode bullets (`•`, `●`, `▪`, `·`) into real `<ul>` lists, renders bold-only lines as heading-style blocks with extra top spacing, and groups consecutive numbered items (`1.` or `1)`, including spaces and non-breaking spaces) into a single `<ol start={first}>`.
  - Kept safe HTML detection (`looksLikeHtml` → `renderSafeHtmlToReact`) for privacy/legal pages and existing `PostBlocksView` rendering unchanged.
  - Added uncropped Google Play Store / `*.googleusercontent.com` media sizing (`sizedImageUrl`) for feature graphics, screenshots, and the lightbox.
- **Drag-and-Drop Screenshot Reordering**
  - Screenshots Gallery in **Admin → Apps Manager** now supports dragging screenshots directly to reorder them (e.g., move slot 3 to 1), with position badges, drop-target highlighting, a grip handle, and Left/Right arrow-key reordering.
- **Upcoming / Closed Testing App Linking**
  - Upcoming / Closed Testing entries can now link directly to any app from **Apps Manager** (including hidden apps) to autofill metadata and re-sync with one click.
- **Blog, Authors & Admin Workflows**
  - Added author icon/avatar management in **Admin → Users & Roles** synced to posts, plus a per-post **Show Author** toggle (hidden by default).
  - Added post search, status filtering (`all` / `published` / `draft` / `scheduled`), one-click duplicate-to-draft, and two-step delete confirmations in **Blog** and **Users & Roles**.
- **Hero Floating Card Selector**
  - **Admin → Hero & Offer Bar** lets you pick any app for the hero floating card (with custom text override and automatic fallback to manual text if hidden or deleted).
- **Email Notifications & Responsive Polish**
  - Fixed Resend provider status reporting (`providerConfigured`), surfaced trimmed Resend error messages, and added **Send test email** feedback.
  - Audited responsive layouts from 320px to 1280px across public pages, modals, rich content, lightboxes, and `/admin` modules.
- **Bug, Leak & Security Fixes**
  - Audited server and frontend code for resource leaks, unbounded caches, timer cleanup, and security gaps (rate limiter expiry/cap, mock log caps, visit-tracking FIFO cap, strict external URL validation, CRLF header hygiene, orphan upload cleanup, DB-first media deletion, CSV formula escaping, and self-delete/self-demotion protection).

---

## Features

### Public Website
- **Home Page (`/`)**: Hero section with selectable floating app card, offer bar with countdown, apps showcase, how we work, services, FAQ, pricing plans, upcoming / closed testing apps with beta waitlist, latest blog posts, and contact form.
- **Apps Catalog (`/apps`)**: Category filter strip plus upcoming / closed testing section with independent visibility toggles for Home vs `/apps` waitlists.
- **App Detail (`/apps/:slug`)**: Category above title aligned with icon height, store download buttons (Google Play, App Store, Softonic, APKPure, Aptoide, Uptodown, etc.) with click tracking, uncropped screenshot strip & lightbox, promo/feature graphics, video embeds, formatted "About" description, release changelogs, and dedicated privacy policy / data deletion pages.
- **Blog (`/blog` & post detail)**: Supports both block-based post designs and Markdown/HTML articles, hidden SEO tags, search, and optional author attribution (hidden by default).
- **Site-Wide Tools**: Global search modal (`Ctrl+K` / `⌘K`), share controls, custom CMS pages, `/changelog`, `/privacy-policy`, and 404 page.
- **SEO & Discovery**: Server-side SEO meta tag & JSON-LD injection, plus dynamic `/robots.txt`, `/sitemap.xml`, `/app-ads.txt`, `/ads.txt`, and `/favicon.ico`.

### Admin Console (`/admin`)
- **Overview**: Quick summary of apps, posts, messages, and site activity.
- **Header & Footer / Visibility**: Manage navigation links, footer layout, and section visibility toggles.
- **Hero & Offer Bar**: Edit hero headline/CTAs, offer bar countdown, and select which app appears in the floating hero card.
- **Apps Manager**: Full CRUD, drag-and-drop & arrow-key screenshot ordering, download links, video/feature graphics, changelogs, and HTML/Markdown legal pages.
- **Upcoming Apps / Closed Testing**: Link & re-sync apps from Apps Manager (including hidden apps), configure Google Group & Play Store testing modal links, and toggle waitlist visibility independently for Home and `/apps`.
- **Blog / Posts & Post Import**: Visual block designer and Markdown/HTML editor, bulk import modal (TXT/CSV/HTML, etc.), search, status filter, duplicate draft, two-step delete, SEO tags, and per-post **Show Author** toggle.
- **Sections, Pricing & Custom Pages**: Edit How We Work, Services, FAQ, pricing tiers, global Privacy Policy, and custom CMS pages.
- **Media Library**: Upload PNG/JPEG/WEBP/GIF images up to 5MB with magic-byte checks, copy asset URLs, and safely delete assets.
- **Messages**: Read and manage contact form submissions.
- **Users & Roles**: Admin/Editor RBAC, author name and avatar upload/URL synced to posts, two-step delete, duplicate-email protection, and self-deletion/self-demotion safeguards.
- **Site Settings & Email Notifications**: Branding, contact info, Resend email provider status, contact/waitlist email alerts, and test email sender.
- **Growth, SEO & Statistics**: Beta waitlist management & formula-safe CSV export, 301/302 URL redirects with hit tracking, `robots.txt`/`app-ads.txt`/`ads.txt` editor, and analytics dashboard (non-admin visits, download clicks, and admin IP exclusion).

---

## How It Works

1. **Architecture**: Express (`server.ts`) serves both the `/api/*` backend routes and the built React SPA (or Vite middleware during development) on port `3000`.
2. **Database with Automatic Fallback**: Uses Drizzle ORM + PostgreSQL (`src/db/schema.ts`). If PostgreSQL environment variables are not configured, the server automatically falls back to an in-memory mock store so the app still runs cleanly for local previewing. On first request, `src/db/seed.ts` runs idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` upgrades and seeds initial content automatically.
3. **Authentication & Sessions**: `/admin` has no public signup. Login verifies `ADMIN_NAME` / user email, `scrypt`-hashed password, and the server-side `ADMIN_SECURITY_KEY` using timing-safe comparisons. Successful logins issue a 7-day HMAC-SHA256 signed Bearer token (`SESSION_SECRET`, or an ephemeral random key generated on server boot if unset).
4. **Rich Content Rendering**: `RichContent` inspects text with `looksLikeHtml`. HTML is parsed safely through `renderSafeHtmlToReact` (`src/lib/safeHtml.ts`, stripping unsafe tags/attributes and hardened CSS). Plain text and Markdown go through `RichMarkdown`, preserving single line breaks, Unicode bullets, bold-only headings, and continuous numbered lists. Blog posts created with the block designer render via `PostBlocksView`.
5. **Closed Testing Sync**: Selecting an app in **Upcoming Apps / Closed Testing** stores its `linkedAppId`, autofills the entry's fields from Apps Manager, and allows one-click re-sync whenever the source app changes.
6. **Screenshot Ordering**: Dragging a screenshot card (or pressing Left/Right arrow keys while focused) reorders the gallery array in place and persists the new sequence when saving the app.
7. **Media Uploads & Security**: Uploads validate file type and magic bytes, guard against path traversal, clean up orphan files if database insertion fails, and delete database records before removing files on disk.
8. **Analytics & Redirects**: Page views and download clicks are tracked with capped buffers (`trackVisit.ts` FIFO cap of 50; capped mock-mode logs) and SQL non-admin aggregation with cached admin IP exclusion. Configured 301/302 redirects resolve server-side with atomic hit counting.
9. **Email Notifications**: When `RESEND_API_KEY`, `NOTIFICATION_FROM_EMAIL`, and `NOTIFICATION_TO_EMAIL` are configured, contact form submissions and waitlist signups send emails via Resend with a 10-second timeout, CRLF header hygiene, and readable provider error reporting.

---

## Environment Variables

Configure these in your server `.env` (see `.env.example`) or platform Secrets:

- `SQL_HOST` — PostgreSQL host or Cloud SQL Unix socket path
- `SQL_USER` — PostgreSQL runtime user
- `SQL_PASSWORD` — PostgreSQL runtime password
- `SQL_DB_NAME` — PostgreSQL database name
- `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` — Admin credentials used by `drizzle-kit` for schema migrations
- `ADMIN_NAME` — Primary administrator login name
- `ADMIN_PASSWORD` — Primary administrator password
- `ADMIN_SECURITY_KEY` — Required server-side security key checked on every `/admin` login
- `SESSION_SECRET` *(optional)* — Stable HMAC signing secret for admin session tokens (recommended in production so sessions survive server restarts)
- `APP_URL` — Public application origin used for `/sitemap.xml`, `/robots.txt`, and canonical links
- `RESEND_API_KEY` *(optional)* — Resend API key for contact/waitlist email notifications
- `NOTIFICATION_FROM_EMAIL` *(optional)* — Verified sender email address for notifications
- `NOTIFICATION_TO_EMAIL` *(optional)* — Recipient email address for notifications
- `GEMINI_API_KEY` *(optional)* — Injected at runtime if AI features are enabled

---

## Database Setup & Migrations

1. Push the Drizzle schema to PostgreSQL:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts --force
   ```
2. Initial content (site settings, hero, offer bar, apps, how we work, services, FAQ, pricing plans, blog posts, media assets, and sample messages) and idempotent column upgrades run automatically on the first request.

---

## Admin Access (`/admin`)

- There is no public signup or public admin-creation page.
- Set `ADMIN_NAME`, `ADMIN_PASSWORD`, and `ADMIN_SECURITY_KEY` in `.env` (or Secrets), or create an admin directly on the server with:
  ```bash
  npx tsx scripts/create-admin.ts "<name>" "<email>" "<password>"
  ```
- Visit `/admin` and sign in with **Admin Name**, **Password**, and **Security Key**. Additional admins and editors can be managed in **Users & Roles**.

---

## Running, Checking & Deploying

- **Development**: `npm run dev` (Express + Vite middleware on port `3000`)
- **Type Check**: `npm run lint` (`tsc --noEmit`)
- **Production Build**: `npm run build` (`vite build`)
- **Production Start**: `npm run start` (`tsx server.ts`)
- **Clean Build Artifacts**: `npm run clean`
