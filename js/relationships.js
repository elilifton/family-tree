/* Relationship form and list. */
function fillSelect(sel,placeholder){
  const opts=DB.people.slice().sort((a,b)=>shortName(a).localeCompare(shortName(b)))
    .map(p=>`<option value="${p.id}">${escapeHtml(shortName(p))}${p.born?' · '+escapeHtml(p.born):''}</option>`).join('');
  sel.innerHTML=(placeholder?`<option value="">${placeholder}</option>`:'')+opts;
}
function syncRelLabels(){
  const t=document.getElementById('rType').value;
  document.getElementById('rBlabel').textContent=(t==='parent')?'child':'and';
  document.getElementById('rYearWrap').style.display=(t==='parent')?'none':'';
  document.getElementById('relHint').textContent=(t==='parent')
    ?'Parent → child. Add one link per child, per parent.'
    :'Couples are mutual — add once. Year is optional. Current unions draw solid; past unions draw dashed.';
}
function addRel(){
  const a=document.getElementById('rA').value,b=document.getElementById('rB').value,type=document.getElementById('rType').value;
  const year=document.getElementById('rYear').value.trim();
  if(!a||!b){ toast('Pick two people.'); return; }
  if(a===b){ toast('A person can’t be linked to themselves.'); return; }
  const dup=DB.rels.some(r=>r.type===type&&((r.a===a&&r.b===b)||(type.startsWith('partner')&&r.a===b&&r.b===a)));
  if(dup){ toast('That link already exists.'); return; }
  if(type==='parent'&&DB.rels.some(r=>r.type==='parent'&&r.a===b&&r.b===a)){ toast('That would make a parent their own child.'); return; }
  const rec={id:uid(),type,a,b}; if(type.startsWith('partner')&&year) rec.year=year;
  DB.rels.push(rec); document.getElementById('rYear').value=''; touchDB(); renderAll(); toast('Linked.');
}
function removeRel(id){ DB.rels=DB.rels.filter(r=>r.id!==id); touchDB(); renderAll(); }
function renderRels(){
  fillSelect(document.getElementById('rA'),'— choose —');
  fillSelect(document.getElementById('rB'),'— choose —'); syncRelLabels();
  document.getElementById('relCount').textContent=DB.rels.length;
  const list=document.getElementById('relList');
  if(DB.rels.length===0){ list.innerHTML=`<div class="empty"><h3>No links yet</h3><p>Connect two people above. You need at least two people first.</p></div>`; return; }
  list.innerHTML=DB.rels.map(r=>{
    const A=shortName(byId(r.a)),B=shortName(byId(r.b));
    const verb=r.type==='parent'?'is the parent of':r.type==='partner-married'?'is married to':r.type==='partner-divorced'?'is divorced from':r.type==='partner-separated'?'is separated from':'is the partner of';
    const yr=r.year?` <span class="verb">(${escapeHtml(r.year)})</span>`:'';
    return `<div class="rel-item"><span class="who">${escapeHtml(A)}</span><span class="verb">${verb}</span><span class="who">${escapeHtml(B)}</span>${yr}<button class="ghost tiny" style="margin-left:auto" onclick="removeRel('${r.id}')">Remove</button></div>`;
  }).join('');
}
