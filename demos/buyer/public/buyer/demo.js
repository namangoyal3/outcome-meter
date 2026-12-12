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


const $=id=>document.getElementById(id);
const sim=makeTicketSimulator();
let issue=null, shown=false;
const set=(id,v)=>{$(id).textContent=v;};
const show=row=>{
 issue=row;
 set('ticketKey',row.key);set('ticketStatus',row.status);set('lineTicket',row.key);
 set('lineStatus',row.done?'Ready for example':row.status);
 const steps=[['Ticket raised',row.created],...row.changes.map(c=>[c.from+' → '+c.to,c.at])];
 const list=steps.map(([label,at])=>Object.assign(document.createElement('li'),{textContent:label+' · '+new Date(at).toLocaleString()}));
 $('timeline').replaceChildren(...list);
 $('raise').disabled=true;$('start').disabled=row.status!=='Open';$('resolve').disabled=row.status!=='In progress';$('showExample').disabled=!row.done||shown;
};
$('chat').addEventListener('submit',e=>{e.preventDefault();try{const id=sim.create($('message').value);show(sim.read(id));set('chatState','Created '+id+' in this browser.');set('connection','Ticket simulation only.');}catch(err){set('connection',err.message);}});
$('start').onclick=()=>show(sim.start(issue.key));
$('resolve').onclick=()=>show(sim.resolve(issue.key));
$('showExample').onclick=()=>{
 if(!issue?.done||shown)return;shown=true;
 set('auditState','Example discrepancy');set('queueActual','$4.00');set('variance','−$1.00');
 set('queueNote','Stripe Test showed an unsent $4.00 draft in a separate manual test. No Stripe invoice was created or matched to this ticket.');
 set('lineAmount','$4.00 (separate example)');set('lineStatus','Example only');
 set('connection','Expected $5.00; example $4.00; difference −$1.00.');
 $('showExample').disabled=true;$('draft').hidden=false;
};
$('draft').onclick=()=>{if(!shown)return;set('draftText','Sample draft, not sent: Could you explain the $4.00 line against our agreed $5.00 outcome price? Please attach the evidence for the charge.');$('draftText').hidden=false;};
