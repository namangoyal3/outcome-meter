# Outcome Meter private Buyer staging

When no Stripe Test configuration is present, the dashboard uses only its
local ticket simulation and never reports an actual invoice amount. When
configured, an authenticated owner uses the same UI with signed short-lived
ticket state and a real Stripe Test draft tied to that ticket. The app has no
send, finalize, payment, subscription update, or production billing route.

Bind secret values only in the host's secure environment settings:
`DEMO_SESSION_SECRET` (at least 32 characters), restricted `STRIPE_TEST_KEY`
(read invoices/lines) and `STRIPE_TEST_DRAFT_KEY` (write test invoices/items).
Configure `STRIPE_TEST_CUSTOMER_ID` with a known synthetic Stripe customer,
`STRIPE_ACCOUNT_ID`, unique `OUTCOME_DEMO_SCOPE`, and
`STRIPE_DRAFT_TEST_ONLY=yes`. None of these values belong in the browser
bundle or in chat. The server permits only Stripe test key prefixes.

Staging tests: `node --test scripts/runtime.test.mjs`.

Buyer routes:
- `/buyer`: staging inbox, filter, demo entry, and links to original import and hold policy.
- `/buyer/invoice/INV-2026-11-NORTHWIND`: example billing review, with record links back to the original.
- `/buyer/refs`: browser-local reference changes for the Northwind example.
- `/buyer/ledger`: example vendor totals, excluding Stripe Test drafts.
- `/buyer/invoice/stripe-test-demo`: shared invoice layout with simulation and Stripe Test evidence.

This is owner-private staging, not a production data migration. Other invoices,
live imports, and the original evidence records remain in the public app.
