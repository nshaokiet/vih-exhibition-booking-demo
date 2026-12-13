# Shared Database & Production Integration Plan — VIH Exhibition Booking System

This document outlines the migration path from the **v0.2.0 LocalStorage Demo Prototype** to a shared, production-ready backend for VIH – ĐHQG-HCM.

> **Important:** Do not enable production public registrations or connect real private delegation schedules until server-side authentication, authorization, atomic capacity checks, and real transactional email delivery are implemented and verified.

---

## 1. Service Abstraction Boundary (Ready in v0.2.0)

The frontend already isolates all domain and persistence responsibilities behind seven services exposed in `index.html`:

| Frontend Service | Prototype Implementation (v0.2.0) | Production Target |
|---|---|---|
| `StorageService` | Browser `LocalStorage` (`vih_ebs_v1_*`) | Authenticated HTTPS REST API client |
| `AuthenticationService` | Demo-only local login (`admin` / `123456`) | Server-side SSO (Google Workspace / VNU-HCM OIDC) + HTTP-only Secure cookies & RBAC |
| `CapacityService` | Client-side conservative computation | Authoritative server-side atomic capacity calculation |
| `BookingService` | Local array mutations | Transactional API endpoints (`POST /bookings`, `PATCH /bookings/:id/status`, etc.) |
| `CalendarService` | Local slot/holiday/timeline queries | Public availability endpoint (sanitized) + Admin calendar/staff endpoints |
| `ImportService` | Client-side XLSX/CSV parser + local commit | Authenticated server-side import pipeline with audit trail & idempotent upsert |
| `EmailService` | Simulated local outbox | Server-side SMTP relay / Google Workspace Mail / Amazon SES / Postmark |

---

## 2. Option A — Private Native Google Sheets + Google Apps Script (Low-Cost / Zero-Infra)

Suitable for rapid institutional rollout with USD 0 infrastructure cost inside an authorized Google Workspace domain:

1. **Private Data Store:** Convert/import the schedule into a **private native Google Sheets workbook** (restricted strictly to the service/script owner and authorized VIH staff—never shared publicly) with separate tabs: `Settings`, `Slots`, `Holidays`, `Bookings` (13 source columns + system fields), `Intervals` (1-to-many linked to `Bookings.id`), `StatusHistory`, `EmailLog`, and `ActivityLog`.
2. **Backend API (`Google Apps Script Web App`):**
   - Deploy as Web App executing as the owning institutional account, exposing JSON endpoints for public availability/booking creation and token/session-authenticated endpoints for admin operations.
   - **Atomic Capacity Locking:** Wrap all booking creations, approvals, visitor-count edits, and reschedules inside `LockService.getScriptLock().tryLock(15000)` to prevent race-condition overbooking when two visitors submit simultaneously.
   - **Public Data Isolation:** Public endpoints return ONLY sanitized slot availability (`date`, `startTime`, `endTime`, `remainingCapacity`, `status: available|limited|full|unavailable`) and NEVER return organization names, PIC, guides, notes, or private links.
   - **Email Delivery:** Trigger real bilingual notifications using `GmailApp.sendEmail()` / institutional SMTP with quota monitoring and delivery status logging in `EmailLog`.
3. **Authentication:** Use Google Identity Services (GIS) ID token verification inside Apps Script (`tokeninfo` + allowlisted `@vnuhcm.edu.vn` / VIH admin emails + role map) instead of client-side passwords.

---

## 3. Option B — Dedicated Shared Backend (Recommended for Long-Term Production)

For higher concurrency, strict SLA, and audit compliance:

- **Backend:** Node.js (Express/Fastify) or Python (FastAPI) behind HTTPS.
- **Database:** PostgreSQL with normalized tables (`time_slots`, `bookings`, `visit_intervals`, `booking_status_history`, `holidays`, `admin_users`, `email_outbox`, `audit_logs`).
- **Concurrency Control:** Use PostgreSQL transactions with `SELECT ... FOR UPDATE` on the target `time_slots` / date rows before inserting or updating bookings.
- **Security Controls:** Institutional OIDC/SAML SSO (or Argon2id password hashing), RBAC (`coordinator`, `staff_viewer`, `super_admin`), CSRF protection, rate limiting on public registration and status lookup endpoints, and strict server-side input validation.
- **Email:** Background worker queue sending via institutional SMTP/SES with SPF, DKIM, and DMARC configured.

---

## 4. Production Cutover Checklist

- [ ] Replace `StorageService` / `BookingService` calls with HTTPS API calls and remove `SeedService` synthetic data.
- [ ] Enforce server-side RBAC on all admin, staff-schedule, and import routes.
- [ ] Verify atomic overbooking prevention under concurrent load tests.
- [ ] Verify public endpoints never leak internal schedules or staff fields.
- [ ] Configure real SMTP/Workspace email templates and verify deliverability.
- [ ] Perform authorized one-time migration of existing Excel schedule into the private backend database with duplicate fingerprinting intact.
