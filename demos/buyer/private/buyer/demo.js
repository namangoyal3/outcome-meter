// Shared state logic: all ticket IDs, transitions and timestamps are generated
// by user actions. This module never contacts Jira or any other helpdesk.
function makeTicketSimulator({now=()=>new Date(),newNumber=()=>Math.floor(100000000+Math.random()*900000000)}={}) {
  let row;
  const get=(key)=>{if(!row||key!==row.key)throw Error('Unknown demo ticket.');return structuredClone(row);};
  const move=(key,from,to)=>{
    if(get(key).status!==from)throw Error('That transition is not available.');
    row.changes.push({from,to,at:now().toISOString()});
    row.status=to;row.done=to==='Resolved';return get(key);
  };
  return {
    create(message){
      if(row)throw Error('This demo already has an active ticket.');
      if(typeof message!=='string'||message.trim().length<8||message.trim().length>320)throw Error('Use a synthetic message, 8–320 characters.');
      row={key:'DEMO-'+newNumber(),message:message.trim(),status:'Open',created:now().toISOString(),done:false,changes:[],source:'simulator'};
      return row.key;
    },
    read:get,
    start:(key)=>move(key,'Open','In progress'),
    resolve:(key)=>move(key,'In progress','Resolved'),
  };
}

const $ = (id) => document.getElementById(id);
const fmt = (cents) => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const date = (v) => v && Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleString() : 'Time not available';
let lastBill=null, draftReady=false;
let issue=null, ready={simulator:false,stripe:false}, passcode='', busy=false;
const note=(el,text)=>{ $(el).textContent=text; };
const link=(el,url)=>{ const l=$(el);l.hidden=!url;if(url)l.href=url; };
const sim=makeTicketSimulator();
let demoKey='', linked=false, state='';
async function api(url,method='GET',data={}) {
  if(url==='/api/health'){
    const health=await fetch(url,{cache:'no-store'}).then(r=>r.json()).catch(()=>({connected:false}));
    linked=health.connected===true;
    return {simulator:true,stripe:linked,draft:linked,hasTicket:false,hasDraft:false};
  }
  if(!linked){
    if(url==='/api/ticket'&&method==='POST'){demoKey=sim.create(data.message);return sim.read(demoKey);}
    if(url==='/api/ticket')return sim.read(demoKey);
    if(url==='/api/start')return sim.start(demoKey);
    if(url==='/api/resolve')return sim.resolve(demoKey);
    throw Error('Stripe Test is not connected.');
  }
  if(url==='/api/ticket'&&method==='GET')return issue;
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,state})});
  const v=await response.json();if(!response.ok)throw Error(v.error||'The operation could not be completed.');
  if(v.state)state=v.state;
  return v;
}
$('draft').onclick=()=>{if(!issue||!lastBill)return;note('draftText','Draft only: Please explain why demo ticket '+issue.key+' appears at '+fmt(lastBill.actualCents)+' when the agreed price is '+fmt(lastBill.expectedCents)+'.');$('draftText').hidden=false;};
function controls(){
  $('raise').disabled=busy||!ready.simulator||!!issue||ready.hasTicket;
  $('refresh').disabled=busy||(!issue&&!ready.hasTicket);
  $('start').disabled=busy||issue?.status!=='Open';
  $('resolve').disabled=busy||issue?.status!=='In progress';
  $('compare').disabled=busy||!issue||!ready.stripe||(ready.draft&&!draftReady);
  $('stageInvoice').hidden=!ready.draft;
  $('stageInvoice').disabled=busy||!issue?.done||draftReady;
}
function showIssue(i) {
  issue=i; note('lineTicket',i.key); note('lineStatus',i.status); note('ticketKey',i.key);note('ticketStatus',i.status);
  note('ticketHelp',i.done?'The simulated issue is resolved.':'This status comes from the ticket simulator.');
  link('jiraLink',i.url);
  const rows=[{title:'Ticket raised',time:i.created},...i.changes.map(c=>({title:c.from+' → '+c.to,time:c.at}))];
  $('timeline').replaceChildren(...rows.map(row=>{const li=document.createElement('li');li.textContent=row.title+' · '+date(row.time);return li;}));
}
function showCompare(b) {
  const valid=Number.isSafeInteger(b.actualCents);
  lastBill=valid?b:null;
  const diff=valid?b.actualCents-b.expectedCents:null;
  note('lineAmount',valid?fmt(b.actualCents):'—');
  note('lineStatus',!valid?'Unverified':diff===0?'Amount matches':'Needs review');
  note('queueExpected',fmt(b.expectedCents??500));
  note('queueActual',valid?fmt(b.actualCents):'—');
  note('variance',valid?fmt(diff):'—');
  note('auditState',!valid?'Unverified':diff===0?'Amount matches':'Needs review');
  note('queueNote',valid?'Ticket '+issue.key+' · '+(b.message||'Compare against the original Stripe line.'):b.message||'No matching Stripe line verified.');
  link('queueStripe',b.invoiceUrl);
  $('draft').hidden=!valid||!diff;
  $('draftText').hidden=true;
  $('comparison').dataset.alert=valid&&b.actualCents!==b.expectedCents?'true':'false';
  $('comparison').querySelector('b').textContent=b.title||'Stripe test result';
  $('comparison').querySelector('p').textContent=b.message||'No matched line verified.';
  link('stripeLink',b.invoiceUrl);
}
async function run(action) {
  if(busy)return;busy=true;controls();
  try{await action();}catch(e){note('connection',e.message);}finally{busy=false;controls();}
}
$('chat').addEventListener('submit',(ev)=>{ev.preventDefault();run(async()=>{
  note('connection','Creating your simulated ticket…');
  const i=await api('/api/ticket','POST',{message:$('message').value});
  showIssue(i);note('chatState','Created '+i.key+'.');
  note('connection','Ticket created in the internal simulator.');
});});
$('refresh').onclick=()=>run(async()=>{showIssue(await api('/api/ticket'));note('connection','Journey refreshed from the simulator.');});
$('start').onclick=()=>run(async()=>{showIssue(await api('/api/start','POST',{}));note('connection','Simulated review started.');});
$('resolve').onclick=()=>run(async()=>{showIssue(await api('/api/resolve','POST',{}));note('connection','Simulated resolution recorded.');});
$('stageInvoice').onclick=()=>run(async()=>{
  note('connection','Creating an isolated Stripe Test draft. Nothing will be sent or paid.');
  await api('/api/stage-invoice','POST',{});
  draftReady=true;showCompare(await api('/api/compare'));
  note('connection','Stripe Test draft created and checked. Nothing was sent or paid.');
});
$('compare').onclick=()=>run(async()=>{showCompare(await api('/api/compare'));note('connection','Compared the selected ticket against Stripe Test mode.');});
api('/api/health').then(x=>{
  ready=x;draftReady=x.hasDraft;
  const state=(ready.simulator?'Internal ticket simulator ready':'Simulator operator not configured')+' · '+(ready.stripe?'Stripe Test mode configured':'Stripe invoice not connected');
  note('connection',state+'.'); controls();
}).catch(()=>{note('connection','Provider proxy not running. Open the self-contained simulator to try the ticket flow.');controls();});
