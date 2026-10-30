---
name: gym-security-audit
description: Audits security vulnerabilities in the gym application including multi-tenant isolation, public endpoints, payment receipt fraud, PIN brute-force, and session handling.
---

# Gym Security Audit Guide

This skill provides testing procedures, checklists, and code audit patterns to verify security in the Gym Management System.

## Audit Scope & Critical Vectors

When requested to run or inspect security audits, evaluate these 5 core vectors:

---

### 1. Multi-Tenant Isolation (`gymId`)
Every tenant must only access their own records.
- **Rule**: Direct Prisma queries without `gymId` or tenant filter must be flagged as critical security issues.
- **Check**:
  - `src/lib/prisma.ts`: Verify multi-tenant Prisma extension injects or checks `gymId`.
  - `src/server/`: Verify functions accepting `gymId` validate that the authenticated session owns that `gymId`.
  - Never allow client-provided `gymId` in request bodies without validating session ownership.

---

### 2. Voucher Anti-Fraud Verification (`verificar-comprobante.ts`)
Public receipt uploads must prevent forgery and replay attacks.
- **Aspect Ratio Filter**: Images with aspect ratio `< 1.2` (landscape / square non-mobile screenshots) must be rejected immediately.
- **OCR Keyword Match**: Text must contain verified banking tokens (e.g., `yape`, `plin`, `bcp`, `bbva`, `interbank`, `operacion`, `constancia`, `transferencia`).
- **dHash Duplicity**: Calculate perceptual difference hash and verify against `ComprobantePago` table to block duplicate voucher uploads across all tenants.
- **Files**:
  - `src/server/verificar-comprobante.ts`
  - `src/app/api/public/upload/route.ts`

---

### 3. Cashier & Admin PIN Brute-Force Protection
Administrative operations (such as forced box closing, discount overrides) require PIN protection.
- **Brute-Force Check**: Verify that `pinFails` map in `src/server/caja.ts` tracks IP/user attempts.
- **Lockout**: 5 failed attempts must lock out the user/IP for at least 15 minutes.
- **Constant-Time Comparison**: PIN comparisons or password hashes must use bcrypt or constant-time comparison to prevent timing attacks.

---

### 4. Public API Validation & Rate Limiting
Public endpoints (`src/app/api/public/*`) are accessible without session authentication.
- **Zod Schemas**: Strict input validation using Zod (`solicitud-schema.ts`). Stripping unexpected fields.
- **Upload Size Limits**: File uploads must enforce maximum file size (5MB) and mime-type whitelist (`image/jpeg`, `image/png`, `image/webp`).
- **Error Obfuscation**: Never return raw SQL or database stack traces in API response errors.

---

### 5. Session & Cookie Security
- **JWT / Cookies**: HttpOnly, Secure, SameSite=Lax/Strict.
- **Role Verification**: Admin vs Staff vs Cashier roles enforced at Server Action entry points.
- **HTTP Headers**: Enforce `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` in `next.config.ts`.

---

## Quick Audit Runbook

To execute a rapid security scan:
1. Search for unauthenticated Prisma queries:
   - Check queries in `src/actions/` that query models without tenant filters.
2. Verify public upload endpoint:
   - Confirm file size, mime-type, aspect ratio, and duplicate hash verification are active.
3. Check `.env` hygiene:
   - Confirm no production database credentials, secrets, or API tokens are checked into git.
