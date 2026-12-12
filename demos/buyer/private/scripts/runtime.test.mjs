import test from 'node:test';
import assert from 'node:assert/strict';
import live,{createRuntime} from '../worker/index.js';
const site='https://demo.example';
const env={DEMO_SESSION_SECRET:'local-test-only-long-hmac-key-value',STRIPE_DRAFT_TEST_ONLY:'yes',STRIPE_TEST_DRAFT_KEY:'rk_test_dummy',STRIPE_TEST_KEY:'rk_test_dummy',STRIPE_TEST_CUSTOMER_ID:'cus_OnlyTest',STRIPE_ACCOUNT_ID:'acct_ConfigTest',OUTCOME_DEMO_SCOPE:'test-only'};
const req=(path,body,user='owner',origin=site)=>new Request(site+path,{method:body?'POST':'GET',headers:{...(user?{'oai-authenticated-user-id':user}:{}),origin,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
test('unconfigured staging renders the UI without enabling real billing',async()=>{
 const health=await live.fetch(req('/api/health'),{});assert.deepEqual(await health.json(),{connected:false});
 assert.match(await (await live.fetch(req('/'),{})).text(),/Invoice inbox/);
 assert.match(await (await live.fetch(req('/demo.js'),{})).text(),/function makeTicketSimulator/);
 assert.equal((await live.fetch(req('/api/ticket',{message:'Synthetic support request'}),{})).status,503);
});
test('single ticket flows through a signed server session to the matching draft, owner only',async()=>{
 let draftCalls=0;let madeFrom;
 const run=createRuntime({},{
   draft:async(e,issue)=>{draftCalls++;madeFrom=issue;return{invoiceId:'in_Bound',chargeId:'only-this'};},
   compare:async({env,issueKey})=>{assert.equal(env.STRIPE_TEST_INVOICE_ID,'in_Bound');assert.equal(issueKey,madeFrom);return{expectedCents:500,actualCents:400};}
 });
 const ask=(path,data,user,origin)=>run.fetch(req(path,data,user,origin),env);
 const open=await ask('/api/ticket',{message:'Synthetic support request'}).then(r=>r.json());assert.match(open.key,/^DEMO-/);
 assert.equal((await ask('/api/start',{state:open.state},'someone')).status,400);
 assert.equal((await ask('/api/start',{state:open.state},'owner','https://outer.example')).status,403);
 assert.equal((await ask('/api/start',{state:open.state+'zzz'})).status,400);
 assert.equal((await ask('/api/stage-invoice',{state:open.state})).status,409);
 const progress=await ask('/api/start',{state:open.state}).then(r=>r.json());assert.equal(progress.status,'In progress');
 const resolved=await ask('/api/resolve',{state:progress.state}).then(r=>r.json());assert.equal(resolved.status,'Resolved');
 const draft=await ask('/api/stage-invoice',{state:resolved.state}).then(r=>r.json());assert.equal(draft.staged,true);
 assert.equal((await ask('/api/stage-invoice',{state:draft.state})).status,201);assert.equal(draftCalls,1);
 assert.deepEqual(await ask('/api/compare',{state:draft.state}).then(r=>r.json()),{expectedCents:500,actualCents:400});
});

test('buyer inbox leads to a shared invoice detail layout and isolates demo data', async()=>{
 const html=async path=>{const r=await live.fetch(req(path),{});assert.equal(r.status,200);return r.text();};
 const inbox=await html('/buyer');
 const regular=await html('/buyer/invoice/INV-2026-11-NORTHWIND');
 const demo=await html('/buyer/invoice/stripe-test-demo');
 const references=await html('/buyer/refs');
 const ledger=await html('/buyer/ledger');
 for(const p of [inbox,regular,demo,references,ledger]){
   assert.match(p,/aria-label="Buyer navigation"/);
   assert.match(p,/href="\/buyer\/refs"/);
   assert.match(p,/href="\/buyer\/ledger"/);
   assert.match(p,/href="\/buyer.css"/);
 }
 assert.match(inbox,/href="\/buyer\/invoice\/stripe-test-demo">Run demo/);
 assert.match(inbox,/href="https:\/\/outcome-meter.namangoyal.workers.dev\/buyer\/import"/);
 for(const invoice of [regular,demo]){assert.match(invoice,/>Billing summary</);assert.match(invoice,/>Outcome lines</);}
 assert.doesNotMatch(regular,/stageInvoice|demo\.js/);
 assert.doesNotMatch(references,/stageInvoice|demo\.js/);
 assert.doesNotMatch(ledger,/stageInvoice|demo\.js|\$4\.00/);
 assert.match(regular,/JIRA-4471/);
 assert.match(demo,/id="timeline"/);
 assert.match(demo,/id="stageInvoice"/);
 assert.match(demo,/it never sends|never sends or pays/i);
 assert.match(demo,/Verify in Stripe/);
 assert.equal((await live.fetch(req('/constructor'),{})).status,404);
});
