const by=id=>document.getElementById(id);
const key='outcome-meter-northwind-refs-v1';
const baseline={'JIRA-4471':false,'JIRA-4472':false,'ZD-8823':true};
let refs={...baseline};
try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved&&typeof saved==='object'&&!Array.isArray(saved))for(const [id,v] of Object.entries(saved))if(/^[A-Z][A-Z0-9_]{1,15}-[0-9]{1,15}$/.test(id)&&typeof v==='boolean')refs[id]=v;}catch{}
const usd=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const northRefs=['JIRA-4471','JIRA-4472','ZD-8823',''];
const cov=()=>Math.round((+Boolean(refs['JIRA-4471'])+ +Boolean(refs['JIRA-4472']))*7500/240);
const proven=()=>usd((+Boolean(refs['JIRA-4471'])+ +Boolean(refs['JIRA-4472']))*7500);
const cell=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const persist=()=>{try{localStorage.setItem(key,JSON.stringify(refs));return true;}catch{return false;}};
const draw=()=>{
  if(by('refRows')){
    const rows=Object.entries(refs).sort(([a],[b])=>a.localeCompare(b)).map(([id,mine])=>{
      const tr=document.createElement('tr'), td=document.createElement('td'), toggle=cell('button',mine?'Mark not ours':'Confirm it is ours');toggle.className='secondary';toggle.setAttribute('aria-label',toggle.textContent+' · '+id);
      toggle.onclick=()=>{refs[id]=!mine;by('refMsg').textContent=persist()?'Reference updated for this browser.':'Updated for this tab only.';draw();by('refRows').querySelectorAll('button')[rows.indexOf(tr)]?.focus();};
      td.append(document.createTextNode((mine?'On file':'Not ours')+' '),toggle);tr.append(cell('th',id),td);return tr;
    });by('refRows').replaceChildren(...rows);
  }
  if(by('northProven')){by('northProven').textContent=proven();by('northCoverage').textContent=cov()+'%';}
  document.querySelectorAll('[data-line]').forEach(row=>{
    const i=Number(row.dataset.line), trusted=i<2&&refs[northRefs[i]]===true;const badge=row.querySelector('[data-verdict] .badge');
    badge.textContent=trusted?'Proven':i===3?'Partly proven':'Unproven';badge.className='badge '+(trusted?'good':i===3?'neutral':'amber');
    row.querySelector('[data-question]').onclick=()=>{const msg=by('question');msg.textContent='Draft only: Northwind Agents, please clarify '+(northRefs[i]||'the line without a reference')+' ('+(i<2?'$75.00':'$45.00')+'). '+(i<2?(trusted?'We recognize the reference and would like to review the outcome evidence.':'We have not confirmed this reference belongs to us.'):(i===2?'There is no vendor record for this charge.':'The evidence records a different amount.'));msg.hidden=false;};
  });
  for(const el of document.querySelectorAll('[data-northwind-proven]'))el.textContent=proven();
  for(const el of document.querySelectorAll('[data-northwind-coverage]'))el.textContent=cov()+'%';
};
by('filter')?.addEventListener('input',ev=>{const needle=ev.target.value.trim().toLowerCase();const rows=[...document.querySelectorAll('[data-search]')];for(const r of rows)r.hidden=!r.dataset.search.toLowerCase().includes(needle);by('empty').hidden=rows.some(r=>!r.hidden);});
by('refForm')?.addEventListener('submit',ev=>{
 ev.preventDefault();const ids=by('refs').value.toUpperCase().split(/[,\s]+/).filter(Boolean);if(!ids.length||ids.some(id=>!/^[A-Z][A-Z0-9_]{1,15}-[0-9]{1,15}$/.test(id))||new Set([...Object.keys(refs),...ids]).size>100){by('refMsg').textContent='Enter valid issue IDs such as JIRA-4471 (up to 100).';return;}
 for(const id of ids)refs[id]=true;by('refMsg').textContent=persist()?'References saved. Northwind example re-checked.':'Re-checked in this tab only.';by('refs').value='';draw();
});
draw();
