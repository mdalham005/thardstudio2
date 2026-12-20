# Changelog

## v1.6.4

### Fixed
- **Email notification status & test email**: Fixed `SiteSettingsModule` to read `providerConfigured` from `/api/admin/notifications/status` so the provider badge and **Send test email** button work properly when Resend is configured.
- **Resend error visibility**: Updated server email delivery to parse Resend error responses and surface the provider's trimmed `message` (up to 220 characters) in the returned reason.
- **Uncropped Play Store media**: Added `sizedImageUrl` helper in `src/lib/imageUrl.ts` so Google-hosted (`*.googleusercontent.com`) feature graphics and screenshots preserve their natural aspect ratio (`=w1920`, `=w1600`, `=h640`) and render uncropped in the preview strip and lightbox.
- **HTML rendering for legal & privacy pages**: Updated `RichContent` to detect safe HTML (`looksLikeHtml`) and render via `renderSafeHtmlToReact`, and updated admin app policy field labels accordingly.
- **Housekeeping**: Replaced the seeded demo admin email with `admin@example.com` and bumped version to `1.6.4`.

### Added
- **Hero Floating Card App Selector**: Added `floating_card_app_id` on `hero_settings` (with idempotent migration in `seed.ts` and validation in `server.ts`), an **App shown in floating card** selector in **Admin → Hero & Offer Bar**, and dynamic rendering in `HeroSection` showing the selected app's icon, name, typing text (`floatingCardText` override or `shortDescription`), and detail link—with automatic fallback to manual custom text if the selected app is hidden or deleted.

### Improved
- **Responsive Layout (320px – 1280px)**: Audited and fixed mobile/tablet layouts across public pages, search/waitlist modals, rich HTML/Markdown containers, image lightboxes, and `/admin` modules (`overflow-x: clip`, safe-area viewport insets, 16px mobile input font sizing, stacked `<360px`/`<380px` grids, and touch-friendly tap targets).
