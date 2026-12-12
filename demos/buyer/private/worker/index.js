
const target='https://api.stripe.com/v1/';
const modeTag='outcome_meter_buyer_mismatch';
const isTestKey=(v)=>/^(sk|rk)_test_[A-Za-z0-9_]+$/.test(v||'');
const isCustomer=(v)=>/^cus_[A-Za-z0-9]+$/.test(v||'');
export const canDraft=(env)=>env.STRIPE_DRAFT_TEST_ONLY==='yes'&&isTestKey(env.STRIPE_TEST_DRAFT_KEY)&&isCustomer(env.STRIPE_TEST_CUSTOMER_ID);

export async function createPriceCheckDraft(env,issueKey,http=fetch) {
  if(!canDraft(env)||!/^[A-Z][A-Z0-9_]{1,11}-[1-9][0-9]*$/.test(issueKey))throw Error('Isolated Ticket simulator and Stripe Test setup required.');
  const customer=env.STRIPE_TEST_CUSTOMER_ID;
  const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([env.OUTCOME_DEMO_SCOPE,customer,issueKey])))),x=>x.toString(16).padStart(2,'0')).join('').slice(0,32);
  const chargeId='om_test_'+fingerprint;
  const publish=async(path,params,suffix)=>{
    const res=await http(target+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+env.STRIPE_TEST_DRAFT_KEY,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':chargeId+'_'+suffix,'Stripe-Version':'2026-11-18.endive'},
      body:new URLSearchParams(params)});
    if(!res.ok)throw Error('Stripe Test draft request failed.');
    return res.json();
  };
  const invoice=await publish('invoices',{
    customer,auto_advance:'false',collection_method:'send_invoice',days_until_due:'30',pending_invoice_items_behavior:'exclude',
    description:'Outcome Meter demo only. Do not finalize, send, or pay.',
    'metadata[outcome_demo]':modeTag,'metadata[outcome_ticket_key]':issueKey,
  },'draft');
  if(!/^in_[A-Za-z0-9]+$/.test(invoice?.id)||invoice.livemode!==false||invoice.status!=='draft'||
      invoice.auto_advance!==false||invoice.customer!==customer||invoice.metadata?.outcome_demo!==modeTag)throw Error('Returned invoice was not the isolated Stripe Test draft.');
  const item=await publish('invoiceitems',{
    customer,invoice:invoice.id,amount:'400',currency:'usd',
    description:'Synthetic resolved support outcome · '+issueKey+' · intentionally priced $1 below contract',
    'metadata[outcome_charge_id]':chargeId,'metadata[outcome_ticket_key]':issueKey,
  },'line');
  if(item?.livemode!==false||item.invoice!==invoice.id||item.amount!==400||item.currency!=='usd'||
      item.metadata?.outcome_ticket_key!==issueKey||item.metadata?.outcome_charge_id!==chargeId)throw Error('Stripe did not verify the synthetic test item.');
  return {invoiceId:invoice.id,chargeId};
}

const API = "https://api.stripe.com";
const API_VERSION = "2026-11-18.endive";
const CONTRACT_CENTS = 500;
const STAGE_TAG = "outcome_meter_buyer_mismatch";
const INVOICE_STATES = new Set(["draft", "open", "paid", "uncollectible", "void"]);
const valid = (v, re) => typeof v === "string" && re.test(v);
const cases = (status, reason) => ({ status, reason, source: "stripe_test_mode", expectedAmountMinor: CONTRACT_CENTS, currency: "usd" });

async function stripeRead(path, key, fetcher) {
  let res;
  try {
    res = await fetcher(API + path, {
      method: "GET", redirect: "error",
      headers: { Authorization: "Bearer " + key, "Stripe-Version": API_VERSION },
    });
  } catch {
    throw new Error("Stripe Test mode is unavailable.");
  }
  if (!res.ok) throw new Error("Stripe Test mode returned HTTP " + res.status + ".");
  try { return await res.json(); } catch { throw new Error("Stripe Test mode returned an unreadable response."); }
}

/**
 * Compare one single-unit, pre-tax USD line in an isolated Stripe Test invoice.
 * identifiers must come from a server-owned Jira/charge correlation, not the browser.
 * This function performs only Stripe GET requests; it never generates invoice data.
 */
export async function reconcileStagedStripeInvoice(env, { invoiceId, customerId, issueKey, chargeId }, fetcher = fetch) {
  const { STRIPE_SECRET_KEY: key, STRIPE_ACCOUNT_ID: accountId } = env;
  if (!valid(key, /^(?:rk|sk)_test_[A-Za-z0-9_]+$/) || !valid(accountId, /^acct_[A-Za-z0-9]+$/)) {
    return cases("unverified", "Stripe Test mode credentials and account are required.");
  }
  if (!valid(invoiceId, /^in_[A-Za-z0-9]+$/) || !valid(customerId, /^cus_[A-Za-z0-9]+$/) ||
      !valid(issueKey, /^[A-Z][A-Z0-9_]{0,29}-[1-9]\d{0,11}$/) || !valid(chargeId, /^[A-Za-z0-9_.:-]{1,120}$/)) {
    return cases("unverified", "Exact Stripe invoice, customer, demo ticket, and charge identifiers are required.");
  }
  const path = "/v1/invoices/" + invoiceId;
  const invoice = await stripeRead(path, key, fetcher);
  if (invoice.id !== invoiceId || invoice.livemode !== false ||
      invoice.customer !== customerId || invoice.currency !== "usd" ||
      invoice.metadata?.outcome_demo !== STAGE_TAG || !INVOICE_STATES.has(invoice.status)) {
    return cases("unverified", "The invoice was not verified as the expected staged USD Stripe Test invoice.");
  }
  const invoiceLink = "https://dashboard.stripe.com/" + accountId + "/test/invoices/" + invoiceId;
  const detail = { invoiceId, invoiceLink, invoiceStatus: invoice.status, issueKey, chargeId };
  let cursor, matched;
  const seen = new Set();
  for (let page = 0; page < 10; page++) {
    const query = new URLSearchParams({ limit: "100" });
    if (cursor) query.set("starting_after", cursor);
    const batch = await stripeRead(path + "/lines?" + query, key, fetcher);
    if (!Array.isArray(batch.data) || typeof batch.has_more !== "boolean") {
      return { ...cases("unverified", "Stripe did not return a complete invoice line list."), ...detail };
    }
    for (const line of batch.data) {
      if (!valid(line?.id, /^il_[A-Za-z0-9_]+$/) || seen.has(line.id)) {
        return { ...cases("unverified", "Stripe returned inconsistent line pagination."), ...detail };
      }
      seen.add(line.id);
      if (line.metadata?.outcome_charge_id !== chargeId) continue;
      if (matched || line.metadata?.outcome_ticket_key !== issueKey) {
        return { ...cases("unverified", "The Stripe charge is duplicated or tied to a different demo ticket."), ...detail };
      }
      matched = line;
    }
    if (!batch.has_more) {
      if (!matched || matched.invoice !== invoiceId || matched.livemode !== false || matched.currency !== "usd" ||
          matched.quantity !== 1 || !Number.isSafeInteger(matched.amount) || matched.amount < 0) {
        return { ...cases("unverified", "No valid, exact one-unit Stripe Test line matched the issue and charge."), ...detail };
      }
      const delta = matched.amount - CONTRACT_CENTS;
      return {
        ...cases(delta === 0 ? "matched" : "mismatch", delta === 0 ? "The Stripe line agrees with the contract." : "The exact Stripe line differs from the contract."),
        ...detail, lineId: matched.id, actualAmountMinor: matched.amount, differenceMinor: delta,
        direction: delta < 0 ? "under" : delta > 0 ? "over" : "none",
        evidenceLabel: invoice.status === "draft" ? "Draft Stripe Test invoice line; not issued or paid" : "Stripe Test invoice line (" + invoice.status + "); no real payment",
      };
    }
    if (batch.data.length === 0) return { ...cases("unverified", "Stripe returned incomplete pagination."), ...detail };
    cursor = batch.data.at(-1).id;
  }
  return { ...cases("unverified", "Stripe invoice line pagination exceeded the verification limit."), ...detail };
}

export async function reconcile({env,issueKey}) {
  const result=await reconcileStagedStripeInvoice({...env,STRIPE_SECRET_KEY:env.STRIPE_TEST_KEY},{
    invoiceId:env.STRIPE_TEST_INVOICE_ID,customerId:env.STRIPE_TEST_CUSTOMER_ID,issueKey,chargeId:env.OUTCOME_TEST_CHARGE_ID
  });
  return {
    expectedCents:result.expectedAmountMinor,
    actualCents:result.actualAmountMinor,
    title:result.status==='mismatch'?'Price discrepancy':result.status==='matched'?'Price matches':'Not verified',
    message:result.evidenceLabel?result.reason+' '+result.evidenceLabel:result.reason,
    invoiceUrl:result.invoiceLink,
  };
}

const csrf=(r)=>r.headers.get('origin')===new URL(r.url).origin;
const encoder=new TextEncoder();
const unix=()=>Math.floor(Date.now()/1000);
const b64=(bytes)=>btoa(Array.from(new Uint8Array(bytes), b=>String.fromCharCode(b)).join('')).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
const bytes=(s)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
const keyFor=(secret)=>crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const hdr={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'"};
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{...hdr,'Content-Type':'application/json; charset=utf-8'}});
const fail=(m,s)=>json({error:m},s);
const expHours=3600;
async function seal(record,identity,secret){
  const state=b64(encoder.encode(JSON.stringify({record,identity,expires:unix()+expHours})));
  const mac=await crypto.subtle.sign('HMAC',await keyFor(secret),encoder.encode(state));
  return state+'.'+b64(mac);
}
async function unseal(state,identity,secret){
  if(typeof state!=='string'||state.length>3200||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(state))return null;
  const [raw,mac]=state.split('.');
  try{
    if(!await crypto.subtle.verify('HMAC',await keyFor(secret),bytes(mac),encoder.encode(raw)))return null;
    const x=JSON.parse(new TextDecoder().decode(bytes(raw)));
    return x.identity===identity&&x.expires>unix()?x.record:null;
  }catch{return null;}
}
const testKey=(x)=>/^(rk|sk)_test_[A-Za-z0-9_]+$/.test(x??'');
const isConfigured=(env)=>typeof env.DEMO_SESSION_SECRET==='string'&&env.DEMO_SESSION_SECRET.length>=32&&canDraft(env)&&testKey(env.STRIPE_TEST_KEY)&&/^acct_[A-Za-z0-9]+$/.test(env.STRIPE_ACCOUNT_ID??'')&&!!env.OUTCOME_DEMO_SCOPE;
const view=(r)=>({key:r.key,created:r.created,status:r.status,done:r.status==='Resolved',changes:r.changes});
async function result(r,identity,env,status=200){
  return json({...view(r),state:await seal(r,identity,env.DEMO_SESSION_SECRET)},status);
}
const current=()=>new Date().toISOString();
export function createRuntime(files,provider={draft:createPriceCheckDraft,compare:reconcile}){
  return {async fetch(request,env={}){
    const path=new URL(request.url).pathname;
    if(Object.prototype.hasOwnProperty.call(files,path)&&request.method==='GET')return new Response(files[path][0],{headers:{...hdr,'Content-Type':files[path][1]}});
    if(path==='/api/health'&&request.method==='GET')return json({connected:isConfigured(env)&&!!request.headers.get('oai-authenticated-user-id')});
    const routes=new Set(['/api/ticket','/api/start','/api/resolve','/api/stage-invoice','/api/compare']);
    if(!routes.has(path)||request.method!=='POST')return fail('Not found.',404);
    const identity=request.headers.get('oai-authenticated-user-id');
    if(!identity||!csrf(request))return fail('Open the private staging site directly.',403);
    if(!isConfigured(env))return fail('Stripe Test settings are not connected.',503);
    if(!/^application\/json(?:;|$)/.test(request.headers.get('content-type')??''))return fail('Expected JSON.',400);
    let body;try{
      const reader=request.body.getReader();
      let size=0;const chunks=[];
      for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4600){await reader.cancel();return fail('Request too large.',413);}chunks.push(value);}
      body=JSON.parse(await new Blob(chunks).text());
      if(!body||Array.isArray(body)||typeof body!=='object')throw Error();
    }catch{return fail('Invalid JSON.',400);}
    try{
      if(path==='/api/ticket'){
        if(body.state)return fail('Start a new browser session for a new ticket.',409);
        const m=typeof body.message==='string'?body.message.trim():'';
        if(m.length<8||m.length>320)return fail('Use synthetic details, 8–320 characters.',400);
        const id=crypto.getRandomValues(new Uint32Array(1))[0];
        return result({key:'DEMO-'+(id+1),status:'Open',created:current(),changes:[]},identity,env,201);
      }
      const r=await unseal(body.state,identity,env.DEMO_SESSION_SECRET);
      if(!r)return fail('Ticket session expired or invalid.',400);
      if(path==='/api/start'||path==='/api/resolve'){
        const from=path==='/api/start'?'Open':'In progress';
        const to=path==='/api/start'?'In progress':'Resolved';
        if(r.status!==from)return fail('This ticket transition is not available.',409);
        r.changes.push({from,to,at:current()});r.status=to;
        return result(r,identity,env);
      }
      if(r.status!=='Resolved')return fail('Resolve the simulated ticket first.',409);
      if(path==='/api/stage-invoice'){
        if(!r.draft)r.draft=await provider.draft(env,r.key);
        return json({staged:true,state:await seal(r,identity,env.DEMO_SESSION_SECRET)},201);
      }
      if(!r.draft)return fail('Stage the Stripe Test draft first.',409);
      return json(await provider.compare({env:{...env,STRIPE_TEST_INVOICE_ID:r.draft.invoiceId,OUTCOME_TEST_CHARGE_ID:r.draft.chargeId},issueKey:r.key}));
    }catch{return fail('The provider did not confirm the operation. Check Stripe Test mode before retrying.',502);}
  }};
}

import {files} from '../buyer/pages.mjs';
export default createRuntime(files);
