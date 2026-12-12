import test from 'node:test';
import assert from 'node:assert/strict';
import {buyerWalkthrough,BUYER_WALKTHROUGH as base} from '../lib/buyer-walkthrough.mjs';

test('viewer lands in the buyer workspace and can open every isolated screen',()=>{
 for(const [path,text] of [
  ['',/Invoice inbox/], ['/refs',/Buyer references/], ['/ledger',/Vendor ledger/],
  ['/invoice/INV-2026-11-NORTHWIND',/JIRA-4471/],
  ['/invoice/stripe-test-demo',/Reveal billing example/], ['/demo.js',/makeTicketSimulator/],
 ]){
  const r=buyerWalkthrough(base+path,'GET');
  assert.equal(r.status,200);
  assert.match(r.body,text);
  assert.doesNotMatch(r.body,/dashboard\.stripe\.com|rk_test_|sk_test_|stageInvoice|\/api\/stage-invoice/);
  assert.match(r.headers['Content-Security-Policy'],/connect-src 'none'/);
 }
 assert.match(buyerWalkthrough(base,'GET').body,/href="\/buyer\/walkthrough\/invoice\/stripe-test-demo"/);
});

test('does not mount or shadow existing buyer or private invoice routes',()=>{
 for(const path of ['/buyer','/buyer/refs','/buyer/ledger','/api/stage-invoice','/buyer/walkthrough-extra'])assert.equal(buyerWalkthrough(path,'GET'),null);
 assert.equal(buyerWalkthrough(base+'/api/stage-invoice','GET').status,404);
 assert.equal(buyerWalkthrough(base+'/invoice/stripe-test-demo','POST').status,405);
 assert.equal(buyerWalkthrough(base,'HEAD').body,null);
});
