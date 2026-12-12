# Coverage matrix

Every row of the scenario and edge case matrix in the PRD, plus the rows the build added, with one badge per row: what a passing test covers tonight, what is defined and waiting, and what cannot be tested without a sandbox.

Badges, as the PRD defines them (section 6.8):

- **proven**: a test in the suite passes for this row.
- **specified**: the behaviour is defined, no passing test yet.
- **blocked**: needs a live Stripe sandbox key, or an account we do not have.

Test ids are the PRD's, section 20. Generated from `lib/matrix.mjs` and `test/coverage.json` by `npm run gen-matrix`; do not edit this page by hand.

| | Rows |
|---|---|
| proven | 43 |
| specified | 47 |
| blocked | 16 |
| **total** | **106** |

### 7.1 Seller side

| ID | Actor | State | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|---|
| S-1 | Founder | First use, nothing connected | "No Stripe account connected. The audit needs a restricted key…" | Renders the audit empty state, no API calls | T-UI-01 | proven |
| S-2 | Founder | Connected, no metered prices | "No metered charges in this period. Connect an account that has at least one finalised invoice with usage on it." | Lists zero charges, coverage n/a | T-UI-02 | specified |
| S-3 | Founder | Connected with data | "53 of 128 metered charges have no record behind them. That is 3,975.00 of 9,600.00 this period." | Joins charges to records by id, sums uncovered | T-AUDIT-01 | proven |
| S-4 | Founder | Partial scan due to rate limit | "The scan read 840 of an estimated 1,200 charges before Stripe rate-limited us. The coverage figure is a lower bound." | Stops pagination, marks result partial, retries with backoff | T-AUDIT-02 | specified |
| S-5 | Founder | Stripe down | "Stripe is taking longer than usual. Showing the last complete scan from 17:52." | Serves cached scan with timestamp, 5s timeout | T-AUDIT-03 | specified |
| S-6 | Founder | Recovery after failure | "Scan complete. 53 of 128 uncovered." | Re-runs scan, clears stale banner | T-AUDIT-04 | specified |
| F-1 | Finance ops | First use, nothing connected | Same as S-1 plus "You can connect a read-only key; we never store it." | No writes, no storage of the key | T-KEY-01 | proven |
| F-2 | Finance ops | Connected, month not closed | "This period is open. The invoice is a preview and will change until 1 January." | Shows preview, disables export | T-INV-01 | proven |
| F-3 | Finance ops | Month closed with one exception | Tie-out: "One exception … Explained by credit note cn_1." | Derives exception from events, labels it | T-TIE-01 | specified |
| F-4 | Finance ops | Unexplained difference | "0.75 has no explanation. This is a bug, not a customer problem." | Logs an incident, page not green | T-TIE-02 | specified |
| F-5 | Finance ops | Export requested | "Export ready: 128 charges, 53 uncovered, CSV." | Streams CSV, no key material in it | T-AUDIT-05 | specified |
| P-1 | Support | Opens a dispute | "Acme questions this line. The record shows a closed ticket…" | Loads record plus events for the dispute | T-DIS-01 | proven |
| P-2 | Support | Upholds | "Upheld. The evidence page is now visible to the customer." | Appends `upheld` event, issues signed link | T-DIS-02 | specified |
| P-3 | Support | Credits | "Credit issued. The next invoice is 0.75 lower." | Calls credit note, appends `credited` event | T-DIS-03 | proven |
| P-4 | Support | Credits twice | "This line was already credited on 12 December." | Detects existing `credited` event, no API call | T-DIS-04 | proven |
| P-5 | Support | Credit rejected (invoice not finalised) | "Stripe did not accept the credit note because the invoice is not finalised…" | Catches the error class, offers the invoice-item path | T-DIS-05 *(blocked)* | blocked |
| E-1 | Engineer | Asks what a charge means | Evidence page with rule id, version, inputs, tool calls, cost | Serves the record, no log query needed | T-EV-01 | proven |
| E-2 | Engineer | Record has no meter event | "Record written. Stripe has not confirmed the meter event yet." | Shows pending state, retries with the same identifier | T-METER-02 | specified |
| E-3 | Engineer | Meter event rejected | "Stripe rejected the usage event: the payload value was not a whole number." | Marks record unbilled, never retries a 400 | T-METER-03 | specified |

### 7.2 Buyer side

| ID | Actor | State | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|---|
| B-1 | Buyer finance | Opens a questioned line | Evidence page with the verdict, the reason and the counterfactual | Serves from the record, no account needed | T-EV-02 | specified |
| B-2 | Buyer finance | Line is not delivered | "This run was not billed. The agent escalated the ticket…" | Shows not_delivered, no charge fields | T-EV-03 | specified |
| B-3 | Buyer finance | Link expired | "This link is not valid or has expired. Ask the merchant to issue a new one." | 404, no record fields | T-EV-04 | proven |
| B-4 | Buyer finance | Buyer side not in v1 | "The buyer-side inbox opens when ten sellers are live." | Static page, no data | T-UI-03 | specified |
| BE-1 | Buyer engineer | Wants to reconcile against own logs | The record's input hash and answer hash, plus the transcript pointer | Exposes hashes only, never the transcript | T-EV-05 | proven |
| BE-2 | Buyer engineer | Transcript fetch fails | "The full transcript could not be fetched from the customer's system. The hash and verdict above are still valid." | Timeout 3s, keeps hash block | T-EV-06 | specified |
| BN-1 | Buyer, no account | Opens a shared link | The full evidence page, read-only, no login prompt | Token check only | T-EV-07 | specified |
| BN-2 | Buyer, no account | Opens a forwarded link after expiry | "This link is not valid or has expired." | 404, no data | T-EV-04 | proven |
| BN-3 | Buyer, no account | Opens a tampered link | Same 404 | Timing-safe compare fails, logs attempt | T-EV-08 | proven |

### 7.3 Third parties

| ID | Actor | State | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|---|
| X-1 | Auditor | Verifies a record | "Chain intact. 13 records. Record 7 of 13 verified." | Recomputes hashes, reports index | T-CHAIN-01 | proven |
| X-2 | Auditor | Finds a mismatch | "Record 7 of 13 does not match its hash." | Reports the first bad index and stops claiming trust | T-CHAIN-02 | proven |
| X-3 | Accountant | Needs the paper trail | CSV of records with hashes and credit notes | Export excludes excerpts after purge | T-AUDIT-05 | specified |
| X-4 | Judge | Audits own Stripe account | "Connected. 128 charges, 53 uncovered, 3,975.00 at risk." | Read-only probe, then scan | T-KEY-02 *(blocked)* | blocked |
| X-5 | Judge | No usage charges on their account | "No metered charges in this period." plus a seeded demo link | Falls back to the seeded account | T-KEY-03 | proven |

### 7.4 Internal

| ID | Actor | State | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|---|
| I-1 | Operator | Queue of failed meter events | Ops page: 3 pending, 1 rejected, oldest 4 minutes | Retries pending, lists rejected with reason | T-METER-04 | specified |
| I-2 | Operator | Customer says the number is wrong | "Here is the record for that line, and here is the chain verification." | Opens the record, runs verify | T-CHAIN-01 | proven |
| I-3 | Operator | Restore after bad deploy | "Database restored to 18:00. Chain verifies to record 412." | Verify after restore, refuse to serve if broken | T-CHAIN-03 | proven |

### 7.5 Stripe as a failure domain

| ID | Actor | State | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|---|
| ST-1 | Stripe | 429 global rate limit | "Stripe is rate limiting us. Retrying in 2, 4, 8 seconds; nothing is lost." | Backoff with jitter, 3 tries, then queue | T-ERR-01 | proven |
| ST-2 | Stripe | 429 lock timeout | Same as ST-1 | Retries, marks request idempotent | T-ERR-02 | proven |
| ST-3 | Stripe | 500 / 502 / 503 | "Stripe had a server error. The record is kept; billing will retry." | Retry with idempotency key | T-ERR-03 | specified |
| ST-4 | Stripe | Aggregation lagging | "Usage from the last 3 resolutions is still settling. The total may rise by up to 2.25." | Compares preview to local ledger, shows delta | T-INV-02 | specified |
| ST-5 | Stripe | Webhook duplicate | No visible change | Dedupes by event id | T-WH-01 | proven |
| ST-6 | Stripe | Webhook out of order | No visible change | State transitions guarded by current status | T-WH-02 | specified |
| ST-7 | Stripe | Webhook signature invalid | No visible change | 400, logs source and event id, alerts above 5/hour | T-WH-03 | specified |
| ST-8 | Stripe | Test clock still processing | "Closing the month. Stripe is generating the invoice; this usually takes under 10 seconds." | Polls until ready, 60s cap, then last known state | T-CLOCK-01 *(blocked)* | blocked |

### 7.6 Money edge cases

| ID | Condition | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|
| M-1 | Full refund after a credit | "This charge was credited and then refunded. The record shows both." | Appends both events, shows net zero | T-MONEY-01 | specified |
| M-2 | Partial refund | "0.30 of 0.75 refunded." | Shows remaining charge, no second credit | T-MONEY-02 *(blocked)* | blocked |
| M-3 | Credit note on a finalised invoice | "Credit issued. Next invoice 0.75 lower." | Credit note with `credit_amount`, event appended | T-DIS-03 | proven |
| M-4 | Credit note with automatic tax | "Credit issued. Tax reversed 0.09." | Passes through Stripe's tax reversal | T-TAX-01 *(blocked)* | blocked |
| M-5 | Multi-currency | "128 charges in USD, 3 in EUR. Totals shown per currency, never summed." | Per-currency aggregation, no cross-currency sum | T-MONEY-03 | specified |
| M-6 | Rounding on a fractional unit price | "0.0075 per unit; 1,000 units = 7.50." | `unit_amount_decimal` as a string, integer quantities | T-MONEY-04 | specified |
| M-7 | Negative balance after credits exceed usage | "Credit balance 2.25 carried to next period." | Shows carried balance, never a negative invoice | T-MONEY-05 | specified |
| M-8 | Credit grant expires | "1,000 credits expired on 1 March." | Reports expiry from `expires_at`, does not resurrect | T-CREDIT-01 *(blocked)* | blocked |
| M-9 | Mid-cycle plan change with proration | "Proration 12.40 added for the upgrade on 14 January." | Shows the `proration_behavior` result, labels it | T-PROR-01 *(blocked)* | blocked |
| M-10 | Trial period | "Trial ends 20 January. Usage during the trial is recorded but not billed." | Records usage, no meter event during trial | T-TRIAL-01 | specified |
| M-11 | Dunning after a failed payment | "Payment failed on 2 January. Retry scheduled; service continues for 7 days." | Reads invoice status, shows retry window | T-DUN-01 *(blocked)* | blocked |
| M-12 | Free tier | "First 100 resolutions free. 28 billable this period." | Counts free units first, bills the rest | T-FREE-01 | specified |
| M-13 | Minimum charge below Stripe's floor | "This period totals 0.30, below Stripe's 0.50 minimum. It rolls into next month." | Holds the balance, no invoice attempted | T-MIN-01 | specified |
| M-14 | Threshold invoice fires mid-cycle | "Accrued usage passed 500.00 on 18 January, so an invoice was created." | `billing_thresholds` on the subscription, reads the invoice | T-THRESH-01 *(blocked)* | blocked |

### 7.7 Data edge cases

| ID | Condition | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|
| D-1 | Late arriving usage | "This record arrived 3 days late and is included in January." | Uses `delivered_at` for the meter timestamp, within 35 days | T-METER-05 | proven |
| D-2 | Duplicate meter event | "This usage was already recorded at Stripe." | Identifier is the record id; duplicate returns the original | T-METER-01 | proven |
| D-3 | Out-of-order webhooks | No visible change | Status-guarded transitions | T-WH-02 | specified |
| D-4 | Retried webhook | No visible change | Event id dedupe | T-WH-01 | proven |
| D-5 | Backfill of 10,000 events | "Backfill complete: 10,000 events in 9 seconds." | Batch insert, chain in one transaction per 500 | T-SCALE-01 | specified |
| D-6 | Usage above a cap | "Cap reached at 5,000 resolutions. Further usage is recorded but not billed." | Records, marks unbilled, notifies | T-CAP-01 | specified |
| D-7 | Event for a cancelled customer | "Customer cancelled on 3 January. Usage after that is recorded and not billed." | Checks subscription status before billing | T-CANCEL-01 | specified |
| D-8 | Deleted customer | "This customer was deleted in Stripe. The record is kept." | Keeps the record, marks orphaned | T-CANCEL-02 | specified |
| D-9 | Zero usage period | "No usage this period. The invoice will be zero." | No invoice line, no charge | T-INV-03 | specified |
| D-10 | One account is 80% of volume | "Acme: 1,024 of 1,280 charges." | Per-customer aggregation, no special case | T-SCALE-02 | specified |

### 7.8 Dispute edge cases

| ID | Condition | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|
| DP-1 | Dispute won | "Won. 75.00 reinstated." | Reads dispute status, appends event | T-DP-01 *(blocked)* | blocked |
| DP-2 | Dispute lost | "Lost. 75.00 and a 15.00 fee charged." | Reads status, shows fee | T-DP-02 *(blocked)* | blocked |
| DP-3 | Under review | "Under review. The network decides in 60 to 90 days." | Shows `under_review`, no action | T-DP-03 | specified |
| DP-4 | Evidence deadline missed | "The evidence deadline passed on 4 January. This dispute is lost by default." | Reads `evidence_details.due_by`, warns 48h before | T-DP-04 *(blocked)* | blocked |
| DP-5 | Chargeback after a credit | "This charge was already credited and is now disputed. Net is zero; do not refund twice." | Blocks a second credit, shows net | T-DP-05 | specified |
| DP-6 | Fraud dispute | "Fraud dispute: the cardholder says they did not authorise this." | Labels the reason, suppresses the outcome packet | T-DP-06 *(blocked)* | blocked |
| DP-7 | Evidence submitted twice | "Evidence already submitted on 3 January." | `has_evidence` true, refuses resubmission | T-DP-07 | specified |

### 7.9 Access edge cases

| ID | Condition | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|
| A-1 | Live key pasted | "This is a live key. Use a restricted test key, or continue with a read-only restricted live key." | Warns, requires confirmation | T-KEY-04 | proven |
| A-2 | Test key pasted | "Test mode. Nothing here is real money." | Badge, proceeds | T-KEY-05 | proven |
| A-3 | Restricted key with wrong scopes | "This key cannot read invoices. Add invoice read access." | 403 mapped to the missing scope | T-KEY-06 *(blocked)* | blocked |
| A-4 | Revoked key | "Stripe rejected the key. It may have been revoked." | 401 mapped, clears the key from memory | T-KEY-07 *(blocked)* | blocked |
| A-5 | Key for an account with no products | "No metered prices found on this account." | Empty state, no scan | T-KEY-08 | specified |
| A-6 | Someone else's key | Same as A-3 | No tenant assumption; the scan is scoped to that key's account only | T-KEY-09 | specified |
| A-7 | Expired session | "Your session expired. Start a new one." | 401 on writes, new session on GET | T-SESS-01 | proven |
| A-8 | Link shared publicly | The page renders; the record is not secret once shared | Token expiry, noindex, view logged | T-EV-09 | specified |
| A-9 | Link forwarded to a third party | Same as A-8 | Same | T-EV-09 | specified |

### 7.10 Scale and limits

| ID | Condition | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|
| L-1 | Rate limited by Stripe | "Stripe is rate limiting us. Retrying…" | Backoff with jitter, 3 tries, then queue | T-ERR-01 | proven |
| L-2 | Request timeout | "Stripe did not answer in 10 seconds. The record is kept." | 10s timeout, retry with idempotency key | T-ERR-04 | specified |
| L-3 | Pagination beyond one page | "Read 2,400 charges across 24 pages." | `starting_after` loop until `has_more` is false | T-PAGE-01 | proven |
| L-4 | Very large account | "This account has 240,000 charges. The scan runs in the background and takes about 6 minutes." | Background job, progress, partial results | T-PAGE-02 | proven |
| L-5 | Clock advance still processing | "Closing the month. Stripe is generating the invoice…" | Poll `status` until `ready`, 60s cap | T-CLOCK-01 *(blocked)* | blocked |
| L-6 | 1,000 meter events per second | "Backfill of 10,000 events finished in 9 seconds." | Batch, idempotent identifiers | T-SCALE-01 | specified |

### 7.11 Trust

| ID | Condition | What the user sees | What the system does | Test | Status |
|---|---|---|---|---|---|
| T-1 | Record edited in the database | Verify: "Record 7 of 13 does not match its hash." | Recompute fails at index 7 | T-CHAIN-02 | proven |
| T-2 | Hash mismatch from a bug | Same as T-1, plus an incident row | Refuses to mark the month clean | T-CHAIN-04 | specified |
| T-3 | Record deleted | Verify: "Record 7 of 13 does not match its hash" (chain gap) | Detects `prev_hash` mismatch | T-CHAIN-05 | proven |
| T-4 | Chain with a gap | "Chain gap before record 7." | Reports the gap index | T-CHAIN-06 | specified |
| T-5 | Truncated table | Verify fails at the first missing record | Reports expected vs found count | T-CHAIN-07 | specified |

### Added in the build

| ID | Actor | State | Test | Status |
|---|---|---|---|---|
| S-7 | Seller founder | Connect page explains key handling | T-UI-04 | proven |
| A-10 | Access | Secret key pasted and refused | T-KEY-01 | proven |
| A-11 | Access | Restricted key accepted, live key warns | T-KEY-05 | proven |
| A-12 | Access | Read-only probe logic | T-KEY-10 | proven |
| A-13 | Access | Team view renders with coverage and money at risk | T-UI-05 | proven |
| A-14 | Access | Stripe view renders meter, invoice, webhook and health | T-UI-06 | proven |
| A-15 | Access | Records explorer filters by verdict and rule | T-ADM-05 | proven |
| A-16 | Access | Rule dry run flips nothing on consistent data | T-DRY-01 | proven |
| A-17 | Access | Webhook dedupe and retries counted | T-WH-01 | proven |
| L-7 | Scale | Retry policy on 429 and 5xx | T-ERR-01 | proven |
| L-8 | Scale | Pagination stops at the page cap | T-PAGE-02 | proven |
