# Outcome Meter: PRD and Technical Specification

**Version** 1.0 · **Date** 12 December 2026 · **Status** ready to build · **Owner** Naman Goyal

This document is the single source of truth for what we build, why, and how. It reads top to bottom. Every section is written; where a decision is genuinely open it appears once, in section 22, Open questions, and nowhere else.

Every market figure carries a source and a date, in the text or in the sources appendix. Every Stripe parameter was checked against current documentation on 12 December 2026, with the documentation URL next to it. The current generally available Stripe API version is **2026-11-18.endive** (Stripe changelog, retrieved 12 Dec 2026).

---

# Part one: the PRD

## 1. Problem and the one line

**One line:** AI companies bill for work that nobody can prove happened, and Outcome Meter makes every charge provable.

**The problem.** A company that prices by usage or by outcome sends an invoice the customer cannot check. When the customer says "we did not owe that", the seller has no record of what was delivered, only logs and a support thread. The seller either credits to keep the account, losing revenue, or refuses and damages the relationship.

The pain is measured, not assumed:

| Fact | Number | Source, date |
|---|---|---|
| Revenue at risk from billing errors | 60% of organisations estimate 2% or more; 33% say 5% or more; 8% say 10% or more | DigitalRoute, The Year Customers Audited the Invoice, 631 leaders, fieldwork Apr–May 2026, published 13 Aug 2026 |
| How billing errors are discovered | 29% first find out through a customer dispute; only 17% catch it with automated controls | same |
| Evidence on demand | 22% can produce an invoice evidence pack within 24 hours | same |
| Manual load | 50% dedicate four or more full-time staff to usage-to-revenue remediation; 67% manually fix more than 5% of invoices | same |
| Disputes are routine | 80% see invoice disputes on 1% or more of their invoices; 70% report at least 1% revenue leakage | DigitalRoute, State of Monetization Infrastructure 2026, same programme |

**Who has it.** Companies billing for AI work with enterprise customers, where one disputed invoice runs into thousands of dollars and the buyer's procurement team asks for evidence. Not consumers, not seat-based SaaS without usage.

## 2. Users and personas

**The seller founder (S).** Twelve to eighty people, technical, still closes the biggest deals himself. On a Monday he is looking at last month's usage revenue and a message from his largest customer asking why the bill doubled. He has no finance team, so he has to answer it. He will try anything that takes four minutes and needs no sales call.

**The finance ops person (F).** Owns the close. On a Monday she is reconciling Stripe's payout against the revenue report, chasing three customers who questioned lines, and fixing invoices by hand before they go out. She cares that the number she reports is defensible. She is the person who lives in the product.

**The support person (P).** Answers the dispute email. On a Monday he has a thread, a screenshot of an invoice, and no way to see what the AI did. He escalates to engineering or credits the line to close the ticket. He needs one link that answers the question.

**The seller's engineer (E).** Built the metering. On a Monday she is asked why a customer was charged for 412 resolutions when they think it was 322, and she is querying logs with seven-day retention. She wants the charge to point at a durable record.

**The buyer's finance lead (B).** Receives the AI invoice. On a Monday she is deciding whether to pay a number she cannot verify, and her controller wants support before the payment run. She asks for evidence, and later buys the buyer-side product.

**The buyer's engineer (BE).** On the hook for the vendor's usage. On a Monday he reconciles the vendor's invoice against his own request logs. He trusts his logs, not the vendor's dashboard.

**The buyer with no account (BN).** Got an evidence link in an email or a PDF. No login, no relationship with us, wants to check one claim in under a minute. He is why verification must be public and account-free.

**Third parties (X): the auditor, the accountant, the judge.** Need to verify a record without trusting either party. The auditor samples charges, the accountant needs the paper trail, the judge wants to see it work in four minutes on their own data.

**Internal (I).** The operator, which is one person. On a Monday he is watching failed meter events, answering "the number is wrong" tickets, and checking the chain verifies.

**Stripe as an independent failure domain (ST).** Not a person, but it fails on its own schedule: 429s, lock timeouts, delayed aggregation, webhooks out of order. The product must stay correct and legible while Stripe misbehaves.

## 3. Jobs to be done, and what people use today

| Job | Today's workaround | What breaks |
|---|---|---|
| Prove what a charge was for | Screenshots, log queries with 7-day retention, a Notion doc per dispute | Evidence disappears before the dispute arrives |
| Answer a disputed line in under a day | Support thread, engineering escalation, or a goodwill credit | Credits leak 2–5% of revenue (DigitalRoute, 2026) |
| Close the month with defensible revenue | Spreadsheet reconciliation of payouts against an internal report | Manual fixes on more than 5% of invoices (DigitalRoute, 2026) |
| Verify a vendor's AI invoice (buyer) | Ask for a CSV, spot-check a sample, or just pay | Overpayment, and no leverage at renewal |
| Audit a charge without trusting the seller | Nothing exists | The buyer's only option is to leave |

## 4. Scope for v1, and non-goals

**In scope for v1.**
- A record per billable attempt, hash-chained, append-only, with a rule that decides delivered or not.
- One Stripe metered price and one meter per tenant, meter events keyed by the record id.
- Invoice preview as the customer-facing bill, every line linked to its record.
- A dispute flow that upholds with evidence or credits the line with a Stripe credit note.
- A read-only audit listing charges with no record behind them.
- Public verification of a record by anyone with a signed link.
- A dispute evidence packet assembled from the record and submitted to Stripe.

**Non-goals for v1.**
- We are not the system of record for money. Stripe is.
- No multi-tenant billing engine, no price catalogue management, no plan changes.
- No tax engine. We enable Stripe Tax and pass its numbers through.
- No payouts, no Connect in v1.
- No buyer-side invoice inbox until ten sellers pay.
- No mobile app, no SSO, no SOC 2 in year one.
- No custom outcome rules beyond the one support rule in v1.

## 5. The four phases

| Phase | What ships | What the user sees | Done means | Est. |
|---|---|---|---|---|
| **1. Record and evidence** | Rule engine v1, records table with append-only triggers, hash chain, verify endpoint, evidence page behind a signed link, one integration path (HTTP POST from the customer's app) | A run produces a record; the evidence page shows question, answer, tool calls, rule, verdict, counterfactual and hash; verify shows the chain intact | A record exists for every run; verify passes on clean data and fails at the exact index after a tamper; the evidence page 404s on a bad token | 2 weeks |
| **2. The audit** | Read-only Stripe connection with a restricted key, invoice scan, coverage report, audit screen, CSV export | This month's metered charges, coverage as a percentage, the dollars with no evidence, drill-down per line | On a sandbox account with 40+ charges the audit lists every metered line, marks it covered or not, and the totals match Stripe's invoice to the cent | 2 weeks |
| **3. Dispute and credit** | Dispute flow, uphold with evidence, credit via credit note, webhook loop, preview reconciliation, tie-out panel, dispute evidence submission | The customer questions a line; the merchant upholds or credits; the preview moves by exactly the line amount; the record carries the credit note id; a card dispute gets an evidence packet built from the record | A credit note on a finalised invoice moves the next preview by the exact amount; a duplicate webhook does not double-apply; a dispute submission flips `has_evidence` to true | 3 weeks |
| **4. Buyer side and public verification** | Public verification API, buyer-side invoice inbox, multi-vendor matching, read-only auditor seats | A finance team connects or uploads AI invoices and sees which charges carry evidence; an auditor verifies a record with no account | A third party with no relationship to either side verifies a record and gets the same verdict; the buyer inbox reconciles one vendor's invoice line by line | 6 weeks |

Phase 1 and 2 are what a hackathon demo shows. Phase 3 is what a paying customer needs. Phase 4 is the larger company.

## 6. Screens

Seven screens plus two utility pages. Each gives the purpose, what it shows, and the exact words for the empty, error and lagging states. Copy is final; do not paraphrase it in the build.

### 6.1 Audit (`/`)

Purpose: the door. Prove in one screen that the visitor has charges they cannot defend.
Shows: period selector, charges count, coverage percentage, dollars uncovered, and a table of uncovered lines with customer, amount, created date and a drill-down.

| State | Exact copy |
|---|---|
| Empty, nothing connected | "No Stripe account connected. The audit needs a restricted key with read access to invoices, customers and subscriptions." |
| Connected, no metered charges | "No metered charges in this period. Connect an account that has at least one finalised invoice with usage on it." |
| Connected, full coverage | "Every metered charge in this period has a record behind it. 41 of 41. Nothing to fix." |
| Connected, partial | "6 of 41 metered charges have no record behind them. That is 4.50 of 9.75 this period." |
| Key rejected | "Stripe rejected the key. Create a restricted key with read access to invoices, customers and subscriptions, then paste it again." |
| Key can write (failed the read-only probe) | "This key can create objects. Use a restricted key with read-only access; the audit will not run with a key that can change your account." |
| Stripe slow or rate limited | "Stripe is taking longer than usual. Showing the last complete scan from 17:52." |
| Partial scan (pagination stopped early) | "The scan read 840 of an estimated 1,200 charges before Stripe rate-limited us. The coverage figure is a lower bound." |

### 6.2 Runs (`/runs`)

Purpose: the live ledger of work, where the seller watches records being written.
Shows: records with ticket, verdict, rule, cost, charge, meter event id, hash prefix; one button, "Run a ticket", which posts with an idempotency key.

| State | Exact copy |
|---|---|
| Empty | "No runs yet. Press Run a ticket to write the first record." |
| Running | "Running ticket A-1042. Usually under three seconds." |
| Model slow | "The model is slow. Still waiting after 8 seconds; the record is written when it returns, and nothing is charged until then." |
| Model failed | "The run failed before a verdict. No record, no charge. Try again." |
| Meter event pending | "Record written. Stripe has not confirmed the meter event yet; usage can take up to two minutes to appear on the invoice." |
| Meter event rejected | "Stripe rejected the usage event: the payload value was not a whole number. The record is kept and marked unbilled." |
| Run cap reached | "This session has run 25 tickets, which is the demo limit. Start a new session to keep going." |
| Duplicate submit | "This run was already submitted. Showing the existing record instead of billing twice." |

### 6.3 Invoice (`/invoice`)

Purpose: the customer-facing bill, every line traceable.
Shows: period, resolutions, amount due, one line per meter, each expandable to its records, a preview banner, a credit line when one applies.

| State | Exact copy |
|---|---|
| Preview | "This is a preview. Nothing has been charged yet. The invoice is created on 1 January." |
| Lagging usage | "Usage from the last 3 resolutions is still settling at Stripe. The total may rise by up to 2.25." |
| No usage | "No usage this period. The invoice will be zero." |
| Credit applied | "A credit of 0.75 from a disputed resolution has been applied. Next invoice total: 9.00." |
| Preview failed | "Stripe did not return a preview. Showing the last successful preview from 18:02; the total may be out of date." |
| Finalised and paid | "This invoice was finalised on 1 January and paid. The PDF is the document of record." |

### 6.4 Evidence (`/evidence/:id`)

Purpose: the product. One charge, fully explained, readable by a customer with no account.
Shows: what was asked, what the agent did (tool calls), the rule and version, the verdict and its one-line reason, the counterfactual, cost and charge, the hash, and a "Verify this record" button.

| State | Exact copy |
|---|---|
| Delivered | "This run was billed. The agent closed the ticket with the resolution code resolved and cited a knowledge base article." |
| Not delivered | "This run was not billed. The agent escalated the ticket to a human instead of closing it, so the work was not delivered." |
| Excerpt purged | "The text of this run was deleted after 90 days under the retention rule. The hash and the verdict remain, and the customer's own system still holds the full transcript." |
| Bad or expired token | "This link is not valid or has expired. Ask the merchant to issue a new one." (HTTP 404, no record fields in the body) |
| Transcript fetch failed | "The full transcript could not be fetched from the customer's system. The hash and verdict above are still valid." |

### 6.5 Dispute (`/dispute/:id`)

Purpose: settle a questioned line in one place.
Shows: the customer's question, the line, the evidence, and two actions: uphold with evidence, or credit. The amount is never editable.

| State | Exact copy |
|---|---|
| Open | "Acme questions this line. The record shows a closed ticket with a resolution code. Uphold with evidence, or credit 0.75." |
| Upheld | "Upheld. The evidence page is now visible to the customer and the dispute is closed." |
| Credited | "Credit issued. The next invoice is 0.75 lower and the record now carries the credit note." |
| Credit failed, invoice not finalised | "Stripe did not accept the credit note because the invoice is not finalised. The invoice finalises on 1 January; the credit can be issued then, or now as a negative invoice item." |
| Already credited | "This line was already credited on 12 December. Nothing further was sent to Stripe." |
| Card dispute, no evidence yet | "The card network opened a dispute on this charge. The evidence packet is ready to submit: 4 documents, 1 statement." |
| Card dispute submitted | "Evidence submitted. Stripe shows the dispute as under review. The network decides in 60 to 90 days." |

### 6.6 Verify (`/verify`)

Purpose: proof that the record was not edited.
Shows: record count, chain status, the index of the first mismatch, last verified time.

| State | Exact copy |
|---|---|
| Pass | "13 records. Chain intact. Last verified 18:04." |
| Fail | "Record 7 of 13 does not match its hash. Everything before 7 verifies; everything after cannot be trusted until 7 is explained." |
| Empty | "No records to verify yet." |
| Long chain | "Verifying 10,000 records. This takes about 4 seconds and runs in the background; the page will update." |

### 6.7 Tie-out (`/tieout`, phase 3)

Purpose: prove the month ties to the money that landed.
Shows: records to invoice lines to settled amount, one row per currency, unexplained difference at the bottom.

| State | Exact copy |
|---|---|
| Balanced | "12,480.00 billed across 3 currencies. 12,480.00 settled. 0.00 unexplained." |
| One explained exception | "One exception: 0.75 charged on 3 December and credited on 5 December. Explained by credit note cn_1. Nothing else outstanding." |
| Unexplained difference | "0.75 has no explanation. This is a bug, not a customer problem. It is logged and the page will not show green until it is resolved." |

### 6.8 Matrix (`/matrix`) and Sources (`/sources`)

Utility pages. `/matrix` renders the section 7 table with a badge per row: **proven** (a test passes tonight), **specified** (behaviour defined, no test yet), or **blocked** (needs a Stripe key or an account we do not have). `/sources` lists every external figure with its URL and date, so a judge can check a number in one click.

## 7. Scenario and edge case matrix

Columns: actor, state or condition, what the user sees, what the system does, the test that proves it. Test ids refer to section 20. Rows marked *(blocked)* need a live Stripe sandbox key or an account we do not have; the behaviour is still defined.

### 7.1 Seller side

| ID | Actor | State | What the user sees | What the system does | Test |
|---|---|---|---|---|---|
| S-1 | Founder | First use, nothing connected | "No Stripe account connected. The audit needs a restricted key…" | Renders the audit empty state, no API calls | T-UI-01 |
| S-2 | Founder | Connected, no metered prices | "No metered charges in this period. Connect an account that has at least one finalised invoice with usage on it." | Lists zero charges, coverage n/a | T-UI-02 |
| S-3 | Founder | Connected with data | "53 of 128 metered charges have no record behind them. That is 3,975.00 of 9,600.00 this period." | Joins charges to records by id, sums uncovered | T-AUDIT-01 |
| S-4 | Founder | Partial scan due to rate limit | "The scan read 840 of an estimated 1,200 charges before Stripe rate-limited us. The coverage figure is a lower bound." | Stops pagination, marks result partial, retries with backoff | T-AUDIT-02 |
| S-5 | Founder | Stripe down | "Stripe is taking longer than usual. Showing the last complete scan from 17:52." | Serves cached scan with timestamp, 5s timeout | T-AUDIT-03 |
| S-6 | Founder | Recovery after failure | "Scan complete. 53 of 128 uncovered." | Re-runs scan, clears stale banner | T-AUDIT-04 |
| F-1 | Finance ops | First use, nothing connected | Same as S-1 plus "You can connect a read-only key; we never store it." | No writes, no storage of the key | T-KEY-01 |
| F-2 | Finance ops | Connected, month not closed | "This period is open. The invoice is a preview and will change until 1 January." | Shows preview, disables export | T-INV-01 |
| F-3 | Finance ops | Month closed with one exception | Tie-out: "One exception … Explained by credit note cn_1." | Derives exception from events, labels it | T-TIE-01 |
| F-4 | Finance ops | Unexplained difference | "0.75 has no explanation. This is a bug, not a customer problem." | Logs an incident, page not green | T-TIE-02 |
| F-5 | Finance ops | Export requested | "Export ready: 128 charges, 53 uncovered, CSV." | Streams CSV, no key material in it | T-AUDIT-05 |
| P-1 | Support | Opens a dispute | "Acme questions this line. The record shows a closed ticket…" | Loads record plus events for the dispute | T-DIS-01 |
| P-2 | Support | Upholds | "Upheld. The evidence page is now visible to the customer." | Appends `upheld` event, issues signed link | T-DIS-02 |
| P-3 | Support | Credits | "Credit issued. The next invoice is 0.75 lower." | Calls credit note, appends `credited` event | T-DIS-03 |
| P-4 | Support | Credits twice | "This line was already credited on 12 December." | Detects existing `credited` event, no API call | T-DIS-04 |
| P-5 | Support | Credit rejected (invoice not finalised) | "Stripe did not accept the credit note because the invoice is not finalised…" | Catches the error class, offers the invoice-item path | T-DIS-05 *(blocked)* |
| E-1 | Engineer | Asks what a charge means | Evidence page with rule id, version, inputs, tool calls, cost | Serves the record, no log query needed | T-EV-01 |
| E-2 | Engineer | Record has no meter event | "Record written. Stripe has not confirmed the meter event yet." | Shows pending state, retries with the same identifier | T-METER-02 |
| E-3 | Engineer | Meter event rejected | "Stripe rejected the usage event: the payload value was not a whole number." | Marks record unbilled, never retries a 400 | T-METER-03 |

### 7.2 Buyer side

| ID | Actor | State | What the user sees | What the system does | Test |
|---|---|---|---|---|---|
| B-1 | Buyer finance | Opens a questioned line | Evidence page with the verdict, the reason and the counterfactual | Serves from the record, no account needed | T-EV-02 |
| B-2 | Buyer finance | Line is not delivered | "This run was not billed. The agent escalated the ticket…" | Shows not_delivered, no charge fields | T-EV-03 |
| B-3 | Buyer finance | Link expired | "This link is not valid or has expired. Ask the merchant to issue a new one." | 404, no record fields | T-EV-04 |
| B-4 | Buyer finance | Buyer side not in v1 | "The buyer-side inbox opens when ten sellers are live." | Static page, no data | T-UI-03 |
| BE-1 | Buyer engineer | Wants to reconcile against own logs | The record's input hash and answer hash, plus the transcript pointer | Exposes hashes only, never the transcript | T-EV-05 |
| BE-2 | Buyer engineer | Transcript fetch fails | "The full transcript could not be fetched from the customer's system. The hash and verdict above are still valid." | Timeout 3s, keeps hash block | T-EV-06 |
| BN-1 | Buyer, no account | Opens a shared link | The full evidence page, read-only, no login prompt | Token check only | T-EV-07 |
| BN-2 | Buyer, no account | Opens a forwarded link after expiry | "This link is not valid or has expired." | 404, no data | T-EV-04 |
| BN-3 | Buyer, no account | Opens a tampered link | Same 404 | Timing-safe compare fails, logs attempt | T-EV-08 |

### 7.3 Third parties

| ID | Actor | State | What the user sees | What the system does | Test |
|---|---|---|---|---|---|
| X-1 | Auditor | Verifies a record | "Chain intact. 13 records. Record 7 of 13 verified." | Recomputes hashes, reports index | T-CHAIN-01 |
| X-2 | Auditor | Finds a mismatch | "Record 7 of 13 does not match its hash." | Reports the first bad index and stops claiming trust | T-CHAIN-02 |
| X-3 | Accountant | Needs the paper trail | CSV of records with hashes and credit notes | Export excludes excerpts after purge | T-AUDIT-05 |
| X-4 | Judge | Audits own Stripe account | "Connected. 128 charges, 53 uncovered, 3,975.00 at risk." | Read-only probe, then scan | T-KEY-02 *(blocked)* |
| X-5 | Judge | No usage charges on their account | "No metered charges in this period." plus a seeded demo link | Falls back to the seeded account | T-KEY-03 |

### 7.4 Internal

| ID | Actor | State | What the user sees | What the system does | Test |
|---|---|---|---|---|---|
| I-1 | Operator | Queue of failed meter events | Ops page: 3 pending, 1 rejected, oldest 4 minutes | Retries pending, lists rejected with reason | T-METER-04 |
| I-2 | Operator | Customer says the number is wrong | "Here is the record for that line, and here is the chain verification." | Opens the record, runs verify | T-CHAIN-01 |
| I-3 | Operator | Restore after bad deploy | "Database restored to 18:00. Chain verifies to record 412." | Verify after restore, refuse to serve if broken | T-CHAIN-03 |

### 7.5 Stripe as a failure domain

| ID | Actor | State | What the user sees | What the system does | Test |
|---|---|---|---|---|---|
| ST-1 | Stripe | 429 global rate limit | "Stripe is rate limiting us. Retrying in 2, 4, 8 seconds; nothing is lost." | Backoff with jitter, 3 tries, then queue | T-ERR-01 |
| ST-2 | Stripe | 429 lock timeout | Same as ST-1 | Retries, marks request idempotent | T-ERR-02 |
| ST-3 | Stripe | 500 / 502 / 503 | "Stripe had a server error. The record is kept; billing will retry." | Retry with idempotency key | T-ERR-03 |
| ST-4 | Stripe | Aggregation lagging | "Usage from the last 3 resolutions is still settling. The total may rise by up to 2.25." | Compares preview to local ledger, shows delta | T-INV-02 |
| ST-5 | Stripe | Webhook duplicate | No visible change | Dedupes by event id | T-WH-01 |
| ST-6 | Stripe | Webhook out of order | No visible change | State transitions guarded by current status | T-WH-02 |
| ST-7 | Stripe | Webhook signature invalid | No visible change | 400, logs source and event id, alerts above 5/hour | T-WH-03 |
| ST-8 | Stripe | Test clock still processing | "Closing the month. Stripe is generating the invoice; this usually takes under 10 seconds." | Polls until ready, 60s cap, then last known state | T-CLOCK-01 *(blocked)* |

### 7.6 Money edge cases

| ID | Condition | What the user sees | What the system does | Test |
|---|---|---|---|---|
| M-1 | Full refund after a credit | "This charge was credited and then refunded. The record shows both." | Appends both events, shows net zero | T-MONEY-01 |
| M-2 | Partial refund | "0.30 of 0.75 refunded." | Shows remaining charge, no second credit | T-MONEY-02 *(blocked)* |
| M-3 | Credit note on a finalised invoice | "Credit issued. Next invoice 0.75 lower." | Credit note with `credit_amount`, event appended | T-DIS-03 |
| M-4 | Credit note with automatic tax | "Credit issued. Tax reversed 0.09." | Passes through Stripe's tax reversal | T-TAX-01 *(blocked)* |
| M-5 | Multi-currency | "128 charges in USD, 3 in EUR. Totals shown per currency, never summed." | Per-currency aggregation, no cross-currency sum | T-MONEY-03 |
| M-6 | Rounding on a fractional unit price | "0.0075 per unit; 1,000 units = 7.50." | `unit_amount_decimal` as a string, integer quantities | T-MONEY-04 |
| M-7 | Negative balance after credits exceed usage | "Credit balance 2.25 carried to next period." | Shows carried balance, never a negative invoice | T-MONEY-05 |
| M-8 | Credit grant expires | "1,000 credits expired on 1 March." | Reports expiry from `expires_at`, does not resurrect | T-CREDIT-01 *(blocked)* |
| M-9 | Mid-cycle plan change with proration | "Proration 12.40 added for the upgrade on 14 January." | Shows the `proration_behavior` result, labels it | T-PROR-01 *(blocked)* |
| M-10 | Trial period | "Trial ends 20 January. Usage during the trial is recorded but not billed." | Records usage, no meter event during trial | T-TRIAL-01 |
| M-11 | Dunning after a failed payment | "Payment failed on 2 January. Retry scheduled; service continues for 7 days." | Reads invoice status, shows retry window | T-DUN-01 *(blocked)* |
| M-12 | Free tier | "First 100 resolutions free. 28 billable this period." | Counts free units first, bills the rest | T-FREE-01 |
| M-13 | Minimum charge below Stripe's floor | "This period totals 0.30, below Stripe's 0.50 minimum. It rolls into next month." | Holds the balance, no invoice attempted | T-MIN-01 |
| M-14 | Threshold invoice fires mid-cycle | "Accrued usage passed 500.00 on 18 January, so an invoice was created." | `billing_thresholds` on the subscription, reads the invoice | T-THRESH-01 *(blocked)* |

### 7.7 Data edge cases

| ID | Condition | What the user sees | What the system does | Test |
|---|---|---|---|---|
| D-1 | Late arriving usage | "This record arrived 3 days late and is included in January." | Uses `delivered_at` for the meter timestamp, within 35 days | T-METER-05 |
| D-2 | Duplicate meter event | "This usage was already recorded at Stripe." | Identifier is the record id; duplicate returns the original | T-METER-01 |
| D-3 | Out-of-order webhooks | No visible change | Status-guarded transitions | T-WH-02 |
| D-4 | Retried webhook | No visible change | Event id dedupe | T-WH-01 |
| D-5 | Backfill of 10,000 events | "Backfill complete: 10,000 events in 9 seconds." | Batch insert, chain in one transaction per 500 | T-SCALE-01 |
| D-6 | Usage above a cap | "Cap reached at 5,000 resolutions. Further usage is recorded but not billed." | Records, marks unbilled, notifies | T-CAP-01 |
| D-7 | Event for a cancelled customer | "Customer cancelled on 3 January. Usage after that is recorded and not billed." | Checks subscription status before billing | T-CANCEL-01 |
| D-8 | Deleted customer | "This customer was deleted in Stripe. The record is kept." | Keeps the record, marks orphaned | T-CANCEL-02 |
| D-9 | Zero usage period | "No usage this period. The invoice will be zero." | No invoice line, no charge | T-INV-03 |
| D-10 | One account is 80% of volume | "Acme: 1,024 of 1,280 charges." | Per-customer aggregation, no special case | T-SCALE-02 |

### 7.8 Dispute edge cases

| ID | Condition | What the user sees | What the system does | Test |
|---|---|---|---|---|
| DP-1 | Dispute won | "Won. 75.00 reinstated." | Reads dispute status, appends event | T-DP-01 *(blocked)* |
| DP-2 | Dispute lost | "Lost. 75.00 and a 15.00 fee charged." | Reads status, shows fee | T-DP-02 *(blocked)* |
| DP-3 | Under review | "Under review. The network decides in 60 to 90 days." | Shows `under_review`, no action | T-DP-03 |
| DP-4 | Evidence deadline missed | "The evidence deadline passed on 4 January. This dispute is lost by default." | Reads `evidence_details.due_by`, warns 48h before | T-DP-04 *(blocked)* |
| DP-5 | Chargeback after a credit | "This charge was already credited and is now disputed. Net is zero; do not refund twice." | Blocks a second credit, shows net | T-DP-05 |
| DP-6 | Fraud dispute | "Fraud dispute: the cardholder says they did not authorise this." | Labels the reason, suppresses the outcome packet | T-DP-06 *(blocked)* |
| DP-7 | Evidence submitted twice | "Evidence already submitted on 3 January." | `has_evidence` true, refuses resubmission | T-DP-07 |

### 7.9 Access edge cases

| ID | Condition | What the user sees | What the system does | Test |
|---|---|---|---|---|
| A-1 | Live key pasted | "This is a live key. Use a restricted test key, or continue with a read-only restricted live key." | Warns, requires confirmation | T-KEY-04 |
| A-2 | Test key pasted | "Test mode. Nothing here is real money." | Badge, proceeds | T-KEY-05 |
| A-3 | Restricted key with wrong scopes | "This key cannot read invoices. Add invoice read access." | 403 mapped to the missing scope | T-KEY-06 *(blocked)* |
| A-4 | Revoked key | "Stripe rejected the key. It may have been revoked." | 401 mapped, clears the key from memory | T-KEY-07 *(blocked)* |
| A-5 | Key for an account with no products | "No metered prices found on this account." | Empty state, no scan | T-KEY-08 |
| A-6 | Someone else's key | Same as A-3 | No tenant assumption; the scan is scoped to that key's account only | T-KEY-09 |
| A-7 | Expired session | "Your session expired. Start a new one." | 401 on writes, new session on GET | T-SESS-01 |
| A-8 | Link shared publicly | The page renders; the record is not secret once shared | Token expiry, noindex, view logged | T-EV-09 |
| A-9 | Link forwarded to a third party | Same as A-8 | Same | T-EV-09 |

### 7.10 Scale and limits

| ID | Condition | What the user sees | What the system does | Test |
|---|---|---|---|---|
| L-1 | Rate limited by Stripe | "Stripe is rate limiting us. Retrying…" | Backoff with jitter, 3 tries, then queue | T-ERR-01 |
| L-2 | Request timeout | "Stripe did not answer in 10 seconds. The record is kept." | 10s timeout, retry with idempotency key | T-ERR-04 |
| L-3 | Pagination beyond one page | "Read 2,400 charges across 24 pages." | `starting_after` loop until `has_more` is false | T-PAGE-01 |
| L-4 | Very large account | "This account has 240,000 charges. The scan runs in the background and takes about 6 minutes." | Background job, progress, partial results | T-PAGE-02 |
| L-5 | Clock advance still processing | "Closing the month. Stripe is generating the invoice…" | Poll `status` until `ready`, 60s cap | T-CLOCK-01 *(blocked)* |
| L-6 | 1,000 meter events per second | "Backfill of 10,000 events finished in 9 seconds." | Batch, idempotent identifiers | T-SCALE-01 |

### 7.11 Trust

| ID | Condition | What the user sees | What the system does | Test |
|---|---|---|---|---|
| T-1 | Record edited in the database | Verify: "Record 7 of 13 does not match its hash." | Recompute fails at index 7 | T-CHAIN-02 |
| T-2 | Hash mismatch from a bug | Same as T-1, plus an incident row | Refuses to mark the month clean | T-CHAIN-04 |
| T-3 | Record deleted | Verify: "Record 7 of 13 does not match its hash" (chain gap) | Detects `prev_hash` mismatch | T-CHAIN-05 |
| T-4 | Chain with a gap | "Chain gap before record 7." | Reports the gap index | T-CHAIN-06 |
| T-5 | Truncated table | Verify fails at the first missing record | Reports expected vs found count | T-CHAIN-07 |

## 8. Metrics and the kill line

**Working, by 31 January 2027:** five AI companies run the audit on their own Stripe account, and two say the report found a charge they could not defend.

**Kill line:** fewer than five audits in four weeks from the day the audit ships, or zero of those audits converting to a pilot. Kill the seller-only plan and move to the buyer side.

**Leading indicators, weekly:** audits started, audits completed, coverage percentage on first scan, disputes opened in-product, evidence pages viewed by someone with no account, time from dispute to resolution.

**Trailing:** metered revenue under management, credits issued as a share of metered revenue (should fall), support tickets per account.

## 9. Pricing and packaging

Priced against published competitor prices, not against a feeling. All retrieved 12 December 2026.

| Comparator | Published price | What it tells us |
|---|---|---|
| Stigg | Free Build tier; Pro $499/month with 10,000 managed entities and 25M usage events | An AI infrastructure vendor can charge $499 a month without a sales team |
| Lago | Scale from $12,000/year; 0.6–0.7% of processed billings; $20 per million events after the first 5M | The annual floor for a serious metering buyer is five figures |
| Chargebee | $0 + 0.80%, or $99 + 0.65% of invoiced volume, 100M usage events included | Revenue-share pricing is normal, and 4–5x our rate |
| Metronome, Orb, m3ter, Amberflo | No public price; sales-led | Above roughly $50k a year, so a self-serve $199 wedge is not competing with them |

| Plan | Price | Included | Why |
|---|---|---|---|
| Audit | Free | One account, unlimited scans, coverage report, CSV | The entry; one API read, one number that sells |
| Meter | $199/month | Up to $50k monthly metered revenue, 1M records/month, evidence pages, verify | Below Stigg's $499, far below Lago's floor |
| Meter+ | $499/month | Up to $250k monthly metered revenue, disputes and credits, tie-out, 3 seats | Matches Stigg Pro, which the market accepts |
| Scale | 0.15% of metered revenue, capped at $2,000/month | Above $250k monthly, SSO, audit export, extended retention | Chargebee takes 0.65–0.8%; we take a fifth and cap it |
| Buyer side (phase 4) | $99/month per 100 invoices, or $499/month unlimited | Invoice inbox, verification, auditor seats | The buyer's pain is per invoice |

**Unit economics at twenty accounts:** 20 × $300 average = $72k a year against roughly $50 a month of hosting (Vercel, Postgres, Stripe API at zero marginal cost at this volume) and about two hours of support per account per month. The real cost is the month-end support burst, not hosting.

## 10. Go to market: the first twenty accounts

**The entry is the audit, not the product.** Nobody buys a ledger. They accept a free read of their own invoices that tells them something they did not know.

| Step | What happens | Target |
|---|---|---|
| 1. Audit | Founder connects a restricted key, gets the coverage report by email | 25 audits in six weeks |
| 2. Call | Twenty minutes: walk the uncovered lines, agree whether they are a problem | 60% of audits take the call |
| 3. Pilot | Free 30 days, one customer, one price, evidence page live | 10 pilots |
| 4. Paid | $199 or $499 a month, card, self-serve | 6 paid by day 90 |
| 5. Repeat | Second account, second team, or the buyer-side inbox | 20 paid by month 9 |

**Where the first twenty come from.**
- **Indian AI SaaS selling abroad.** Reachable directly, already invoicing in USD, already arguing about charges, and the founder is the finance lead. The only list one person can work in week one.
- **Companies already metering on Stripe.** A Stripe App listing is the highest-intent channel: the app asks for the restricted key inside Stripe's own consent screen, and the audit runs on install.
- **Accountants and fractional CFOs.** They do the close monthly and see the disputes first. One accountant with ten AI clients beats a hundred cold emails. This is the partner channel, and the honest answer to "can one person sell this": not alone, but with five accountants, yes.
- **Public disputes.** When a founder posts about an AI bill they cannot explain, the pain is already proven.
- **The three buyer-side verifiers** (Bona, Floe, OutcomeClear) are partners in year one, not competitors: they verify for the buyer, we produce for the seller.

**Buyer-side expansion.** Every seller who adopts the record makes the buyer side cheaper to serve. Phase 4 is the same object read from the other end, sold to every company with an AI bill rather than every company that issues one. Do not build it before ten sellers pay, because the seller side creates the records the buyer side needs.

## 11. Risks

| Risk | Why it is real | What to do, and the kill condition |
|---|---|---|
| The market is small | Bottom-up: 9,880 organisations in Crunchbase's AI startups hub (retrieved 12 Dec 2026); assume one in three bills for usage and one in three of those has a finance function, so about 1,100 accounts. At $10k a year that is $11M; at $20k, $22M. At three times the cohort, roughly $100M | Move to the buyer side as soon as the seller side proves the record. Kill the seller-only plan below 25 audits in six weeks |
| The category is consolidating | Stripe completed the Metronome acquisition on 14 Jan 2026, reported at about $1B (Upstarts Media, 3 Dec 2025). Adyen agreed to buy Orb for $335M cash on 11 Jun 2026. Chargebee last raised at $1.4B in Apr 2021 | Do not compete on metering. Compete on neutrality and evidence a payment company cannot produce |
| Nobody has paid yet | No payer, no user, no conversation. Everything above is reasoning from surveys | Five conversations and one real audit this week. Kill if ten conversations produce nobody willing to connect a read-only key |
| The dispute numbers are partly vendor copy | The DigitalRoute survey is credible (631 leaders, published method). "1 in 10 outcome dollars disputed" (Floe) and "3.9% of claimed spend" (Bona) are site copy with no method | Quote only the survey. Replace with our own audit data at 25 audits |
| Outcome pricing may not arrive | If AI pricing settles on tokens, seats and credits, the outcome meter is a niche and Stripe's own meter wins | The record works for usage pricing too; ship both. Kill the outcome framing if fewer than a third of audits come from outcome-priced products |
| Operational load, solo | Month-end is the whole customer base at once, and every question is "this number does not tie out" | Never be the system of record. Fail closed and loudly. Cap year one at 20 accounts on purpose |
| Compliance gate | A finance buyer will ask for a DPA, a subprocessor list and eventually SOC 2 Type II, which is six to twelve months and real money | Stay with founder-signed small accounts that do not require procurement until the product pays for the audit |
| The open-source licence trap | The serious metering engines (Lago, Flexprice, Stigg's adjudication RFC) are AGPL-3.0 | Read for vocabulary, implement independently, depend on nothing AGPL |
| Stripe ships provenance | Stripe can add line-level metadata and evidence links to its own invoices cheaply | Our value is the neutral record both sides accept, and multi-processor. If Stripe ships equivalent evidence at our price, the seller-side wedge closes |

---

# Part two: the technical specification

## 12. Architecture

One Node process serves the app and the API, talking to Postgres in production and SQLite in the local demo, and to Stripe over HTTPS. There is no queue and no separate worker in v1: the only background work is retrying meter events, which runs in-process on a timer and is safe because every write is idempotent. This is deliberately boring. The hard part of this product is correctness of the record, not throughput, and a queue would add a second place for state to disagree.

**Components.**
- `server`: HTTP routes, sessions, rate limits, rendering. Node 22, no framework.
- `store`: the database layer. SQLite locally via `node:sqlite`, Postgres in production. Same schema, same queries.
- `chain`: canonical JSON, hashing, append and verify. Pure functions plus one insert.
- `rule`: the deterministic delivered/not-delivered decision, versioned.
- `stripe`: one adapter with two implementations, `fixture` (local fake, no key) and `live` (real API). Every screen calls the adapter, never Stripe directly.
- `views`: server-rendered HTML. No client framework, no build step.
- `scripts`: seed, verify, tamper, backfill.

**Why no framework and no build step.** The demo must run with one command on a machine that has Node and nothing else, and it must deploy to a free host without a build pipeline. A Next.js app costs an install, a build and a cold-start profile for a product whose whole value is a page that renders fast and correctly.

**The one rule about Stripe:** the product never sits between the customer and the charge. If our process is down, Stripe still bills. We are the record beside the money, not the money.

## 13. Data model

Two append-only tables plus three small state tables. SQLite types shown; the Postgres mapping is in the comment column.

### 13.1 `records`

| Column | Type | Null | Why it exists | Postgres type |
|---|---|---|---|---|
| id | TEXT PK | no | Identity and the meter event identifier | text |
| tenant_id | TEXT | no | Isolation | uuid |
| stripe_customer_id | TEXT | no | Join to Stripe | text |
| stripe_subscription_id | TEXT | yes | Needed for previews and credit notes | text |
| ticket_id | TEXT | no | What the customer recognises | text |
| input_hash | TEXT(64) | no | Proof of the input without storing it | char(64) |
| input_excerpt | TEXT(280) | yes | Human recognition on the evidence page | text |
| answer_hash | TEXT(64) | no | Proof the excerpt matches the full answer | char(64) |
| answer_excerpt | TEXT(280) | yes | Human recognition | text |
| tool_calls | TEXT (JSON) | no | The actions taken, read and written whole | jsonb |
| model | TEXT | yes | Cost attribution | text |
| tokens_in, tokens_out | INTEGER | no | Cost basis | int |
| cost_micros | INTEGER | no | Margin line | bigint |
| latency_ms | INTEGER | no | Slow-run signal | int |
| rule_id, rule_version | TEXT, INTEGER | no | Which rule decided, readable years later | text, int |
| verdict | TEXT | no | `delivered` or `not_delivered`, CHECK constraint | text + enum |
| verdict_reason | TEXT | no | One sentence a customer can read | text |
| counterfactual | TEXT | no | What would have flipped the verdict | text |
| decided_at | TEXT (ISO) | no | When the decision was made | timestamptz |
| delivered_at | INTEGER | no | Unix seconds, used as the meter event timestamp | bigint |
| price_unit_amount | INTEGER | no | Price frozen at decision time | int |
| currency | TEXT(3) | no | ISO code | char(3) |
| charge_micros | INTEGER | no | What this record is worth | bigint |
| meter_event_id | TEXT | yes | The Stripe object, once accepted | text |
| invoice_id, invoice_line_id | TEXT | yes | The bill it landed on | text |
| prev_hash, hash | TEXT(64) | no | The chain | char(64) |
| created_at | TEXT (ISO) | no | Insert time, differs from delivered_at on late events | timestamptz |

Indexes: `(tenant_id, created_at)`, `(stripe_customer_id, delivered_at)`, `(invoice_id)`, `(meter_event_id)`.

### 13.2 `events`

| Column | Type | Why |
|---|---|---|
| id | TEXT PK | Event identity |
| record_id | TEXT | The record it acts on |
| type | TEXT | `dispute_opened`, `upheld`, `credited`, `refunded`, `meter_event_confirmed`, `purge`, `viewed` |
| payload | TEXT (JSON) | Amounts, ids, actor notes |
| actor | TEXT | `system`, `merchant`, `customer`, `operator` |
| prev_hash, hash | TEXT(64) | Its own chain |
| created_at | TEXT | Time |

Index: `(record_id)`.

Disputes and credits are events, never updates. A record is immutable once written; the state of a charge is the fold of its events. That is why an update trigger costs nothing in flexibility.

### 13.3 State tables

| Table | Columns | Why |
|---|---|---|
| `idempotency` | key PK, record_id, created_at | One row per run request key, so a double click cannot bill twice |
| `fx_*` (fixture only) | meter events, credits, disputes, invoices, config | The local fake Stripe. Never present in production |
| `sessions` | id, created_at, runs, key_fingerprint | In-memory in v1, a table when we scale |

### 13.4 Append-only enforcement

```sql
REVOKE UPDATE, DELETE, TRUNCATE ON records FROM app_role;
GRANT INSERT, SELECT ON records TO app_role;
REVOKE UPDATE, DELETE, TRUNCATE ON events FROM app_role;
GRANT INSERT, SELECT ON events TO app_role;

CREATE OR REPLACE FUNCTION deny_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'append-only table'; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER records_no_update BEFORE UPDATE OR DELETE ON records
FOR EACH ROW EXECUTE FUNCTION deny_mutation();
CREATE TRIGGER events_no_update BEFORE UPDATE OR DELETE ON events
FOR EACH ROW EXECUTE FUNCTION deny_mutation();
```

SQLite equivalent, which is what runs locally:

```sql
CREATE TRIGGER records_no_update BEFORE UPDATE ON records
BEGIN SELECT RAISE(ABORT, 'records is append-only'); END;
CREATE TRIGGER records_no_delete BEFORE DELETE ON records
BEGIN SELECT RAISE(ABORT, 'records is append-only'); END;
```

The grant and the trigger stop the application. They do not stop the table owner, who can disable a trigger. That is exactly why the chain exists: it catches the owner.

### 13.5 What is hashed, what is not, and retention

Hashed: every column in `records` except `hash` itself, as canonical JSON (sorted keys, no whitespace) prefixed with `prev_hash`. For `events`: id, record_id, type, payload, actor, created_at, prev_hash.

Not hashed: the full transcript, which the customer keeps; the signing key; the evidence link tokens.

Retention: record rows and hashes 7 years. `input_excerpt` and `answer_excerpt` nulled at 90 days, with a `purge` event appended that lists the redacted record ids and the hash of what was removed, so the chain still verifies. Evidence tokens expire at 30 days. Audit scan output is deleted at 12 months.

## 14. The hash chain

**Appending a record.**

1. Read the last row's `hash`, or `GENESIS` (64 zeros) when the table is empty.
2. Build the body: every hashed field except `hash`, with `tool_calls` parsed from JSON into an array so the canonical form does not depend on string formatting.
3. `digest = sha256(prev_hash + "|" + canonicalJson(body))`.
4. Insert inside `BEGIN IMMEDIATE`, so two concurrent appends cannot read the same previous hash. On Postgres, the equivalent is a transaction with `SELECT … ORDER BY seq DESC LIMIT 1 FOR UPDATE`, or an advisory lock per tenant.

**Verifying.** Walk rows in insertion order, carrying `prev`. For each row: if `row.prev_hash !== prev`, the chain has a gap at this index, report `chain gap before record N`. Otherwise recompute the digest; if it differs, report `record N does not match its hash`. Stop at the first failure, because everything after it is untrustworthy. The verifier returns `{records, events, intact, first_bad_id, first_bad_index, broken}`.

**What a mismatch means.** One of three things: a row was edited, a row was deleted (which shows up as a gap, not a mismatch), or the hashing code changed without a migration. All three are incidents. The product refuses to show a month as clean while the chain is broken, and the incident is recorded as an event so the failure itself is auditable.

**What the chain does not prove.** It does not prove the record was true when written, only that it has not changed since. Truth comes from the rule and the inputs. Say that plainly to a judge rather than overselling.

## 15. API routes

All responses are HTML except the `/api/*` routes, which return JSON. Writes require a session cookie (`om_sid`, HttpOnly, SameSite=Lax, 256-bit random) and a per-session run cap.

| Method | Path | Auth | Request | Response | Idempotency |
|---|---|---|---|---|---|
| GET | `/` | none | query: `period` | Audit page | n/a |
| GET | `/runs` | none | none | Runs page | n/a |
| GET | `/invoice` | none | none | Invoice page | n/a |
| GET | `/evidence/:id` | signed token | query: `t`, `e` | Evidence page or 404 | n/a |
| GET | `/dispute/:id` | none (demo), session in production | none | Dispute page | n/a |
| GET | `/verify` | none | none | Verify page | n/a |
| GET | `/matrix` | none | none | Matrix with coverage badges | n/a |
| GET | `/api/verify` | none | none | `{records, events, intact, first_bad_index, broken}` | n/a |
| POST | `/api/run` | session | JSON `{ticket_id, key}` | `{record_id, verdict, meter_event_id}` | Required: `key` is the client idempotency key; the record id is the Stripe identifier |
| POST | `/api/dispute` | session | JSON `{record_id, action: "uphold"\|"credit"}` | `{ok, credit_note_id?, preview_total}` | Natural: a second `credited` event is refused |
| POST | `/api/audit` | session | JSON `{key}` (restricted key) | `{charges, uncovered, dollars_uncovered}` | Safe to retry, read-only |
| POST | `/api/dispute-evidence` | session | JSON `{record_id, dispute_id}` | `{status, has_evidence}` | Refuses when `has_evidence` is already true |
| POST | `/api/webhook` | Stripe signature | raw body | 200 or 400 | Dedupe by event id |

**Idempotency rules.** Every write that can be retried carries a key. `/api/run` uses the client key for the request and the record id for the Stripe meter event, so a retry at either layer cannot double-bill. `/api/dispute` is idempotent by state, not by key: crediting twice is refused because the record already has a `credited` event. `/api/audit` is read-only and safe to repeat.

## 16. The Stripe integration inventory

Every parameter below was read in current Stripe documentation or in Stripe's own sample code on 12 December 2026. Minutes are my build estimates for one experienced developer, not measurements.

| Surface | Exact objects and parameters | Doc URL | What it buys us | What the judge sees | Min | Demo or product | Risk of breaking live |
|---|---|---|---|---|---|---|---|
| Billing meter | `POST /v1/billing/meters` with `display_name`, `event_name`, `default_aggregation[formula]`, `customer_mapping[type]`, `customer_mapping[event_payload_key]`, `value_settings[event_payload_key]` | docs.stripe.com/api/billing/meter/create | Defines one billable unit for the account | The meter behind every charge | 20 | Both | Low |
| Meter events | `POST /v1/billing/meter_events` with `event_name`, `identifier`, `timestamp`, `payload[stripe_customer_id]`, `payload[value]`; value must be a whole number; identifier unique for at least 24h; timestamp within the past 35 days and at most 5 minutes ahead; 1,000 calls/second live, and API v2 meter event streams reach 10,000/second in live mode only | docs.stripe.com/api/billing/meter-event/create; docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api | Turns a record into billable usage, idempotently | The event id next to the record hash | 45 | Demo | Medium: aggregation is asynchronous |
| Prices | `POST /v1/prices` with `currency`, `product`, `unit_amount` or `unit_amount_decimal` (string, for sub-cent), `billing_scheme=per_unit\|tiered`, `tiers`, `tiers_mode=graduated\|volume`, `transform_quantity`, and `recurring[interval]`, `recurring[usage_type]=metered`, `recurring[meter]` | docs.stripe.com/api/prices/create; the `recurring.meter` shape is shown in Stripe's own sample, github.com/stripe-samples/subscription-use-cases (usage-based-subscriptions) | Expresses an outcome priced per unit, including fractional prices | The unit price on every line | 30 | Both | Low |
| Subscriptions | `POST /v1/subscriptions` with `customer`, `items[][price]`, `collection_method`, `trial_end` or `trial_period_days`, `proration_behavior` (`create_prorations`, `none`, `always_invoice`), `billing_thresholds[amount_gte]`, `automatic_tax[enabled]` | docs.stripe.com/api/subscriptions/create; docs.stripe.com/billing/subscriptions/prorations; docs.stripe.com/tax/subscriptions | Carries metered usage into an invoice, with trials and proration | A subscription that behaves like a real one | 60 | Both | Medium |
| Billing thresholds | `billing_thresholds[amount_gte]` on the subscription; minimum 50 currency units; threshold invoices do not include usage in the finalisation grace period | docs.stripe.com/billing/subscriptions/billing-cycle | Bills a heavy month mid-cycle instead of at period end | A second invoice appearing in the same month | 45 | Demo | Medium |
| Invoice preview | `POST /v1/invoices/create_preview` with `customer`, `subscription`, or `subscription_details[items][][price]` | docs.stripe.com/api/invoices/create_preview | The customer-facing bill without creating anything | The invoice page, from Stripe's own numbers | 30 | Demo | Low |
| Finalise and void | `POST /v1/invoices/{id}/finalize`; `POST /v1/invoices/{id}/void`, which cannot be undone and keeps a paper trail | docs.stripe.com/api/invoices/finalize; docs.stripe.com/api/invoices/void | Turns a draft into the document of record, or cancels it correctly | A finalised invoice with a number | 20 | Product | Low |
| Credit notes | `POST /v1/credit_notes` with `invoice`, `lines[][type]=custom_line_item\|invoice_line_item`, `lines[][quantity]`, `lines[][unit_amount]`, `credit_amount` or `refund_amount` or `out_of_band_amount`, `memo`, `reason` | docs.stripe.com/api/credit_notes/create | Corrects a disputed line without editing history | The preview dropping by exactly the line amount | 60 | Demo | Medium: needs a finalised invoice |
| Credit grants | `POST /v1/billing/credit_grants` with `customer`, `amount[monetary][currency]`, `amount[monetary][value]`, `applicability_config[scope][price_type]=metered`, `expires_at`; grants apply at invoice finalisation, after discounts and before tax | docs.stripe.com/api/billing/credit-grant/create; docs.stripe.com/billing/customer/balance | Prepaid credit that lands on the invoice | A prepaid balance the customer can see | 90 | Product | High: three distinct balance concepts |
| Automatic tax | `automatic_tax[enabled]=true`; check `automatic_tax.status`; listen for `invoice.finalization_failed`; the `customer_tax_location_invalid` error means the address cannot be validated | docs.stripe.com/tax/subscriptions | Correct tax on usage invoices and correct reversal on credit notes | Tax lines that reconcile | 60 | Product | High for cross-border |
| Test clocks | `POST /v1/test_helpers/test_clocks` with `frozen_time` and `name`; create the customer with `test_clock`; `POST /v1/test_helpers/test_clocks/{id}/advance` with `frozen_time`; poll until status is `ready`; an advance cannot exceed two billing intervals | docs.stripe.com/api/test_clocks/create; docs.stripe.com/api/test_clocks/advance | Closes a month deterministically on stage | The month ending in ten seconds | 45 | Demo | Medium: async |
| Dispute creation | Test card `4000000000000259` creates a dispute in the sandbox | docs.stripe.com/testing | A real card dispute to defend | A chargeback appearing against a charge we have a record for | 10 | Demo | Low |
| Dispute evidence | `POST /v1/disputes/{id}` with `evidence[access_activity_log]`, `evidence[customer_communication]`, `evidence[service_documentation]`, `evidence[refund_policy]`, `evidence[uncategorized_text]`, `evidence[duplicate_charge_id]`, `evidence[duplicate_charge_explanation]`, `evidence[duplicate_charge_documentation]`, and `submit=true`; combined text limit 150,000 characters. `POST /v1/disputes/{id}/close` accepts the dispute and marks it lost, irreversibly: never call it | docs.stripe.com/api/disputes/update; docs.stripe.com/api/disputes/close | The packet that answers the card network, built from the record | `has_evidence` flipping to true, status `under_review` | 90 | Demo | Medium |
| Webhooks | `Stripe-Signature` header verified against the raw body, default tolerance 5 minutes; retries for up to three days with exponential backoff in live mode, three times over a few hours in sandbox; no ordering guarantee; dedupe by event id | docs.stripe.com/webhooks | Keeps our view of invoice and dispute state current | The page updating itself after a payment | 60 | Product | Medium |
| Idempotency keys | `Idempotency-Key` header; v1 saves the status code and body of the first request; keys are removed after at least 24 hours; reusing a key with different parameters returns `idempotency_error` | docs.stripe.com/api/idempotent_requests | Retry safety on every write | Nothing: it is invisible, and that is the point | 30 | Both | Low |
| Rate limits | Global live 100 requests/second, sandbox 25; most endpoints 25/second; 429 responses carry `global-rate`, `endpoint-rate` or `resource-specific`; some 429s are lock timeouts and carry no rate-limit headers | docs.stripe.com/rate-limits | Backoff that does not melt on stage | A retry message instead of a hang | 30 | Both | Low |
| Pagination and expansion | `limit`, `starting_after`, `ending_before`, `has_more`, and `expand[]` | docs.stripe.com/api/pagination | Reading an account with thousands of charges | "Read 2,400 charges across 24 pages" | 30 | Product | Low |
| Error taxonomy | HTTP 402, 409, 429, 500 to 504; error types `api_error`, `card_error`, `idempotency_error`, `invalid_request_error` | docs.stripe.com/api/errors | Handling by class rather than by string | Every failure has a sentence | 30 | Both | Low |
| Connect | Destination charges with `application_fee_amount` and `transfer_data[destination]`; refunds reverse transfers; dispute liability sits with the platform | docs.stripe.com/connect/charges | Splitting a charge to a tool provider | Three parties on one charge | 120 | Skipped in v1 | High |
| Newer surfaces | API v2 meter events and meter event streams (10,000 events/second, live only); Smart Disputes (Stripe assembles evidence automatically); Adaptive Pricing (available to Indian businesses that accept international payments, with a 2–4% conversion fee inside the customer's price); Shared Payment Tokens and MPP (sellers in the US, Canada and select European countries only) | docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api; docs.stripe.com/api/disputes/update; docs.stripe.com/payments/currencies/localize-prices/adaptive-pricing; docs.stripe.com/agentic-commerce/concepts/shared-payment-tokens | Scale, dispute automation, local currency, machine payments | Mentioned, not demoed | 0 tonight | Product | n/a |

**Demo set (about 8.5 hours of build):** meter, meter events, price, subscription, thresholds, preview, credit notes, test clock, dispute creation, dispute evidence, idempotency, error handling.

**Product but not the demo:** finalise and void, credit grants, automatic tax, webhooks beyond the one handler, pagination at scale, the full error taxonomy.

**Deliberately skipped, with reasons:** Connect (a two-hour build and a liability model we do not need for the wedge); Shared Payment Tokens and MPP (sellers outside the US, Canada and select European countries cannot use them, so an Indian business cannot ship it); Adaptive Pricing in the demo (it changes the buyer's price, which muddies a four-minute story about one charge).

**One sentence per surface for the judge.**
- Meter: "One billable unit, defined once, so every charge means the same thing."
- Meter events: "Every charge is keyed by the record id, so a retry cannot bill twice."
- Prices: "An outcome can be priced at a fraction of a cent and still bill correctly."
- Subscriptions: "Trials, proration and thresholds all behave the way the finance team already expects."
- Thresholds: "A heavy month bills mid-cycle instead of surprising everyone on the first."
- Preview: "The customer sees Stripe's own maths, not ours."
- Finalise and void: "The document of record is Stripe's, and we never edit history."
- Credit notes: "A disputed line is corrected the way an accountant expects, not deleted."
- Credit grants: "Prepaid credit lands on the invoice at finalisation, which is the only moment it can."
- Automatic tax: "Tax is calculated and reversed by Stripe, and we show the reversal."
- Test clocks: "We can end a month in ten seconds and prove what the invoice would have been."
- Disputes: "When the card network asks, the packet that answers it already existed."
- Webhooks: "State arrives from Stripe, in any order, and we never double-apply it."
- Idempotency: "Every write is safe to retry, which is why the demo cannot double-bill."
- Rate limits: "When Stripe throttles us, the page says so instead of hanging."
- Errors: "Every failure has a sentence a finance person can act on."

## 17. The error map

| Condition | Class | What the user sees | What the system does | Retry |
|---|---|---|---|---|
| 429 global rate limit | transient | "Stripe is rate limiting us. Retrying in 2, 4, 8 seconds; nothing is lost." | Backoff with jitter, 3 attempts, then queue and a status line | Yes, same idempotency key |
| 429 lock timeout | transient | Same as above | Retry serially, never concurrently on the same object | Yes |
| 500, 502, 503, 504 | transient | "Stripe had a server error. The record is kept; billing will retry." | Retry with the same key | Yes |
| 400 invalid_request_error | permanent | "Stripe rejected the usage event: <reason>. The record is kept and marked unbilled." | Fix nothing automatically; log and alert | No |
| 402 card_error on the customer's payment | customer | "The customer's card failed. The invoice stays open and the retry schedule applies." | Read invoice status, surface the retry window | Stripe's schedule |
| 409 idempotency_error | permanent | "This request was retried with different parameters." | Reject, log, never auto-retry | No |
| 401 on a pasted key | config | "Stripe rejected the key. It may have been revoked." | Clear the key from memory | No |
| 403 on a restricted key | config | "This key cannot read invoices. Add invoice read access." | Map to the missing scope, refuse the scan | No |
| Network timeout | transient | "Stripe did not answer in 10 seconds. The record is kept." | 10s timeout, retry with the same key | Yes |
| Meter event accepted, aggregation lagging | expected | "Usage from the last 3 resolutions is still settling." | Compare preview to ledger, show the delta | Poll, no retry of the write |
| Webhook duplicate | expected | No change | Dedupe by event id | n/a |
| Webhook out of order | expected | No change | Status-guarded transitions | n/a |
| Webhook signature invalid | security | No change | 400, log source and event id, alert above 5/hour | No |
| Clock advance pending | expected | "Closing the month. Stripe is generating the invoice…" | Poll until `ready`, 60s cap | Poll |
| Credit note on an unfinalised invoice | state | "Stripe did not accept the credit note because the invoice is not finalised…" | Offer the negative invoice item path | No |
| Model timeout | app | "The model did not answer in 20 seconds. No record, no charge." | Hard timeout, retry once on the same key | Yes, once |

## 18. Security

**Trust boundaries.** The browser (untrusted), our process (trusted, holds the session secret), the database (trusted, append-only for the app role), Stripe (trusted for money, untrusted as an input: every webhook is verified), the pasted Stripe key (untrusted input that becomes a credential for the length of one scan), and the evidence link (untrusted, holds a bearer token).

**Authorisation per route.**

| Route | Who may call it | Enforced by |
|---|---|---|
| `GET /`, `/runs`, `/invoice`, `/verify`, `/matrix` | anyone | none, read-only, no customer data beyond the demo tenant |
| `GET /evidence/:id` | anyone with a valid signed token | HMAC with expiry, timing-safe compare |
| `POST /api/run` | a session, up to 25 runs | session cookie plus counter |
| `POST /api/dispute` | a session | session cookie; amount derived server-side |
| `POST /api/audit` | a session | session cookie, `rk_` key only, read-only probe first |
| `POST /api/dispute-evidence` | a session | session cookie; refuses when evidence already submitted |
| `POST /api/webhook` | Stripe only | signature on the raw body |

**STRIDE.**

| Threat | Harm | Fix | Verified by |
|---|---|---|---|
| Spoofing | An unauthenticated caller bills the demo customer or issues a credit | Session cookie on every write route; amount from the record only | T-SESS-01, T-DIS-06 |
| Tampering | A record is edited after a customer saw it | Append-only grant and trigger, hash chain, tamper only via CLI | T-CHAIN-02 |
| Repudiation | A merchant denies a verdict was made | Rule id, version, decision time and inputs inside the hash | T-CHAIN-01 |
| Information disclosure | Customer conversations readable by anyone with a guessed or forwarded link | HMAC-signed links, 30-day expiry, timing-safe compare, `noindex`, 404 with no fields | T-EV-04, T-EV-08 |
| Denial of service / spend abuse | A loop of runs costs real model spend | 25 runs per session, per-tenant token budget, stub model behind a flag | T-SESS-02 |
| Elevation of privilege | A caller sets its own refund, or reads another tenant's record | Server-derived amounts, `tenant_id` from the session on every read | T-DIS-06, T-TEN-01 |
| Injection into the record | Ticket text carrying instructions changes a verdict or a charge | Verdicts come from deterministic tool calls; ticket text is stored with `untrusted: true` and never evaluated | T-INJ-01 |
| XSS in the evidence page | Stored script runs in a finance user's browser | Text rendering, escaping at the template, no raw HTML, length caps | T-XSS-01 |
| Secrets exposure | The public repo leaks a Stripe key | Restricted keys, `.env` gitignored, pre-commit grep for `sk_` and `rk_`, rotate after any push | T-SEC-01 |
| Forged webhooks | Fake invoice or credit events change state | Signature verification on the raw body, dedupe by event id | T-WH-03 |
| Key harvesting via the public audit | A stranger's revenue data exposed, or the product looks like a phishing tool | See section 19 | T-KEY-01 to T-KEY-09 |

## 19. Public audit key handling

This is the highest-risk surface in the product, because it asks a stranger to paste a credential into our page. The rules are not negotiable.

1. **Only restricted keys.** Accept keys starting `rk_live_` or `rk_test_`. Reject `sk_live_` and `sk_test_` outright with: "Use a restricted key with read-only access. Secret keys are refused." A restricted key is the only kind Stripe lets you scope to read-only.
2. **Prove it cannot write.** Before scanning, send one deliberately invalid create request (a customer with no name). A 403 permission error means the key is read-only and the scan proceeds. A 400 validation error means the key can write, so refuse it and say why. Nothing is created either way, because the payload is invalid by construction.
3. **Never store it.** The key lives in process memory, keyed by the session, with a 30-minute idle expiry, and is dropped on session end or on the first 401. It is never written to the database, a log line, an error message, a cookie or a queue.
4. **Never log bodies.** The HTTP client logs method, path, status and duration only. Invoice payloads are not logged, because they contain customer names and revenue.
5. **Scope the client.** A dedicated client that only issues GETs plus the single probe, with a 10-second timeout, a 25 requests/second ceiling and `starting_after` pagination.
6. **Isolate results.** A scan's output is visible only to the session that ran it, expires with the session, and is never emailed to an address typed into the page.
7. **Say what happens, on the page, before the paste.** "This key is held in memory for 30 minutes, used only to read invoices, and never stored. Revoke it in Stripe at any time."
8. **Make the safe path easy.** Test mode first, a `rk_test_` example, and a seeded demo account one click away for anyone who will not paste anything.

## 20. Tests

Stated so they can be written directly. Each names the regression it exists to catch. `T-` ids match the matrix in section 7.

**Core six, phase 1 and 2.**
- `T-RULE-01` The rule returns `delivered` for a closed ticket with a resolution code and no escalation, and `not_delivered` for an escalated one. Catches a rule change that starts billing escalations.
- `T-METER-01` Posting the same record twice produces one meter event and returns the original event id. Catches double billing on a retry or double click.
- `T-CHAIN-02` Verify passes on clean records and fails at index 7 after record 7 is edited. Catches a chain that cannot detect tampering.
- `T-DIS-03` A credit note of 0.75 on a finalised invoice moves the next preview from 9.75 to 9.00. Catches a credit that does not reach the invoice.
- `T-EV-04` The evidence page returns 404 with no record fields for a tampered token, an expired token, and a token for another tenant. Catches an IDOR.
- `T-SESS-01` `/api/run` without a session returns 401 and writes nothing. Catches an unauthenticated write.

**Matrix tests, by group.**
- UI and audit: `T-UI-01`, `T-UI-02`, `T-UI-03`, `T-AUDIT-01` (53 of 128, 3,975.00), `T-AUDIT-02` (partial scan), `T-AUDIT-03` (stale cache), `T-AUDIT-04` (recovery), `T-AUDIT-05` (CSV has no key material).
- Invoice and money: `T-INV-01`, `T-INV-02` (lagging usage delta), `T-INV-03` (zero usage), `T-MONEY-01` (refund after credit), `T-MONEY-03` (no cross-currency sum), `T-MONEY-04` (`unit_amount_decimal` rounding), `T-MONEY-05` (credit carried, never negative invoice), `T-TRIAL-01`, `T-FREE-01`, `T-MIN-01`.
- Disputes: `T-DIS-01`, `T-DIS-02`, `T-DIS-04` (double credit refused), `T-DIS-06` (amount cannot be set by the client), `T-DP-03`, `T-DP-05`, `T-DP-07`.
- Data: `T-METER-02` (pending), `T-METER-03` (rejected 400), `T-METER-05` (late event keeps its timestamp), `T-CAP-01`, `T-CANCEL-01`, `T-CANCEL-02`, `T-SCALE-01` (10,000 events), `T-SCALE-02`.
- Trust: `T-CHAIN-01`, `T-CHAIN-03`, `T-CHAIN-04`, `T-CHAIN-05`, `T-CHAIN-06`, `T-CHAIN-07`.
- Access: `T-KEY-01`, `T-KEY-03`, `T-KEY-04`, `T-KEY-05`, `T-KEY-08`, `T-KEY-09`, `T-EV-05`, `T-EV-06`, `T-EV-07`, `T-EV-09`, `T-SESS-02`.
- Security: `T-INJ-01`, `T-XSS-01`, `T-SEC-01`, `T-TEN-01`.
- Stripe failure: `T-ERR-01`, `T-ERR-02`, `T-ERR-03`, `T-ERR-04`, `T-WH-01`, `T-WH-02`, `T-WH-03`, `T-PAGE-01`, `T-PAGE-02`.

**Blocked on a live sandbox key:** `T-CLOCK-01`, `T-THRESH-01`, `T-CREDIT-01`, `T-TAX-01`, `T-PROR-01`, `T-DUN-01`, `T-KEY-02`, `T-KEY-06`, `T-KEY-07`, `T-MONEY-02`, `T-DIS-05`, `T-DP-01`, `T-DP-02`, `T-DP-04`, `T-DP-06`.

## 21. Deployment and environment

**Local.** `node server.mjs`, with `STRIPE_MODE=fixture`. No key, no network, no database server: SQLite writes `data.db`. `npm run seed` creates the demo business, `npm run verify` checks the chain, `npm run tamper` breaks it on purpose.

**Hosted.** Any free Node host with a persistent disk or an external Postgres: Render, Fly, Railway, or a small VPS. Vercel is the wrong host for SQLite because the filesystem is ephemeral; if we deploy there, the store moves to Postgres first. The schema is written to port without changes except the trigger syntax in section 13.4.

**Environment variables.**

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | no, default 3000 | HTTP port |
| `SESSION_SECRET` | yes | Signs session cookies and evidence links; 32 bytes minimum |
| `STRIPE_MODE` | yes | `fixture` or `live` |
| `STRIPE_SECRET_KEY` | live only | Sandbox key; never a live key in the demo |
| `STRIPE_CUSTOMER_ID`, `STRIPE_SUBSCRIPTION_ID` | live only | The demo customer and subscription |
| `STRIPE_UNIT_AMOUNT`, `STRIPE_CURRENCY` | fixture only | Price of one unit, in minor units |
| `STRIPE_WEBHOOK_SECRET` | live only | Signature verification |
| `DB_FILE` or `DATABASE_URL` | no | Storage location |

**What runs where.** Locally: everything, against the fixture. Hosted: everything, against a sandbox key. Nothing in v1 runs against live Stripe, by design; the Terms for the event require sandbox-only use and no live payments.

## 22. Open questions

1. **Does the buyer side ship in year one, or only after twenty sellers?** The plan says after ten paying sellers. If audits convert poorly on the seller side, the buyer side is the fallback and the trigger should be explicit rather than a feeling.
2. **Is the audit's claim defensible without our records?** On a stranger's account every charge is uncovered because they do not use us yet. The report has to say "no evidence you could hand a customer", not "your billing is wrong", and the copy for that distinction is not final.
3. **How long do we keep excerpts when a customer asks for 7-year evidence?** 90 days is our default; an enterprise will ask for the invoice period. The answer is a per-tenant retention setting, not a code change, but the default is undecided.
4. **What is the second rule?** One support rule ships in v1. The second vertical (document processing, or lead enrichment) changes the rule engine from one function to a registry with per-tenant rules, which is a real design step.
5. **Do we ever hold the transcript?** The current answer is no. If three customers refuse to build the fetch endpoint, that answer changes and the data liability with it.
6. **Who signs the DPA?** The first finance buyer will ask. One person can sign it, but the subprocessor list and the security questionnaire have to exist first, and they do not yet.

---

## Sources

| Source | URL | Date | Used for |
|---|---|---|---|
| DigitalRoute, The Year Customers Audited the Invoice | digitalroute.com/research/the-year-customers-audited-the-invoice/ | Published 13 Aug 2026; fieldwork Apr–May 2026 | Revenue at risk, disputes, evidence packs, FTE load |
| DigitalRoute, State of Monetization Infrastructure 2026 | digitalroute.com/research/state-of-monetization-infrastructure-2026/ | 2026 | Leakage, disputes, manual effort |
| Metronome, State of Usage-Based Pricing 2025 | metronome.com/state-of-usage-based-pricing-2025 | 2025 | Usage pricing adoption |
| Stripe, completes Metronome acquisition | stripe.com/newsroom/news/stripe-completes-metronome-acquisition | 14 Jan 2026 | Consolidation |
| Upstarts Media, Stripe paying $1B for Metronome | upstartsmedia.com/p/scoop-stripe-pays-1-billion-for-metronome | 3 Dec 2025 | Deal size |
| Adyen, to acquire Orb | adyen.com/press-and-media/jtrg4qd7j3p4rj | 11 Jun 2026 | Consolidation |
| Payments Dive, Adyen to buy Orb for $335M | paymentsdive.com/news/adyen-to-buy-orb-for-335m/822807/ | 12 Jun 2026 | Price |
| TechCrunch, Chargebee $1.4B | techcrunch.com/2021/04/20/chargebee-valued-at-1-4-billion-in-new-125-million-fundraise/ | 20 Apr 2021 | Last known valuation |
| Stigg pricing | stigg.io/pricing | Retrieved 12 Dec 2026 | $499 Pro |
| Lago pricing | getlago.com/pricing | Retrieved 12 Dec 2026 | $12,000/yr, 0.6–0.7% |
| Chargebee pricing | chargebee.com/pricing/ | Retrieved 12 Dec 2026 | 0.65–0.80% |
| Crunchbase AI startups hub | crunchbase.com/hub/artificial-intelligence-startups | Retrieved 12 Dec 2026 | 9,880 organisations |
| Stripe changelog | docs.stripe.com/changelog | Retrieved 12 Dec 2026 | API version 2026-11-18.endive |
| Stripe meters | docs.stripe.com/api/billing/meter/create | Retrieved 12 Dec 2026 | Meter parameters |
| Stripe meter events | docs.stripe.com/api/billing/meter-event/create | Retrieved 12 Dec 2026 | Event parameters, identifier, timestamp |
| Stripe usage recording | docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api | Retrieved 12 Dec 2026 | 1,000/s, v2 streams 10,000/s |
| Stripe prices | docs.stripe.com/api/prices/create; github.com/stripe-samples/subscription-use-cases | Retrieved 12 Dec 2026 | Price parameters, `recurring.meter` |
| Stripe subscriptions | docs.stripe.com/api/subscriptions/create | Retrieved 12 Dec 2026 | Subscription parameters |
| Stripe proration | docs.stripe.com/billing/subscriptions/prorations | Retrieved 12 Dec 2026 | `proration_behavior` |
| Stripe billing cycle and thresholds | docs.stripe.com/billing/subscriptions/billing-cycle | Retrieved 12 Dec 2026 | `billing_thresholds`, grace period |
| Stripe invoice preview | docs.stripe.com/api/invoices/create_preview | Retrieved 12 Dec 2026 | Preview call |
| Stripe finalize and void | docs.stripe.com/api/invoices/finalize; docs.stripe.com/api/invoices/void | Retrieved 12 Dec 2026 | Finalise, void |
| Stripe credit notes | docs.stripe.com/api/credit_notes/create | Retrieved 12 Dec 2026 | Credit note parameters |
| Stripe credit grants | docs.stripe.com/api/billing/credit-grant/create; docs.stripe.com/billing/customer/balance | Retrieved 12 Dec 2026 | Grant parameters, balance semantics |
| Stripe Tax for subscriptions | docs.stripe.com/tax/subscriptions | Retrieved 12 Dec 2026 | `automatic_tax[enabled]`, `invoice.finalization_failed` |
| Stripe test clocks | docs.stripe.com/api/test_clocks/create; docs.stripe.com/api/test_clocks/advance | Retrieved 12 Dec 2026 | Clock parameters, advance limits |
| Stripe testing cards | docs.stripe.com/testing | Retrieved 12 Dec 2026 | `4000000000000259` creates a dispute |
| Stripe disputes | docs.stripe.com/api/disputes/update; docs.stripe.com/api/disputes/close | Retrieved 12 Dec 2026 | Evidence fields, submit, close semantics |
| Stripe webhooks | docs.stripe.com/webhooks | Retrieved 12 Dec 2026 | Signature, retries, ordering, dedupe |
| Stripe idempotency | docs.stripe.com/api/idempotent_requests | Retrieved 12 Dec 2026 | Key behaviour, 24h |
| Stripe rate limits | docs.stripe.com/rate-limits | Retrieved 12 Dec 2026 | 100/s live, 25/s sandbox, 429 codes |
| Stripe pagination | docs.stripe.com/api/pagination | Retrieved 12 Dec 2026 | `starting_after`, `has_more` |
| Stripe errors | docs.stripe.com/api/errors | Retrieved 12 Dec 2026 | Types and statuses |
| Stripe Connect charges | docs.stripe.com/connect/charges | Retrieved 12 Dec 2026 | `application_fee_amount`, `transfer_data` |
| Stripe Adaptive Pricing | docs.stripe.com/payments/currencies/localize-prices/adaptive-pricing | Retrieved 12 Dec 2026 | India eligibility, 2–4% fee |
| Stripe shared payment tokens | docs.stripe.com/agentic-commerce/concepts/shared-payment-tokens | Retrieved 12 Dec 2026 | Country availability |
| Stripe India exports | docs.stripe.com/india-accept-international-payments | Retrieved 12 Dec 2026 | Export fields, 3DS, invite-only |
| Stripe UPI | docs.stripe.com/payments/upi | Retrieved 12 Dec 2026 | 1.00 INR minimum, 15,000 AutoPay cap, 24h notice |
| Stigg outcome-adjudication RFC | github.com/stiggio/outcome-adjudication | Created 28 Sep 2026 | Vocabulary only |
