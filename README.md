# Thard Studio — Marketing Website & Custom CMS

Full-stack marketing website and admin console for **Thard Studio** built with React, TypeScript, Tailwind CSS, Express, Drizzle ORM, and PostgreSQL.

## Environment Variables

Configure these variables in your server `.env` (or AI Studio Secrets):

- `SQL_HOST` — PostgreSQL host or Cloud SQL Unix socket path
- `SQL_USER` — PostgreSQL runtime user
- `SQL_PASSWORD` — PostgreSQL runtime password
- `SQL_DB_NAME` — PostgreSQL database name
- `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` — Admin credentials used by `drizzle-kit` for schema migrations
- `ADMIN_NAME` — Primary administrator login name
- `ADMIN_PASSWORD` — Primary administrator password
- `ADMIN_SECURITY_KEY` — Required server-side security key checked on every `/admin` login
- `APP_URL` — Public application origin used for `/sitemap.xml` and `/robots.txt`

## Database Migration & Seed Data

1. Push the Drizzle schema to PostgreSQL:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts --force
   ```
2. Initial Thard Studio content (site settings, hero, offer bar, 4 apps, how we work, services, FAQ, pricing plans, 4 blog posts, media assets, and sample messages) seeds automatically on the first request.

## Admin Access (`/admin`)

- There is no public signup or public admin-creation page.
- Set `ADMIN_NAME`, `ADMIN_PASSWORD`, and `ADMIN_SECURITY_KEY` in your server environment variables (or Secrets), or run `npx tsx scripts/create-admin.ts "<name>" "<email>" "<password>"` on the server while keeping `ADMIN_SECURITY_KEY` set in `.env`.
- Visit `/admin` and sign in with **Admin Name**, **Password**, and **Security Key**. Additional admins and editors can be added inside **Users & Roles**.

## Running & Deploying

- **Development**: `npm run dev` (Express + Vite middleware on port 3000)
- **Production Build**: `npm run build`
- **Production Start**: `npm run start`
