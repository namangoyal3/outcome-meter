/* Views: plain HTML strings on one design system. No framework, no build step. */
import { escapeHtml as e, moneyMinor, moneyMicros, moneyPrecise } from "./util.mjs";

const NAV = [["/", "Audit"], ["/buyer/walkthrough", "Buyer demo"], ["/runs", "Runs"], ["/invoice", "Invoice"], ["/verify", "Verify"], ["/matrix", "Matrix"], ["/admin", "Team"], ["/stripe", "Stripe"]];

const LOGO = `<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><rect width="22" height="22" rx="6" fill="#635BFF"/><path d="M6 15V9.6M11 15V6.4M16 15v-3.2" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/></svg>`;
const ICON = {
  alert: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="7.2" stroke="currentColor" stroke-width="1.6"/><path d="M9 5.6v4.2M9 12.3v.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  check: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="7.2" stroke="currentColor" stroke-width="1.6"/><path d="M5.8 9.2l2.2 2.2 4.2-4.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  info: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="7.2" stroke="currentColor" stroke-width="1.6"/><path d="M9 8v4.2M9 5.6v.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  empty: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4.5" width="14" height="11" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M3 8.5h14" stroke="currentColor" stroke-width="1.6"/></svg>`,
  chev: `<svg class="chev" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M5 3l4 4-4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

const SCRIPT = `
(function(){
  function flash(b,label){var t=b.getAttribute('data-label')||b.textContent;b.setAttribute('data-copied','1');b.textContent=label||'Copied';setTimeout(function(){b.removeAttribute('data-copied');b.textContent=t;},1300);}
  document.addEventListener('click',function(ev){
    var b=ev.target.closest('[data-copy]');
    if(b){var v=b.getAttribute('data-copy');
      if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(v).then(function(){flash(b);},function(){flash(b);});}
      else{flash(b);}
      return;}
    var chip=ev.target.closest('[data-filter]');
    if(chip){
      var want=chip.getAttribute('data-filter');
      Array.prototype.forEach.call(chip.parentNode.querySelectorAll('[data-filter]'),function(c){c.setAttribute('aria-pressed',String(c===chip));});
      var shown=0;
      Array.prototype.forEach.call(document.querySelectorAll('[data-state]'),function(row){
        var ok=(want==='all'||row.getAttribute('data-state')===want);row.hidden=!ok;if(ok)shown++;
      });
      var note=document.getElementById('filter-note');
      if(note){var t=chip.getAttribute('data-note')||'';note.textContent=t;}
    }
  });
  document.addEventListener('submit',function(ev){
    var btn=ev.target.querySelector('button[type="submit"]')||ev.target.querySelector('button:not([type])');
    if(btn){btn.setAttribute('aria-busy','true');btn.setAttribute('disabled','disabled');var l=btn.getAttribute('data-busy');if(l){btn.textContent=l;}}
  });
})();
`;

export function layout({ title, active = "", body, flash = "" }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)} · outcome-meter</title>
<link rel="stylesheet" href="/app.css"></head><body>
<header class="nav"><div class="nav-inner">
  <a class="brand" href="/">${LOGO}<span>outcome-meter</span><span class="brand-tag">provable AI billing</span></a>
  <nav class="nav-links" aria-label="Main">${NAV.map(([h, l]) => `<a href="${h}"${active === h ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav>
  <div class="nav-right"><span class="pill accent">sandbox</span></div>
</div></header>
<main class="page"><div class="shell">
${flash ? callout({ tone: flash.kind || "accent", text: flash.text }) : ""}
${body}
</div></main>
<footer class="foot"><div class="shell">
  <span>Records are append-only and hash-chained.</span>
  <span class="faint">Stripe keeps the money. We keep the proof.</span>
  <span class="row-end"><a href="/matrix">Coverage matrix</a> · <a href="/audit/connect">Connect Stripe</a></span>
</div></footer>
<script>${SCRIPT}</script>
</body></html>`;
}

/* ---------------- primitives ---------------- */

export function metric({ label, value, caption, small = false }) {
  return `<div class="metric"><div class="metric-label">${e(label)}</div><div class="metric-value${small ? " sm" : ""}">${value}</div>${caption ? `<div class="metric-caption">${caption}</div>` : ""}</div>`;
}

export function callout({ tone = "accent", text, icon }) {
  const ic = icon || (tone === "good" ? ICON.check : tone === "bad" ? ICON.alert : tone === "warn" ? ICON.alert : ICON.info);
  return `<div class="callout ${tone === "accent" ? "" : tone}"><span class="callout-icon">${ic}</span><div>${text}</div></div>`;
}

export function pill(tone, text, dot = false) {
  return `<span class="pill${tone ? " " + tone : ""}">${dot ? `<i class="dot ${tone === "ok" ? "ok" : tone === "bad" ? "bad" : "mid"}"></i>` : ""}${e(text)}</span>`;
}

export function emptyState({ title, text, action = "" }) {
  return `<div class="state"><span class="state-icon">${ICON.empty}</span><h3>${e(title)}</h3><p>${text}</p>${action}</div>`;
}
export function errorState({ title, text, action = "" }) {
  return `<div class="state bad"><span class="state-icon">${ICON.alert}</span><h3>${e(title)}</h3><p>${text}</p>${action}</div>`;
}
export function loadingState(text = "Reading your Stripe account…") {
  return `<div class="card"><div class="skeleton" aria-busy="true" aria-live="polite"><i></i><i></i><i></i></div><p class="muted small" style="padding:0 var(--s5) var(--s5)">${e(text)}</p></div>`;
}

function hashLine(value, label) {
  return `<div class="hash-line"><code class="hash" title="${e(value)}">${e(value)}</code><button class="copy" type="button" data-copy="${e(value)}" aria-label="Copy ${e(label)}">Copy</button></div>`;
}

function day(ts) {
  return new Date(Number(ts) * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
function stamp(iso) {
  return String(iso || "").replace("T", " ").slice(0, 16) + " UTC";
}

const GAP = {
  no_record: { tone: "bad", label: "No record", why: "Nothing was written for this charge id." },
  unlinked: { tone: "warn", label: "Not linked", why: "A record exists but no meter event points at this charge." },
  purged: { tone: "warn", label: "Past retention", why: "The record aged out of the 90-day window." },
};

/* ---------------- audit ---------------- */

export function auditPage({ scan, uncovered, covered = [], session, flash }) {
  const total = scan.charges;
  const gaps = uncovered.length;
  const withEvidence = total - gaps;
  const pct = total ? Math.round((withEvidence / total) * 100) : 0;
  const cur = scan.currency;

  if (total === 0) {
    return layout({
      title: "Audit", active: "/", flash, body: `
<div class="page-head"><div><h1>Audit</h1><p class="lead">Which of last month's usage charges can you defend?</p></div>
<div class="page-head-actions"><a class="btn btn-secondary" href="/audit/connect">Connect Stripe</a></div></div>
${emptyState({ title: "No metered charges in this period", text: "Connect an account that has at least one finalised invoice with usage on it, or run a ticket to create a charge.", action: `<a class="btn btn-primary" href="/audit/connect">Connect a Stripe account</a>` })}
<p class="muted small mt-4">Source: ${e(scan.source)} · scanned ${e(stamp(scan.scanned_at))}</p>`,
    });
  }

  const gapShown = uncovered.slice(0, 24);
  const okShown = covered.slice(0, 12);
  const shownCount = gapShown.length + okShown.length;

  const gapRows = gapShown.map(c => {
    const g = GAP[c.gap] || GAP.no_record;
    return `<tr data-state="gap">
<td class="mono">${e(c.id)}</td>
<td class="num">${moneyMinor(c.amount, cur)}</td>
<td class="hide-sm">${e(day(c.created))}</td>
<td><div class="reason">${pill(g.tone, g.label)}<span class="why">${e(g.why)}</span></div></td>
<td class="muted hide-sm">—</td></tr>`;
  }).join("");

  const okRows = okShown.map(c => {
    const rec = c.record || {};
    return `<tr data-state="ok">
<td class="mono">${e(c.id)}</td>
<td class="num">${moneyMinor(c.amount, cur)}</td>
<td class="hide-sm">${e(day(c.created))}</td>
<td><div class="reason">${pill("ok", "Record")}<span class="why">rule v${e(String(rec.rule_version || 1))} · ${e(String(rec.hash || "").slice(0, 8))}…</span></div></td>
<td class="hide-sm">${rec.url ? `<a href="${e(rec.url)}">Open record</a>` : `<span class="muted">linked</span>`}</td></tr>`;
  }).join("");

  const headline = gaps === 0
    ? `Every metered charge this period has a record behind it. <strong>${total} of ${total}</strong>. Nothing to fix.`
    : `<strong>${gaps} of ${total}</strong> metered charges have no record behind them. That is <strong>${moneyMinor(scan.uncovered_amount, cur)}</strong> of ${moneyMinor(scan.total_amount, cur)} billed this period.`;

  const body = `
<div class="page-head">
  <div><h1>Audit</h1><p class="lead">Which of last month's usage charges can you defend?</p></div>
  <div class="page-head-actions">
    <a class="btn btn-secondary" href="/audit/connect">Connect Stripe</a>
    <form method="post" action="/api/run"><input type="hidden" name="ticket_id" value="A-1042"><input type="hidden" name="key" value="${e(session.key)}">
    <button class="btn btn-primary" data-busy="Running…">Run a ticket</button></form>
  </div>
</div>

<section class="hero">
  <div>
    <div class="hero-label">Revenue with nothing behind it</div>
    <div class="hero-value">${moneyMinor(scan.uncovered_amount, cur)}</div>
    <div class="hero-caption">${gaps} of ${total} metered charges this period have no record you could hand a customer.</div>
  </div>
  <div class="hero-side">
    <div class="coverage-head"><span class="metric-label" style="margin:0">Evidence coverage</span><span class="pct">${pct}%</span></div>
    <div class="bar" role="img" aria-label="${withEvidence} of ${total} charges have evidence">
      <i class="ok" style="width:${total ? (withEvidence / total) * 100 : 0}%"></i>
      <i class="bad" style="width:${total ? (gaps / total) * 100 : 0}%"></i>
    </div>
    <div class="legend"><span><i class="dot ok"></i>${withEvidence} with evidence</span><span><i class="dot bad"></i>${gaps} without</span></div>
  </div>
</section>

<div class="metric-grid">
  ${metric({ label: "Metered charges", value: total, caption: "on finalised invoices this period" })}
  ${metric({ label: "Covered by a record", value: `${withEvidence}`, caption: `${pct}% of charges, ${moneyMinor(scan.total_amount - scan.uncovered_amount, cur)} of revenue` })}
  ${metric({ label: "Price per resolution", value: moneyMinor(covered[0] ? covered[0].amount : (uncovered[0] ? uncovered[0].amount : 0), cur), caption: "one delivered outcome, one charge" })}
</div>

${callout({ tone: gaps === 0 ? "good" : "bad", text: headline })}

<div class="section-head">
  <h2>Charges</h2><span class="count">${total}</span>
  <div class="chips row-end">
    <button class="chip" type="button" data-filter="all" data-note="All ${total} metered charges this period." aria-pressed="true">All ${total}</button>
    <button class="chip" type="button" data-filter="gap" data-note="Charges the audit could not match to a record." aria-pressed="false">No evidence ${gaps}</button>
    <button class="chip" type="button" data-filter="ok" data-note="Charges with a record, a rule and a hash behind them." aria-pressed="false">With evidence ${withEvidence}</button>
  </div>
</div>

<div class="table-wrap"><div class="table-scroll">
<table class="table">
<thead><tr><th>Charge</th><th class="num">Amount</th><th class="hide-sm">Created</th><th>Reason</th><th class="hide-sm">Record</th></tr></thead>
<tbody>${gapRows}${okRows}</tbody>
</table>
</div>
<div class="table-foot"><span id="filter-note">All ${total} metered charges this period.</span><span class="row-end">Showing ${shownCount} of ${total} · source: ${e(scan.source)} · scanned ${e(stamp(scan.scanned_at))}${scan.partial ? " · partial scan" : ""}</span></div>
</div>
<p class="muted small mt-3">Reasons are what the lookup returned for each charge: no record with that charge id, a record with no meter event pointing at it, or a record past the 90-day retention window.</p>`;
  return layout({ title: "Audit", active: "/", body, flash });
}

/* ---------------- runs ---------------- */

export function runsPage({ records, session, flash }) {
  const delivered = records.filter(r => r.verdict === "delivered");
  const billed = delivered.reduce((n, r) => n + Number(r.charge_micros || 0), 0);
  const cost = records.reduce((n, r) => n + Number(r.cost_micros || 0), 0);
  const rows = records.map(r => `<tr>
<td class="mono">…${e(String(r.id).slice(-8))}</td>
<td>${e(r.ticket_id)}</td>
<td>${r.verdict === "delivered" ? pill("ok", "delivered") : pill("bad", "not delivered")}</td>
<td class="hide-sm">${e(r.rule_id)} v${r.rule_version}</td>
<td class="num hide-sm">${moneyPrecise(r.cost_micros, r.currency)}</td>
<td class="num">${r.verdict === "delivered" ? moneyMinor(r.charge_micros, r.currency) : `<span class="muted">not billed</span>`}</td>
<td class="mono hide-sm">${r.meter_event_id ? `${e(String(r.meter_event_id).slice(0, 12))}…` : `<span class="muted">—</span>`}</td>
<td class="mono hide-sm">${e(String(r.hash).slice(0, 10))}…</td>
</tr>`).join("");

  const body = `
<div class="page-head">
  <div><h1>Runs</h1><p class="lead">Every record as it is written. A record is the meter event, the invoice line and the evidence, in that order.</p></div>
</div>

<div class="card card-pad mb-5">
  <form method="post" action="/api/run" class="form-row">
    <label class="field"><span class="field-label">Ticket</span>
      <select class="input" name="ticket_id">
        <option value="A-1042">A-1042 · closed with a resolution code</option>
        <option value="A-1043">A-1043 · escalated to a human</option>
        <option value="A-1044">A-1044 · answer too short</option>
        <option value="A-1045">A-1045 · closed, for the dispute demo</option>
      </select>
    </label>
    <input type="hidden" name="key" value="${e(session.key)}">
    <button class="btn btn-primary" data-busy="Writing the record…">Run a ticket</button>
    <a class="btn btn-quiet" href="/">Back to the audit</a>
  </form>
  <p class="hint">A run writes the record first, then sends the meter event, then the invoice line reads it back. Newest ${records.length} shown.</p>
</div>

<div class="metric-grid">
  ${metric({ label: "Records", value: records.length, caption: "append-only, hash-chained" })}
  ${metric({ label: "Delivered", value: delivered.length, caption: `${records.length - delivered.length} not billed` })}
  ${metric({ label: "Billed", value: moneyMinor(billed, records[0] ? records[0].currency : "usd"), caption: `cost to serve ${moneyPrecise(cost, records[0] ? records[0].currency : "usd")}` })}
</div>

${records.length === 0
      ? emptyState({ title: "No records yet", text: "Run a ticket to write the first record. The meter event and the evidence page are created from it.", action: `<a class="btn btn-primary" href="/runs">Reload</a>` })
      : `<div class="table-wrap"><div class="table-scroll">
<table class="table">
<thead><tr><th>Record</th><th>Ticket</th><th>Verdict</th><th class="hide-sm">Rule</th><th class="num hide-sm">Cost</th><th class="num">Charge</th><th class="hide-sm">Meter event</th><th class="hide-sm">Hash</th></tr></thead>
<tbody>${rows}</tbody>
</table></div>
<div class="table-foot"><span>Newest first. Every row is immutable; a correction is a new event, never an edit.</span></div></div>`}`;
  return layout({ title: "Runs", active: "/runs", body, flash });
}

/* ---------------- invoice ---------------- */

export function invoicePage({ preview, records, mode = "fixture" }) {
  const simulated = mode !== "live";
  const cur = preview.currency;
  const billable = records.filter(r => r.verdict === "delivered");
  const recRows = billable.slice(0, 8).map(r => `<div class="rec">
<span class="pill ok">delivered</span>
<span class="grow">${e(r.ticket_id)} · ${e(String(r.id).slice(0, 10))}…</span>
<span>${moneyMinor(r.charge_micros, r.currency)}</span>
${r.evidenceUrl ? `<a href="${e(r.evidenceUrl)}">Record</a>` : ""}</div>`).join("");

  const lines = (preview.lines || []).map(l => `<details class="line">
<summary><span>${e(l.description)}</span><span class="q">${l.quantity}</span><span class="u">${moneyMinor(l.unit_amount, cur)}</span><span class="a">${moneyMinor(l.amount, cur)}</span><span class="chev">${ICON.chev}</span></summary>
<div class="line-detail">Each unit on this line is one delivered resolution. Expand a record to see the ticket, the rule and the hash behind it.
<div class="rec-list">${recRows || `<span class="muted">No billable records yet.</span>`}</div></div>
</details>`).join("");

  const body = `
<div class="page-head">
  <div><h1>Invoice</h1><p class="lead">${simulated ? "Simulated Stripe invoice preview using fixture data." : "Invoice preview from Stripe test mode."} Every line traces back to a record.</p></div>
  <div class="page-head-actions"><a class="btn btn-secondary" href="/runs">See the records</a></div>
</div>

<div class="doc">
  <div class="doc-head">
    <div>
      <div class="doc-title">Invoice</div>
      <div class="doc-sub">Acme Support Co. · usage for the current billing period. This is a preview, nothing has been charged yet.</div>
      <div class="mt-3">${pill("warn", "Preview, not issued")}</div>
    </div>
    <dl class="doc-meta">
      <dt>Billing period</dt><dd>This cycle to date</dd>
      <dt>Currency</dt><dd>${e(String(cur).toUpperCase())}</dd>
      <dt>Resolutions</dt><dd>${preview.quantity}</dd>
      <dt>Amount due</dt><dd><strong>${moneyMinor(preview.total, cur)}</strong></dd>
    </dl>
  </div>
  <div class="doc-body">
    <div class="line-head"><span>Line item</span><span class="q">Qty</span><span class="u">Unit</span><span class="a">Amount</span><span></span></div>
    <div class="lines">
      ${lines || `<p class="muted" style="padding:var(--s4) 0">No usage this period. The invoice will be zero.</p>`}
    </div>
    <div class="totals">
      <div class="t-row"><span>Subtotal</span><span>${moneyMinor(preview.subtotal, cur)}</span></div>
      ${preview.credits > 0 ? `<div class="t-row"><span>Credits</span><span>−${moneyMinor(preview.credits, cur)}</span></div>` : ""}
      <div class="t-row grand"><span>Total due</span><span>${moneyMinor(preview.total, cur)}</span></div>
    </div>
    ${!preview.settled ? callout({ tone: "warn", text: simulated ? "Recent simulated usage is still settling." : "Recent usage may still be aggregating at Stripe." }) : ""}
    <p class="muted small mt-4">${simulated ? "No Stripe API calls or payments are made by this preview." : "The quantity comes from the Stripe test-mode preview. No payment has been made."}</p>
  </div>
</div>`;
  return layout({ title: "Invoice", active: "/invoice", body });
}

/* ---------------- evidence ---------------- */

export function evidencePage({ record, events, tokenUrl }) {
  const tc = JSON.parse(record.tool_calls || "[]");
  const credited = events.find(x => x.type === "credited");
  const cur = record.currency;
  const tools = tc.map(c => `<span class="tool">${e(c.name)}${c.args?.code ? `<span class="arrow">→</span>${e(c.args.code)}` : ""}</span>`).join("") || `<span class="muted">No tool calls.</span>`;

  const body = `
<div class="ev-head">
  <div>
    <div class="ev-title">${record.verdict === "delivered" ? pill("ok", "delivered") : pill("bad", "not delivered")}<span class="muted small">Ticket ${e(record.ticket_id)}</span></div>
    <h1 style="margin-top:var(--s2)">${record.verdict === "delivered" ? moneyMinor(record.charge_micros, cur) : "Not billed"}</h1>
    <p class="lead">${record.verdict === "delivered" ? "One delivered resolution, charged once." : "No charge on this ticket."} ${credited ? `Credited ${moneyMinor(JSON.parse(credited.payload).amount_micros, cur)}.` : ""}</p>
  </div>
  <div class="page-head-actions">
    <a class="btn btn-secondary" href="/verify">Verify in the chain</a>
    ${record.verdict === "delivered" && !credited ? `<a class="btn btn-primary" href="/dispute/${encodeURIComponent(record.id)}">Question this line</a>` : ""}
  </div>
</div>

${callout({ tone: record.verdict === "delivered" ? "good" : "bad", text: e(record.verdict_reason) })}

<div class="two-col mt-4">
  <div class="stack" style="gap:var(--s4)">
    <div class="panel"><h3>What would have changed it</h3><p style="font-size:14px;color:var(--ink)">${e(record.counterfactual)}</p></div>
    <div class="panel"><h3>What was asked</h3><div class="quote">${e(record.input_excerpt || "(purged after 90 days)")}</div></div>
    <div class="panel"><h3>What the agent answered</h3><div class="quote">${e(record.answer_excerpt || "(purged after 90 days)")}</div></div>
  </div>
  <div class="stack" style="gap:var(--s4)">
    <div class="panel"><h3>The charge</h3><dl class="dl">
      <dt>Charged</dt><dd class="tnum">${record.verdict === "delivered" ? moneyMinor(record.charge_micros, cur) : "not billed"}</dd>
      <dt>Cost to serve</dt><dd class="tnum">${moneyPrecise(record.cost_micros, cur)} <span class="muted">(${record.tokens_in} in, ${record.tokens_out} out)</span></dd>
      <dt>Rule</dt><dd>${e(record.rule_id)} v${record.rule_version}</dd>
      ${record.meter_event_id ? `<dt>Meter event</dt><dd class="mono">${e(String(record.meter_event_id).slice(0, 18))}…</dd>` : ""}
      <dt>Decided</dt><dd>${e(stamp(record.decided_at))}</dd>
      ${credited ? `<dt>Credit</dt><dd class="tnum">${moneyMinor(JSON.parse(credited.payload).amount_micros, cur)} · <span class="mono">${e(JSON.parse(credited.payload).credit_note_id)}</span></dd>` : ""}
    </dl></div>
    <div class="panel"><h3>In the chain</h3><dl class="dl">
      <dt>Record</dt><dd class="mono">${e(String(record.id).slice(0, 18))}…</dd>
      <dt>Hash</dt><dd><div class="hash-line"><code class="hash">${e(String(record.hash).slice(0, 24))}…</code><button class="copy" type="button" data-copy="${e(record.hash)}">Copy</button></div></dd>
      <dt>Links to</dt><dd class="mono">${e(String(record.prev_hash).slice(0, 18))}…</dd>
    </dl></div>
    <div class="panel"><h3>Tool calls</h3><div class="tools">${tools}</div></div>
  </div>
</div>

<details class="disclose mt-4">
  <summary>${ICON.chev}<span>Hashes and full identifiers</span><span class="muted small">input, answer, record, previous</span></summary>
  <div class="disclose-body"><dl class="dl">
    <dt>Record hash</dt><dd>${hashLine(record.hash, "record hash")}</dd>
    <dt>Previous hash</dt><dd>${hashLine(record.prev_hash, "previous hash")}</dd>
    <dt>Input hash</dt><dd>${hashLine(record.input_hash, "input hash")}</dd>
    <dt>Answer hash</dt><dd>${hashLine(record.answer_hash, "answer hash")}</dd>
  </dl>
  <p class="muted small mt-4">The hash proves the record has not been edited since it was written. The rule and the inputs are what make it true.</p></div>
</details>
<p class="muted small mt-4">This link is signed and expires. The merchant cannot change what you are reading.</p>`;
  return layout({ title: "Evidence", body });
}

/* ---------------- dispute ---------------- */

export function disputePage({ record, events }) {
  const credited = events.find(x => x.type === "credited");
  const upheld = events.find(x => x.type === "upheld");
  const cur = record.currency;
  let state = callout({ tone: "accent", text: `Acme questions this line. The record shows a closed ticket with a resolution code. Uphold with evidence, or credit ${moneyMinor(record.charge_micros, cur)}.` });
  if (credited) state = callout({ tone: "good", text: `Credit issued. The next invoice is ${moneyMinor(JSON.parse(credited.payload).amount_micros, cur)} lower and the record now carries credit note ${e(JSON.parse(credited.payload).credit_note_id)}.` });
  if (upheld) state = callout({ tone: "good", text: "Upheld. The evidence page is now visible to the customer and the dispute is closed." });

  const actions = (credited || upheld) ? "" : `<div class="row mt-4">
<form method="post" action="/api/dispute"><input type="hidden" name="record_id" value="${e(record.id)}"><input type="hidden" name="action" value="uphold"><button class="btn btn-secondary" data-busy="Upholding…">Uphold with evidence</button></form>
<form method="post" action="/api/dispute"><input type="hidden" name="record_id" value="${e(record.id)}"><input type="hidden" name="action" value="credit"><button class="btn btn-danger" data-busy="Issuing credit…">Credit ${moneyMinor(record.charge_micros, cur)}</button></form>
</div>`;

  const body = `
<div class="page-head"><div><h1>Dispute</h1><p class="lead">Ticket ${e(record.ticket_id)} · ${moneyMinor(record.charge_micros, cur)}</p></div>
<div class="page-head-actions"><a class="btn btn-secondary" href="/evidence/${encodeURIComponent(record.id)}">Customer's view</a></div></div>
${state}
${actions}
<div class="section-head"><h2>The record in question</h2></div>
<div class="panel"><dl class="dl">
  <dt>Verdict</dt><dd>${record.verdict === "delivered" ? pill("ok", "delivered") : pill("bad", "not delivered")}</dd>
  <dt>Reason</dt><dd>${e(record.verdict_reason)}</dd>
  <dt>Counterfactual</dt><dd>${e(record.counterfactual)}</dd>
  <dt>Hash</dt><dd>${hashLine(record.hash, "record hash")}</dd>
</dl></div>`;
  return layout({ title: "Dispute", body });
}

/* ---------------- verify ---------------- */

export function verifyPage({ result, records = [] }) {
  const ok = result.intact;
  const blocks = records.map(r => {
    const bad = !ok && result.first_bad_index && r.chain_index >= result.first_bad_index;
    const first = bad && r.chain_index === result.first_bad_index;
    return `<div class="block ${bad ? "bad" : "ok"}" title="record ${r.chain_index}">
<span class="idx">#${r.chain_index}</span><span class="h">${e(String(r.hash).slice(0, 10))}…</span>${first ? `<span class="tag">first bad</span>` : ""}</div>`;
  }).join("");

  const body = `
<div class="page-head">
  <div><h1>Verify</h1><p class="lead">Recompute every hash from the first record forward. Nothing here trusts the database.</p></div>
  <div class="page-head-actions"><a class="btn btn-secondary" href="/verify">Verify again</a></div>
</div>

${callout({ tone: ok ? "good" : "bad", text: ok
    ? `${result.records} records and ${result.events} events. Chain intact, checked ${e(stamp(result.checked_at))}.`
    : `${e(result.broken)}. Everything before record ${result.first_bad_index} verifies; everything after cannot be trusted until that record is explained.` })}

<div class="metric-grid">
  ${metric({ label: "Records", value: result.records, caption: "append-only" })}
  ${metric({ label: "Events", value: result.events, caption: "views, credits, upheld" })}
  ${metric({ label: "Chain", value: ok ? "Intact" : "Broken", caption: ok ? "every hash recomputes" : `first bad index ${result.first_bad_index}` })}
</div>

<div class="section-head"><h2>Chain</h2><span class="count">last ${records.length}</span></div>
<div class="chain">${blocks || `<span class="muted">No records yet.</span>`}</div>
<p class="chain-note">Each block is one record's hash, linked to the block before it. Run <code>npm run tamper</code> in another terminal and reload: the broken block turns red at the index that changed.</p>`;
  return layout({ title: "Verify", active: "/verify", body });
}

/* ---------------- matrix ---------------- */

export function matrixPage({ rows }) {
  const counts = rows.reduce((a, r) => (a[r.status] = (a[r.status] || 0) + 1, a), {});
  const total = rows.length;
  const proven = counts.proven || 0, specified = counts.specified || 0, blocked = counts.blocked || 0;
  const pct = total ? Math.round((proven / total) * 100) : 0;
  const row = r => `<tr data-state="${r.status}">
<td class="mono">${e(r.id)}</td><td class="hide-sm">${e(r.actor)}</td><td>${e(r.state)}</td><td class="mono hide-sm">${e(r.test)}</td>
<td>${r.status === "proven" ? pill("ok", "proven") : r.status === "blocked" ? pill("warn", "blocked") : pill("", "specified")}</td></tr>`;

  const body = `
<div class="page-head"><div><h1>Coverage matrix</h1><p class="lead">The scenario matrix from the spec: what a test proves tonight, what is specified, and what needs a live Stripe key.</p></div></div>

<section class="hero">
  <div>
    <div class="hero-label">Proven by a passing test</div>
    <div class="hero-value">${proven}<span style="font-size:20px;font-weight:500;color:var(--faint)"> / ${total}</span></div>
    <div class="hero-caption">${specified} rows are specified with no test yet, ${blocked} need a sandbox key before anything can be proven.</div>
  </div>
  <div class="hero-side">
    <div class="coverage-head"><span class="metric-label" style="margin:0">Matrix coverage</span><span class="pct">${pct}%</span></div>
    <div class="bar" role="img" aria-label="${proven} of ${total} rows proven">
      <i class="ok" style="width:${total ? (proven / total) * 100 : 0}%"></i>
      <i class="mid" style="width:${total ? (specified / total) * 100 : 0}%"></i>
      <i class="bad" style="width:${total ? (blocked / total) * 100 : 0}%"></i>
    </div>
    <div class="legend"><span><i class="dot ok"></i>${proven} proven</span><span><i class="dot mid"></i>${specified} specified</span><span><i class="dot bad"></i>${blocked} blocked</span></div>
  </div>
</section>

<div class="metric-grid">
  ${metric({ label: "Proven", value: proven, caption: "a test asserts the behaviour" })}
  ${metric({ label: "Specified", value: specified, caption: "written, not yet asserted" })}
  ${metric({ label: "Blocked", value: blocked, caption: "needs a Stripe sandbox key" })}
</div>

<div class="section-head"><h2>Rows</h2><span class="count">${total}</span>
<div class="chips row-end">
  <button class="chip" type="button" data-filter="all" aria-pressed="true">All ${total}</button>
  <button class="chip" type="button" data-filter="proven" aria-pressed="false">Proven ${proven}</button>
  <button class="chip" type="button" data-filter="specified" aria-pressed="false">Specified ${specified}</button>
  <button class="chip" type="button" data-filter="blocked" aria-pressed="false">Blocked ${blocked}</button>
</div></div>

<div class="table-wrap"><div class="table-scroll">
<table class="table"><thead><tr><th>ID</th><th class="hide-sm">Actor</th><th>State</th><th class="hide-sm">Test</th><th>Status</th></tr></thead>
<tbody>${rows.map(row).join("")}</tbody></table>
</div></div>`;
  return layout({ title: "Matrix", active: "/matrix", body });
}

/* ---------------- connect ---------------- */

export function auditConnectPage({ mode, error = "", warning = "", key = "" }) {
  const body = `
<div class="page-head"><div><h1>Connect a Stripe account</h1><p class="lead">The audit reads your invoices and tells you which usage charges have nothing behind them.</p></div>
<div class="page-head-actions"><a class="btn btn-secondary" href="/">Use the demo business</a></div></div>

${error ? callout({ tone: "bad", text: e(error) }) : ""}
${warning ? callout({ tone: "warn", text: e(warning) }) : ""}
${mode === "fixture" ? callout({ tone: "accent", text: "Fixture mode: the demo business is loaded locally, so no key is needed. Set <code>STRIPE_MODE=live</code> to audit a real sandbox account." }) : ""}

<div class="two-col mt-4">
  <div class="card card-pad">
    <form method="post" action="/api/audit">
      <label class="field"><span class="field-label">Restricted key</span>
        <input class="input mono" name="key" value="${e(key)}" placeholder="rk_test_…" autocomplete="off" spellcheck="false">
        <span class="hint">Read-only access to invoices, customers and subscriptions.</span>
      </label>
      <div class="row"><button class="btn btn-primary" data-busy="Verifying the key…">Verify the key and run the audit</button></div>
    </form>
  </div>
  <div class="panel">
    <h3>Before you paste</h3>
    <ul class="plain">
      <li>Held in memory for 30 minutes, used only to read invoices, and <strong>never stored</strong>.</li>
      <li>Must be a <strong>restricted key</strong> (<code>rk_test_…</code> or <code>rk_live_…</code>). Secret keys are refused.</li>
      <li>We prove it cannot write before reading anything, with one deliberately invalid request. Nothing is created.</li>
      <li>Revoke it in Stripe whenever you like. The scan keeps working until your session ends, then forgets it.</li>
    </ul>
  </div>
</div>
<p class="muted small mt-4">Test mode first: <code>rk_test_…</code> keys read a sandbox account and never touch real revenue.</p>`;
  return layout({ title: "Connect a Stripe account", active: "/", body });
}

/* ---------------- not found ---------------- */

export function notFound(message) {
  return layout({
    title: "Not found",
    body: `${errorState({ title: "That page is not here", text: e(message), action: `<a class="btn btn-primary" href="/">Back to the audit</a>` })}`,
  });
}

/* ---------------- admin: the team view ---------------- */

function opt(value, label, current) {
  return `<option value="${e(value)}"${String(current) === String(value) ? " selected" : ""}>${e(label)}</option>`;
}

function miniBar(pct) {
  return `<span class="bar" style="width:72px;height:6px;display:inline-flex;vertical-align:middle"><i class="${pct >= 100 ? "ok" : pct >= 60 ? "mid" : "bad"}" style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>`;
}

export function adminPage({ snap, coverage, filters, records, rule, log, mode }) {
  const chain = snap.chain;
  const pct = coverage.total ? Math.round((coverage.covered / coverage.total) * 100) : 0;

  const recRows = records.rows.map(r => `<tr>
<td class="mono">…${e(String(r.id).slice(-8))}</td>
<td class="hide-sm">${e(r.ticket_id)}</td>
<td>${r.verdict === "delivered" ? pill("ok", "delivered") : pill("bad", "not delivered")}</td>
<td class="hide-sm">${e(r.rule_id)} v${r.rule_version}</td>
<td class="num hide-sm">${moneyMinor(r.charge_micros, r.currency)}</td>
<td class="hide-sm">${e(stamp(r.decided_at))}</td>
<td>${r.evidenceUrl ? `<a href="${e(r.evidenceUrl)}">Evidence</a>` : ""}</td>
</tr>`).join("");

  const disputeRowsHtml = snap.disputes.map(d => `<tr>
<td class="mono">${e(String(d.id).slice(0, 10))}…</td>
<td class="hide-sm">${e(d.customer)}</td>
<td class="num hide-sm">${moneyMinor(d.amount, "usd")}</td>
<td>${d.due_in_days === null ? `<span class="muted">no due date</span>` : d.due_in_days <= 3 ? pill("bad", `${d.due_in_days}d left`) : pill("warn", `${d.due_in_days}d left`)}</td>
<td><div class="reason">${miniBar(d.packet)}<span class="why">${d.fields_filled} of ${d.fields_total}</span></div></td>
<td>${d.status === "under_review" ? pill("accent", "under review") : pill("warn", "needs response")}</td>
</tr>`).join("");

  const logRows = log.map(l => `<tr>
<td class="hide-sm">${e(stamp(l.created_at))}</td>
<td>${e(l.action)}</td>
<td>${e(l.actor)}</td>
<td class="mono">…${e(String(l.ref).slice(-8))}</td>
</tr>`).join("");

  const body = `
<div class="page-head"><div><h1>Team</h1><p class="lead">The console the billing team runs the month from. Every number here reads the same records the customer sees.</p></div>
<div class="page-head-actions"><a class="btn btn-secondary" href="/stripe">Stripe view</a><a class="btn btn-primary" href="/admin">Refresh</a></div></div>

${callout({ tone: chain.intact ? "good" : "bad", text: chain.intact
    ? `Chain verified. <strong>${chain.records} records</strong> and ${chain.events} events recomputed from the first hash, checked ${e(stamp(chain.checked_at))}.`
    : `${e(chain.broken)}. <strong>Record ${chain.first_bad_index}</strong> is the first that does not match. Everything after it is untrusted until it is explained.` })}

<div class="metric-grid four">
  ${metric({ label: "Coverage", value: `${pct}%`, caption: `${coverage.covered} of ${coverage.total} metered charges have a record` })}
  ${metric({ label: "Money at risk", value: moneyMinor(coverage.uncovered_amount, coverage.currency), caption: `of ${moneyMinor(coverage.total_amount, coverage.currency)} billed this period` })}
  ${metric({ label: "Open disputes", value: snap.open_disputes, caption: "needs response or under review" })}
  ${metric({ label: "Records today", value: snap.records_today, caption: "written since midnight UTC" })}
</div>

<div class="section-head"><h2>Records</h2><span class="count">${records.total}</span></div>
<div class="card card-pad mb-4">
  <form method="get" action="/admin" class="filter-grid">
    <label class="field"><span class="field-label">Verdict</span>
      <select class="input" name="verdict">${opt("", "Any verdict", filters.verdict)}${opt("delivered", "Delivered", filters.verdict)}${opt("not_delivered", "Not delivered", filters.verdict)}</select></label>
    <label class="field"><span class="field-label">Rule version</span>
      <select class="input" name="rule">${opt("", "Any version", filters.rule)}${opt("1", "v1", filters.rule)}</select></label>
    <label class="field"><span class="field-label">Customer</span>
      <input class="input" name="customer" value="${e(filters.customer)}" placeholder="cus_…"></label>
    <label class="field"><span class="field-label">From</span>
      <input class="input" name="from" value="${e(filters.from)}" placeholder="2026-11-01"></label>
    <label class="field"><span class="field-label">To</span>
      <input class="input" name="to" value="${e(filters.to)}" placeholder="2026-12-31"></label>
    <button class="btn btn-primary">Filter</button>
    ${records.filtered ? `<a class="btn btn-quiet" href="/admin">Clear</a>` : ""}
  </form>
</div>
${records.rows.length === 0
      ? emptyState({ title: "No records match those filters", text: "Nothing was written in this window. Widen the dates, clear the verdict filter, or run a ticket from the audit page.", action: `<a class="btn btn-secondary" href="/admin">Clear the filters</a>` })
      : `<div class="table-wrap"><div class="table-scroll"><table class="table">
<thead><tr><th>Record</th><th class="hide-sm">Ticket</th><th>Verdict</th><th class="hide-sm">Rule</th><th class="num hide-sm">Charged</th><th class="hide-sm">Decided</th><th></th></tr></thead>
<tbody>${recRows}</tbody></table></div>
<div class="table-foot"><span>Newest first, ${records.rows.length} of ${records.total} shown.</span></div></div>`}

<div class="section-head"><h2>Dispute queue</h2><span class="count">${snap.disputes.length}</span></div>
${snap.disputes.length === 0
      ? emptyState({ title: "No disputes open", text: "When a customer questions a line, it lands here with its evidence packet and the deadline Stripe sets.", action: "" })
      : `<div class="table-wrap"><div class="table-scroll"><table class="table">
<thead><tr><th>Dispute</th><th class="hide-sm">Customer</th><th class="num hide-sm">Amount</th><th>Deadline</th><th>Evidence packet</th><th>Status</th></tr></thead>
<tbody>${disputeRowsHtml}</tbody></table></div>
<div class="table-foot"><span>Deadlines come from Stripe's dispute object. The packet score counts the five fields we can produce for it.</span></div></div>`}

<div class="section-head"><h2>Rules</h2></div>
<div class="two-col">
  <div class="panel"><h3>Live rule</h3><dl class="dl">
    <dt>Rule</dt><dd class="mono">${e(rule.id)}</dd>
    <dt>Version</dt><dd>v${rule.version}</dd>
    <dt>In force since</dt><dd>${rule.since ? e(stamp(rule.since)) : `<span class="muted">no records yet</span>`}</dd>
    <dt>Records judged</dt><dd class="tnum">${rule.records_at_version}</dd>
  </dl></div>
  <div class="panel"><h3>Dry run, last 30 days</h3><dl class="dl">
    <dt>Re-evaluated</dt><dd class="tnum">${rule.evaluated} records</dd>
    <dt>Would flip</dt><dd class="tnum">${rule.flips}</dd>
    <dt>Not evaluable</dt><dd class="tnum">${rule.skipped} <span class="muted">(excerpt purged)</span></dd>
  </dl>
  <p class="muted small mt-3">Re-run against ${e(rule.basis)}. A flip means the live rule would decide that record differently from the verdict it was billed on.</p></div>
</div>

<div class="section-head"><h2>Audit log</h2><span class="count">${log.length}</span></div>
${log.length === 0
      ? emptyState({ title: "Nothing written yet", text: "Records and events appear here the moment they are appended. The log is the chain, not a copy of it.", action: "" })
      : `<div class="table-wrap"><div class="table-scroll"><table class="table">
<thead><tr><th class="hide-sm">When</th><th>What</th><th>Actor</th><th>Ref</th></tr></thead>
<tbody>${logRows}</tbody></table></div></div>`}
${mode === "fixture" ? `<p class="muted small mt-4">Fixture mode: the business is a local sandbox double. The records, hashes and chain are real; the Stripe objects are not.</p>` : ""}`;
  return layout({ title: "Team", active: "/admin", body });
}

/* ---------------- stripe: the platform view ---------------- */

export function stripePage({ view, mode }) {
  const m = view.meter, inv = view.invoice, wh = view.webhooks, h = view.health;
  const meterShown = m.rows.slice(0, 12);
  const meterRows = meterShown.map(r => `<tr>
<td class="mono">${e(r.event_id)}</td>
<td class="mono hide-sm">${r.record_id ? `…${e(String(r.record_id).slice(-8))}` : `<span class="muted">legacy</span>`}</td>
<td class="num">${r.value}</td>
<td>${pill("ok", "accepted")}</td>
<td class="hide-sm">${e(day(r.ts))}</td>
</tr>`).join("");

  const creditRows = inv.credits.map(c => `<tr>
<td class="mono">${e(c.id)}</td>
<td class="hide-sm">${e(c.customer)}</td>
<td class="num">−${moneyMinor(c.amount, "usd")}</td>
<td>${pill("accent", "next invoice")}</td>
<td class="hide-sm">${e(day(c.created))}</td>
</tr>`).join("");

  const hookRows = wh.rows.map(w => `<tr>
<td class="mono">${e(w.type)}</td>
<td>${w.verified ? pill("ok", "signature valid") : pill("bad", "signature invalid")}</td>
<td class="num hide-sm">${w.attempts}</td>
<td class="num hide-sm">${w.dedupe_hits}</td>
<td>${w.status === "delivered" ? pill("ok", "delivered") : pill("warn", w.status)}</td>
<td class="hide-sm">${e(day(w.created))}</td>
</tr>`).join("");

  const classRows = Object.entries(h.byClass).map(([k, n]) => `<tr><td class="mono">${e(k)}</td><td class="num">${n}</td><td>${h.last ? e(stamp(new Date(h.last.created * 1000).toISOString())) : ""}</td></tr>`).join("");

  const body = `
<div class="page-head"><div><h1>Stripe</h1><p class="lead">What we send Stripe, and what came back. Read this as evidence of how the platform is used, not as a health check.</p></div>
<div class="page-head-actions"><a class="btn btn-secondary" href="/admin">Team view</a></div></div>

<div class="metric-grid four">
  ${metric({ label: "Meter events", value: m.total, caption: `${m.failed} failed · ${m.retried} retried` })}
  ${metric({ label: "Invoice previews", value: inv.previews, caption: "pulled to read the meter back" })}
  ${metric({ label: "Credit notes", value: inv.credits.length, caption: `${moneyMinor(inv.credit_total, "usd")} moved off invoices` })}
  ${metric({ label: "Webhooks", value: Number(wh.stats.n), caption: `${wh.stats.verified} verified · ${wh.stats.dedupe} deduped` })}
</div>

<div class="section-head"><h2>Meter events</h2><span class="count">${m.total}</span></div>
<div class="table-wrap"><div class="table-scroll"><table class="table">
<thead><tr><th>Identifier</th><th class="hide-sm">From record</th><th class="num">Value</th><th>Status</th><th class="hide-sm">Sent</th></tr></thead>
<tbody>${meterRows || `<tr><td colspan="5" class="muted">No meter events yet. Run a ticket and the event appears here with the record id as its identifier.</td></tr>`}</tbody>
</table></div>
<div class="table-foot"><span>Showing ${meterShown.length} of ${m.total}. The identifier is the record id, so a retried send can never bill twice.</span></div></div>

<div class="section-head"><h2>Invoice sync</h2></div>
<div class="table-wrap"><div class="table-scroll"><table class="table">
<thead><tr><th>Credit note</th><th class="hide-sm">Customer</th><th class="num">Delta</th><th>Applies to</th><th class="hide-sm">Issued</th></tr></thead>
<tbody>${creditRows || `<tr><td colspan="5" class="muted">No credit notes. A dispute resolved with a credit moves the next invoice down by the amount here.</td></tr>`}</tbody>
</table></div>
<div class="table-foot"><span>Previews read the invoice back from Stripe; nothing on our side recomputes the total.</span></div></div>

<div class="section-head"><h2>Webhooks</h2><span class="count">${Number(wh.stats.n)}</span></div>
<div class="table-wrap"><div class="table-scroll"><table class="table">
<thead><tr><th>Event</th><th>Signature</th><th class="num hide-sm">Attempts</th><th class="num hide-sm">Deduped</th><th>Status</th><th class="hide-sm">Received</th></tr></thead>
<tbody>${hookRows || `<tr><td colspan="6" class="muted">No deliveries yet. We verify the signature before reading the body and dedupe on the event id.</td></tr>`}</tbody>
</table></div>
<div class="table-foot"><span>${wh.stats.failed} invalid signatures rejected · ${wh.stats.retries} retries · ${wh.stats.dedupe} duplicate event ids ignored.</span></div></div>

<div class="section-head"><h2>API health</h2></div>
<div class="two-col">
  <div class="panel"><h3>Errors by class</h3>
  ${classRows ? `<table class="table" style="margin:0"><thead><tr><th>Class</th><th class="num">Count</th><th>Last</th></tr></thead><tbody>${classRows}</tbody></table>`
      : `<p class="muted">No errors recorded. Every call in this window returned 2xx.</p>`}
  </div>
  <div class="panel"><h3>Rate limit headroom</h3><dl class="dl">
    <dt>Calls, last minute</dt><dd class="tnum">${h.lastMinute}</dd>
    <dt>Sandbox limit</dt><dd class="tnum">${h.limit} per second</dd>
    <dt>Backoff</dt><dd>429 and 5xx retried with jitter; 4xx never retried</dd>
    <dt>Last error</dt><dd>${h.last ? `${e(String(h.last.error_class || "error"))} on <span class="mono">${e(h.last.path)}</span>` : `<span class="muted">none</span>`}</dd>
  </dl></div>
</div>
${mode === "fixture" ? `<p class="muted small mt-4">Fixture mode: these calls were served by the local sandbox double. The request shapes, retry policy and dedupe rules are the ones the live adapter uses; the numbers are not a live Stripe account's.</p>` : ""}`;
  return layout({ title: "Stripe", active: "/stripe", body });
}
