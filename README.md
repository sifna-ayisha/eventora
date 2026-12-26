# MakeMyPass

Multi-tenant event operations and digital pass platform. This repository provides an MVP foundation: a Next.js admin interface, Express REST API, shared Zod contracts, and tenant-scoped MongoDB patterns.

## Requirements

- Node.js 20.9+
- MongoDB and Redis for API-backed features

## Setup

1. Copy `.env.example` to `.env` at the repository root and set a strong `JWT_SECRET`, MongoDB URI, and Redis URL.
2. Install dependencies with `npm install` from the repository root.
3. Run `npm run dev` for the web app, or `npm run dev:api` for the API.
4. Open `http://localhost:3000` (web) or `http://localhost:4000/health` (API).
5. Run `npm run typecheck` and `npm run build` before deployment.

The admin overview still uses illustrative sample data. Phase 2 adds public event pages at `/e/[eventSlug]`, customer signup/login and profile, atomic event registration, QR-backed tickets/PDFs, attendee check-in, and registration confirmation through Resend when `RESEND_API_KEY` and `EMAIL_FROM` are configured. Without a configured provider, registrations remain successful and the email notification is recorded as failed; configure Redis to enable queued retries. Customer sessions use an HttpOnly, SameSite=Lax cookie. Set `NEXT_PUBLIC_API_BASE_URL` when the API is hosted at a different origin; both API and web origins must use HTTPS in production.

Organization signup and customer event registration/check-in use MongoDB transactions. Use a replica set for development and production. Never deploy with example secrets; set `JWT_SECRET` and a separate `QR_ENCRYPTION_KEY` to strong random values. Email, S3-compatible storage, WhatsApp, SMS, and billing are not active unless explicitly configured. Automated API tests use an in-memory replica set and may need network access on first run to download the MongoDB test binary.

## Development login accounts

Run `npm run seed` with MongoDB running. This creates/updates:

- Super Admin: `admin@eventora.local` / `admin123` — `/admin/login`
- Organizer: `organizer@eventora.local` / `organizer123` — `/organizer/login`
- Client: `client@eventora.local` / `client123` — `/client/login`

These credentials are development defaults only. Override them with `SEED_*` environment variables and change/remove them before production. Email/password login is implemented. Google login is not active until `GOOGLE_CLIENT_ID` is configured and Google credential verification is enabled.

## Architecture

- `apps/web`: Next.js App Router, TypeScript, Tailwind UI; API access uses `fetch`.
- `apps/api`: Express, Mongoose, JWT/RBAC middleware, tenant-scoped event APIs, BullMQ queue foundation.
- `packages/shared`: reusable role, event, and validation contracts.

All organization-owned records must be scoped through the authenticated user's organization membership. The API intentionally ignores client-supplied tenant identifiers.
