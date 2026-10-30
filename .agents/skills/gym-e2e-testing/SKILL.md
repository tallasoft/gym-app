---
name: gym-e2e-testing
description: End-to-end testing guidelines and test scenarios for the gym application covering cashier operations, catalog checkout, voucher validation, and check-in workflows.
---

# Gym E2E Testing Guide

This skill defines end-to-end (E2E) testing patterns, test fixtures, and scenarios for the Gym Management App.

## Core Test Scenarios

### 1. Cashier & Shift Lifecycle (Caja)
- **Apertura de Caja**:
  1. Cashier logs in.
  2. Submits opening balance (monto inicial, e.g., S/ 100.00).
  3. Verify status changes to `ABIERTA` and current turn is active.
- **Registro de Venta**:
  1. Select products from inventory or create membership sale.
  2. Select payment method (Efectivo, Yape, Plin, Tarjeta).
  3. Verify stock decreases and payment is registered in current turn.
- **Cierre de Caja**:
  1. Cashier submits reported amounts per payment method.
  2. System compares expected vs actual and computes difference (`diferencia`).
  3. Verify status transitions to `CERRADA`.
- **Cierre Forzado (Admin)**:
  1. Admin triggers forced closure of an active shift.
  2. Requires admin PIN validation.
  3. 5 failed PIN attempts trigger temporary lockout.

---

### 2. Public Catalog & Membership Checkout
- **Valid Membership Purchase**:
  1. Visitor opens `/catalogo`.
  2. Selects plan and enters personal details (DNI, Nombre, Email, Teléfono).
  3. Uploads valid payment receipt (vertical mobile screenshot with banking keywords).
  4. Verify submission returns HTTP 200 with request ID.
- **Fraud Rejection Cases**:
  - **Horizontal image (ratio < 1.2)**: Must reject with "El comprobante debe ser una captura vertical de celular".
  - **Non-payment image (landscape, pet photo, random meme)**: OCR detects no banking keywords -> Reject with "La imagen no parece ser un comprobante válido".
  - **Duplicate voucher**: Same receipt uploaded twice -> Reject with "Este comprobante de pago ya ha sido registrado anteriormente".

---

### 3. Member Check-in (Asistencia)
- **DNI / Manual Check-in**:
  1. Operator enters member DNI on `/asistencia`.
  2. Verify active membership displays green badge and registers attendance log.
  3. Inactive/expired membership displays warning and denies entry.
- **Facial Recognition Check-in**:
  1. Webcam feed loads with face detection models.
  2. Match recognized face descriptor with enrolled member profile.
  3. Instant attendance confirmation toast and audio prompt.

---

## Test Execution Commands

```bash
# Typecheck validation
npm run typecheck

# Lint validation
npm run lint

# Build test
npm run build
```

## Fixture Data Best Practices
- When writing tests or mock data, always isolate tenant data using unique `gymId` prefixes (e.g. `test-gym-xyz`).
- Clean up test transactions in database after test runs to avoid skewing production or staging analytics.
