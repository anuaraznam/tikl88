# TiKL88 commerce backend (development)

This directory contains the first commerce schema and Edge Functions for the Royal Blue Edition.

## Included

- `migrations/202612200001_initial_commerce_schema.sql`: collections, garment types, products, configurable sizes/colours, variants, MYR shipping rates, member/guest orders, order snapshots, payment records, inventory ledger, RLS and checkout/reservation RPCs.
- `functions/create-checkout/index.ts`: validates member JWTs when supplied, validates customer/cart input, reads state shipping rates, and calls the transactional database function. Prices and stock are never accepted from the browser.
- `functions/release-expired-reservations/index.ts`: protected cleanup endpoint for expired 20-minute stock reservations.
- `config.toml`: guest-compatible function JWT configuration; authentication is checked in the checkout handler when a bearer token is present.

## Deliberate launch boundaries

- The migration seeds the Royal Blue collection in **draft** state and the Round-neck T-shirt, Polo shirt and Long-sleeve shirt garment types. It does not invent prices, sizes, SKUs, stock or shipping fees.
- Add actual size options, product records, priced variants, stock counts and state shipping rates only after supplier and fulfilment details are confirmed.
- The current checkout endpoint creates a pending order and reserves stock. It does **not** collect payment. A payment provider, signed webhook handler, payment reconciliation and refund flow must be implemented before accepting real payments.
- Guest access tokens are returned once and only their SHA-256 hash is stored. Do not log or expose the token. A guest order-status endpoint must verify this token before returning order data.
- Reservation cleanup must be scheduled by a trusted scheduler using `RESERVATION_CRON_SECRET`. Do not expose the cleanup RPC to browser clients.
- Configure `CHECKOUT_ALLOWED_ORIGIN` to the exact production/development site origin before deployment. If unset, the function sends a restrictive `null` origin rather than allowing every browser origin.

## Required Edge Function secrets

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose in browser code)
- `CHECKOUT_ALLOWED_ORIGIN`
- `RESERVATION_CRON_SECRET` (for the cleanup function)

## Before applying to Supabase

1. Inspect the existing project schema and migration history. This migration has not been run against the live project.
2. Review naming conflicts and any existing tables/triggers/policies.
3. Configure the confirmed size chart, product variants, stock and shipping rates.
4. Run the migration in a disposable/staging Supabase project first.
5. Test member and guest checkout, duplicate cart lines, concurrent last-unit checkout, reservation expiry, RLS and failure rollback.
6. Select a payment provider and implement its signature-verified webhook before switching any real checkout on.

## Important review item

The SQL function is intended to be invoked only by the Edge Function using the service role. Keep the service-role key exclusively in Edge Function secrets. Never grant browser roles direct write access to orders, payments, inventory or user roles.
