# outcome-meter — Provable AI Billing

Stripe Make it Count · Bengaluru · **Usage-based track**: *every AI charge gets a record that proves the work happened.*

![node](https://img.shields.io/badge/node-%E2%89%A522.5-3c873a)
![stripe api](https://img.shields.io/badge/stripe%20api-2026--11--18.endive-635bff)
![tests](https://img.shields.io/badge/tests-23%20passing-1f6feb)
![licence](https://img.shields.io/badge/licence-MIT-000000)

**The pitch.** AI companies bill for work nobody can prove happened. When a customer says *we did not owe that*, the seller has logs, a spreadsheet and a support thread. Outcome Meter meters outcomes instead of tokens: every billable attempt becomes one record — what was asked, what the agent did, the rule that says it counts, what it cost, and a hash that proves nobody edited it afterwards. That record **is** the meter event, **is** the invoice line, and **is** the evidence a customer can open without an account.

## ▶ Just want to run it? → **`npm start`** (one command, no key, no database server)

## Screenshots

<table>
<tr>
<td width="50%" valign="top"><img src="assets/audit.png" alt="Audit: the door. 53 of 128 charges have no record behind them, $3,975 of $9,600."><br><b>Audit</b>: the door. 53 of 128 charges have no record behind them, $3,975 of $9,600.</td>
<td width="50%" valign="top"><img src="assets/invoice.png" alt="Invoice: every line expands to the records behind it."><br><b>Invoice</b>: every line expands to the records behind it.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="assets/evidence.png" alt="Evidence: one charge, fully explained, no account needed."><br><b>Evidence</b>: one charge, fully explained, no account needed.</td>
<td width="50%" valign="top"><img src="assets/verify.png" alt="Verify: the chain, block by block, green when intact."><br><b>Verify</b>: the chain, block by block, green when intact.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="assets/admin.png" alt="Team: the team console, coverage, disputes and the rule that decided."><br><b>Team</b>: the team console, coverage, disputes and the rule that decided.</td>
<td width="50%" valign="top"><img src="assets/stripe.png" alt="Stripe: what we send Stripe and what comes back."><br><b>Stripe</b>: what we send Stripe and what comes back.</td>
</tr>
</table>

## The problem, measured

| Fact | Number | Source |
|---|---|---|
| Revenue at risk from billing errors | 60% of organisations estimate **2% or more**; 33% say 5% or more | DigitalRoute, 631 leaders, fieldwork Apr–May 2026 |
| How errors are found | **29%** discover them through a customer dispute; only 17% have automated controls | same |
| Evidence on demand | **22%** can produce an invoice evidence pack within 24 hours | same |
| Manual load | 50% keep **4+ full-time staff** on usage-to-revenue remediation | same |

The counting layer is consolidating — Stripe bought Metronome (14 Jan 2026, reported ~$1B) and Adyen bought Orb ($335M, 11 Jun 2026). Neither can adjudicate whether the work was done, because both are parties to the charge. That gap is the product.

## How it works

```
run ──▶ rule ──▶ record ──▶ meter event ──▶ invoice line ──▶ evidence page
                     │                                            │
                     └──────────── hash chain ◀───────────────────┘
                                        │
                            dispute ──▶ uphold | credit ──▶ preview moves
```

1. **A piece of work runs.** The agent answers a ticket and calls tools; the run carries the ticket, the tool calls, the model and the token counts.
2. **The rule decides.** `rule_support_v1` returns `delivered` only when the run closed the ticket with a resolution code, did not escalate, and cited a knowledge-base article. Deterministic, versioned, stored with the verdict.
3. **The record is written.** Append-only, hash-chained, with the price frozen at decision time and a **counterfactual**: what would have flipped the verdict.
4. **The record becomes usage.** One Stripe meter event, keyed by the record id, so a retry or a double click can never bill twice.
5. **The invoice is Stripe's.** The preview is `POST /v1/invoices/create_preview`; every line expands to the records behind it.
6. **A disputed line is settled from the record.** Uphold with evidence, or credit the line with a Stripe credit note; the preview moves by exactly the line amount. The card-network version of the same argument submits the record as dispute evidence.

The chain is the trust mechanism: editing one record breaks verification at that exact index, and the page says so.

## Demo

The four-minute walkthrough, recorded from the fixture build: the recording goes here.

## What we use from Stripe

| Surface | Why |
|---|---|
| Billing meters + meter events | One billable unit; `identifier` = record id for idempotency |
| Metered prices (`recurring[usage_type]=metered`, `recurring[meter]`) | An outcome priced per unit, including sub-cent via `unit_amount_decimal` |
| Subscriptions + `billing_thresholds[amount_gte]` | A heavy month bills mid-cycle instead of at period end |
| Invoice preview, finalise, void | The customer sees Stripe's own maths; we never edit history |
| Credit notes | A disputed line is corrected the way an accountant expects |
| Disputes (`evidence[...]`, `submit=true`) | The packet that answers the card network is built from the record |
| Test clocks | End a month in ten seconds, deterministically |
| Webhooks, idempotency keys, error classes | Retry safety and legible failures |

Full inventory with exact parameters, doc URLs, build minutes and breakage risk: [`docs/PRD-and-tech-spec.md`](docs/PRD-and-tech-spec.md) §16.

## Run it locally

```bash
node --version          # needs 22.5+ for node:sqlite
npm start               # http://localhost:3000  (fixture mode: no key, no network)
npm run seed            # a demo business: 128 charges, 53 with nothing behind them
npm run verify          # recompute the hash chain
npm run tamper          # break one record on purpose, then verify again
npm test                # 23 tests: the six core plus the matrix suite
```

Live mode against a Stripe sandbox needs three variables and nothing else:

```bash
cp .env.example .env    # STRIPE_MODE=live, STRIPE_SECRET_KEY=rk_test_…, customer + subscription
```

Keys are read from the environment only, never committed, and never written to the database or a log line.

## Docs

- **[`docs/PRD-and-tech-spec.md`](docs/PRD-and-tech-spec.md)** — the PRD and tech spec: personas, phases, seven screens with final copy, the 95-row actor and edge-case matrix, data model, hash chain, API routes, Stripe inventory, error map, STRIDE, tests, deployment, open questions.
- **[`docs/DEMO.md`](docs/DEMO.md)** — the four-minute demo, beat by beat, with the words to say.
- **[`docs/MATRIX.md`](docs/MATRIX.md)** — the coverage matrix: which rows are proven by a test tonight, which are specified, which are blocked on a sandbox key.

## Repo layout

```
server.mjs            HTTP app: audit, runs, invoice, evidence, dispute, verify, matrix
lib/db.mjs            schema, append-only triggers, queries (SQLite local, Postgres in prod)
lib/chain.mjs         canonical JSON, record and event hashing, append, verify
lib/rule.mjs          rule_support_v1, versioned
lib/stripe.mjs        one adapter, two modes: fixture (no key) and live (sandbox)
lib/views.mjs         server-rendered HTML, no build step
scripts/              seed.mjs, verify.mjs, tamper.mjs, backfill.mjs
test/tests.mjs        the six core tests and the matrix suite
docs/                 PRD + tech spec, demo script, matrix
```

## How we work

- **The record is the product.** Screens are views of it; if a screen disagrees with the record, the screen is wrong.
- **Append-only, always.** No updates, no deletes; disputes and credits are chained events, and the state of a charge is the fold of its events.
- **We never sit between the customer and the charge.** Stripe keeps billing if this process is down.
- **Every number on screen says where it came from.** A figure without a source line does not ship.
- **Claims need evidence.** Every Stripe parameter in the docs was read in current documentation, with the URL and the date next to it.

> Licensed under [MIT](LICENSE). Sandbox only: no live payments, no production keys, test data throughout.
