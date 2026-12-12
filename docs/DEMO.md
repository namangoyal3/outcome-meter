# Demo: four minutes, beat by beat

Screen copy in quotes is verbatim from the PRD, section 6. Say the lines in your own words if you prefer, but leave the screen alone.

Run it in fixture mode: `npm start`, no key, no network, no database server. `npm run seed` has already written the demo business: 128 metered charges, 53 with nothing behind them.

Four screens, four minutes. Do not open the code.

## 0:00 The door: audit, `/`

Nothing to click. The page loads the period, the charge count, coverage and the dollars uncovered.

On screen: "53 of 128 metered charges have no record behind them. That is 3,975.00 of 9,600.00 this period."

Say: "Fifty-three of these charges are money the seller cannot defend. If the customer asks why they owe it, the answer today is a log file and a support thread. That is the gap."

## 0:45 A run writes a record: `/runs`

Click **Run a ticket**.

On screen while it works: "Running ticket A-1042. Usually under three seconds."

The record appears: ticket, verdict, rule, cost, charge, meter event id, hash prefix.

Say: "One billable attempt, one record: what was asked, what the agent did, the rule that says it counts, what it cost, and a hash that proves nobody edited it after. That record is also the meter event. Its identifier is the record id, so a retry or a double click cannot bill twice."

## 1:30 The bill: `/invoice`

On screen: "This is a preview. Nothing has been charged yet. The invoice is created on 1 January."

Expand one line to show the records behind it.

Say: "This is Stripe's own preview. We never edit the invoice; every line expands to the records that produced it, so the customer sees Stripe's maths and our evidence in the same place."

## 2:05 The product: evidence, `/evidence/:id`

Open the record's evidence link in a private window. No account, no login.

On screen: "This run was billed. The agent closed the ticket with the resolution code resolved and cited a knowledge base article."

Say: "This is what the customer opens. The question, the tool calls, the rule and its version, the verdict and the one line reason, what would have flipped it, and the hash."

Point at the counterfactual, then at the hash.

## 3:00 Proof it was not edited: `/verify`

On screen: "Chain intact." (your record count will be the count for your run)

Break one record on purpose: `npm run tamper`, then load `/verify` again.

On screen: "Record 7 of 13 does not match its hash. Everything before 7 verifies; everything after cannot be trusted until 7 is explained."

Say: "Editing one record breaks the chain at that exact index, and the page names it. That is the difference between a dashboard and a record."

## 3:35 Close

Say: "The record is the product. The audit, the invoice and the evidence page are three views of it. Stripe keeps billing if this process is down; we only add the proof that the work happened."

## If a judge asks

- **What if the customer disputes a line?** Uphold it with the evidence page, or credit it. A credit note of 0.75 on a finalised invoice moves the next preview from 9.75 to 9.00, and the record carries the credit note id. The amount is never editable.
- **Why not just keep logs?** Logs are editable, they live in your system, and they are not billable. This record is append-only, hash-chained, and it is the unit Stripe meters.
- **What needs a live Stripe sandbox?** Finalise, void, credit notes on a finalised invoice, test clocks, thresholds, proration and dispute evidence submission. The fixture build runs all of it with no key, deterministically.
- **Where do the numbers come from?** Every figure on screen carries its source line. The audit totals are read from Stripe, not typed in.
