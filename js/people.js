/* People list, add/edit form, detail view, inline add-relative. */
let editPhoto=null;  // holds the in-progress profile photo (data URL) while editing
function openPerson(id){
  document.getElementById('pid').value=id||'';
  const p=id?byId(id):{};
  ['first','last','maiden','born','died','bplace','dplace','contact','notes'].forEach(k=>{document.getElementById('f_'+k).value=p[k]||'';});
  document.getElementById('f_gender').value=p.gender||'';
  document.getElementById('f_gallery').value=(p.gallery||[]).join('\n');
  // life status: living (no died), deceased (died set), or explicitly unknown
  const status = p.lifeUnknown ? 'unknown' : (p.died ? 'deceased' : 'living');
  document.getElementById('f_status').value=status;
  // "Unknown" is stored as '?' in a field; reflect that as the checkbox, blank the text
  ['born','died','bplace','dplace'].forEach(k=>{
    const unk = (p[k]||'')==='?';
    const cb=document.getElementById('f_'+k+'_unk'); if(cb) cb.checked=unk;
    if(unk) document.getElementById('f_'+k).value='';
  });
  editPhoto=p.photo||null;
  renderAvatarPreview();
  document.getElementById('modalTitle').textContent=id?'Edit person':'Add person';
  document.getElementById('delBtn').style.visibility=id?'visible':'hidden';
  document.getElementById('detailScrim').classList.remove('open');
  document.getElementById('scrim').classList.add('open');
  onStatusChange();       // show/hide Died row + set place label
  syncUnknownFields();
  document.getElementById('f_first').focus();
}
// show the Died row only when Deceased; label the second place field by status
function onStatusChange(){
  const st=document.getElementById('f_status').value;
  document.getElementById('diedRow').style.display = st==='deceased' ? '' : 'none';
  const lbl=document.getElementById('dplaceLabel');
  if(lbl) lbl.textContent = st==='deceased' ? 'Place of death' : 'Place of residence';
}
// a "Unknown" checkbox greys out and clears its text field
function toggleUnknown(k){ syncUnknownFields(); }
function syncUnknownFields(){
  ['born','died','bplace','dplace'].forEach(k=>{
    const cb=document.getElementById('f_'+k+'_unk'); const inp=document.getElementById('f_'+k);
    if(!cb||!inp) return;
    inp.disabled=cb.checked;
    inp.style.opacity=cb.checked?0.5:1;
    if(cb.checked) inp.value='';
  });
}
function renderAvatarPreview(){
  const box=document.getElementById('avatarPreview');
  const clr=document.getElementById('photoClearBtn');
  if(editPhoto){ box.innerHTML=`<img src="${editPhoto}" alt="">`; clr.style.display=''; }
  else { box.innerHTML=`<span id="avatarPlaceholder">+ Photo</span>`; clr.style.display='none'; }
}
function clearPhoto(){ editPhoto=null; renderAvatarPreview(); }
function onPhotoPicked(e){
  const file=e.target.files[0]; if(!file)return;
  const r=new FileReader();
  r.onload=()=>downscaleImage(r.result,256,dataUrl=>{ editPhoto=dataUrl; renderAvatarPreview(); });
  r.readAsDataURL(file); e.target.value='';
}
// Downscale an image to maxDim px (longest side) as JPEG, to keep the file small.
function downscaleImage(src,maxDim,cb){
  const img=new Image();
  img.onload=()=>{
    let {width:w,height:h}=img;
    const scale=Math.min(1,maxDim/Math.max(w,h));
    w=Math.round(w*scale); h=Math.round(h*scale);
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    c.getContext('2d').drawImage(img,0,0,w,h);
    try{ cb(c.toDataURL('image/jpeg',0.82)); }catch{ cb(src); }
  };
  img.onerror=()=>cb(src);
  img.src=src;
}
function closeModal(){
  // If the user opened a freshly-created relative stub and cancelled without
  // naming them, roll back the empty stub and its link so we don't leave a blank.
  if(pendingNewPersonId){
    const p=byId(pendingNewPersonId);
    // A stub counts as "unfilled" if it has no first name AND no notes/dates —
    // the auto-filled surname alone doesn't count as the user having named them.
    if(p && !p.first && !p.born && !p.died && !p.notes && !p.contact){
      DB.people=DB.people.filter(x=>x.id!==pendingNewPersonId);
      DB.rels=DB.rels.filter(r=>r.a!==pendingNewPersonId&&r.b!==pendingNewPersonId);
      touchDB(); renderAll();
    }
    pendingNewPersonId=null;
  }
  document.getElementById('scrim').classList.remove('open');
}
function savePerson(){
  const id=document.getElementById('pid').value;
  const get=k=>document.getElementById('f_'+k).value.trim();
  if(!get('first')&&!get('last')){ toast('Give the person at least a first or last name.'); return; }
  const gallery=get('gallery').split('\n').map(s=>s.trim()).filter(Boolean);
  const gender=document.getElementById('f_gender').value;
  const status=document.getElementById('f_status').value;
  // encode a field: '?' if its Unknown box is ticked, else the typed value
  const fld=k=>document.getElementById('f_'+k+'_unk').checked ? '?' : get(k);
  const born=fld('born'), bplace=fld('bplace'), dplace=fld('dplace');
  // died: only meaningful when Deceased. Deceased + unknown date => '?'. Living/Unknown => ''
  let died='';
  if(status==='deceased') died = document.getElementById('f_died_unk').checked ? '?' : get('died') || '?';
  const lifeUnknown = status==='unknown';
  const rec={first:get('first'),last:get('last'),maiden:get('maiden'),born,died,
    bplace,dplace,contact:get('contact'),notes:get('notes'),gender,lifeUnknown,
    photo:editPhoto||'',gallery};
  if(id){ Object.assign(byId(id),rec); } else { rec.id=uid(); DB.people.push(rec); }
  pendingNewPersonId=null;   // a saved stub is now a real person; don't roll back
  closeModal(); touchDB(); renderAll(); toast('Saved.');
}
let lastDeleted=null;   // {people:[...], rels:[...]} for one-step undo
function deletePerson(){
  const id=document.getElementById('pid').value; if(!id)return;
  if(!confirm('Delete this person and all their relationship links?'))return;
  const person=byId(id);
  const removedRels=DB.rels.filter(r=>r.a===id||r.b===id);
  lastDeleted={people:[person],rels:removedRels};
  DB.people=DB.people.filter(p=>p.id!==id);
  DB.rels=DB.rels.filter(r=>r.a!==id&&r.b!==id);
  closeModal(); touchDB(); renderAll();
  showUndoToast(`Deleted ${shortName(person)}.`);
}
function undoDelete(){
  if(!lastDeleted)return;
  DB.people.push(...lastDeleted.people);
  DB.rels.push(...lastDeleted.rels);
  lastDeleted=null; touchDB(); renderAll(); toast('Restored.');
}
function relsFor(id){
  const parents=[],children=[],partners=[];
  DB.rels.forEach(r=>{
    if(r.type==='parent'){ if(r.b===id)parents.push(byId(r.a)); if(r.a===id)children.push(byId(r.b)); }
    else if(r.type.startsWith('partner')){
      if(r.a===id)partners.push({p:byId(r.b),status:r.type.split('-')[1]});
      if(r.b===id)partners.push({p:byId(r.a),status:r.type.split('-')[1]});
    }
  });
  return {parents,children,partners,siblings:siblingsOf(id)};
}
// Like relsFor, but every entry carries the underlying rel record's id (rid)
// and, for partners, the stored year — so the detail view can edit/remove the
// exact link. Kept separate so relsFor's callers and the export stay clean.
function editableRelsFor(id){
  const parents=[],children=[],partners=[];
  DB.rels.forEach(r=>{
    if(r.type==='parent'){
      if(r.b===id){ const x=byId(r.a); if(x)parents.push({p:x,rid:r.id}); }
      if(r.a===id){ const x=byId(r.b); if(x)children.push({p:x,rid:r.id}); }
    }else if(r.type.startsWith('partner')){
      if(r.a===id){ const x=byId(r.b); if(x)partners.push({p:x,status:r.type.split('-')[1],rid:r.id,year:r.year||''}); }
      if(r.b===id){ const x=byId(r.a); if(x)partners.push({p:x,status:r.type.split('-')[1],rid:r.id,year:r.year||''}); }
    }
  });
  return {parents,children,partners};
}
// Siblings are COMPUTED, never stored: anyone who shares at least one parent.
// (Half-siblings share one; full siblings share both — we show all who share any.)
function siblingsOf(id){
  const myParents=DB.rels.filter(r=>r.type==='parent'&&r.b===id).map(r=>r.a);
  if(!myParents.length) return [];
  const sibIds=new Set();
  DB.rels.forEach(r=>{ if(r.type==='parent'&&myParents.includes(r.a)&&r.b!==id) sibIds.add(r.b); });
  return [...sibIds].map(byId).filter(Boolean);
}
function renderPeople(){
  const q=document.getElementById('search').value.toLowerCase();
  const list=DB.people.filter(p=>(fullName(p)+' '+(p.bplace||'')+' '+(p.dplace||'')+' '+(p.contact||'')+' '+(p.notes||'')).toLowerCase().includes(q))
    .sort((a,b)=>shortName(a).localeCompare(shortName(b)));
  document.getElementById('peopleCount').textContent=DB.people.length;
  const area=document.getElementById('peopleArea');
  if(DB.people.length===0){
    area.innerHTML=`<div class="empty"><h3>No one here yet</h3><p>Add the first family member to begin.</p><button class="primary" onclick="openPerson()">+ Add the first person</button></div>`;
    return;
  }
  area.innerHTML=`<div class="cards">${list.map(p=>{
    const {parents,children,partners,siblings}=relsFor(p.id); const ls=lifespan(p); let rels='';
    if(parents.length)rels+=`<div><b>Parents:</b> ${parents.map(x=>shortName(x)).join(', ')}</div>`;
    if(partners.length)rels+=`<div>${partners.map(pt=>`<span class="pill ${pt.status==='married'?'m':(pt.status==='divorced'||pt.status==='separated')?'d':''}">${pt.status}: ${shortName(pt.p)}</span>`).join('')}</div>`;
    if(siblings.length)rels+=`<div><b>Siblings:</b> ${siblings.map(x=>shortName(x)).join(', ')}</div>`;
    if(children.length)rels+=`<div><b>Children:</b> ${children.map(x=>shortName(x)).join(', ')}</div>`;
    return `<div class="card"><div class="acts"><button class="ghost tiny" onclick="event.stopPropagation();openPerson('${p.id}')">Edit</button></div>
      <div class="card-head" style="cursor:pointer" onclick="openDetail('${p.id}')">
        ${avatarHTML(p,42)}
        <div>
          <div class="nm">${escapeHtml(fullName(p))}</div>
          <div class="meta">${ls?`<div><span class="lbl">life </span>${escapeHtml(ls)}</div>`:''}${p.contact?`<div><span class="lbl">tel  </span>${escapeHtml(p.contact)}</div>`:''}${p.bplace?`<div><span class="lbl">born </span>${escapeHtml(p.bplace)}</div>`:''}</div>
        </div>
      </div>
      ${rels?`<div class="rels">${rels}</div>`:''}</div>`;
  }).join('')}</div>`;
}
/* ---------- DETAIL VIEW ---------- */
let openDetailId=null;   // which person's detail is currently open (for live refresh)
let detailEditRels=false; // whether the relationships section is in edit mode
function refreshOpenDetail(){ if(openDetailId && document.getElementById('detailScrim').classList.contains('open')) openDetail(openDetailId); }
function openDetail(id){
  const p=byId(id); if(!p)return;
  if(openDetailId!==id) detailEditRels=false;   // leave edit mode when navigating to someone else
  openDetailId=id;
  const {siblings}=relsFor(id);
  const er=editableRelsFor(id);
  const parents=er.parents, children=er.children, partners=er.partners;
  const editing=detailEditRels;
  // read-only chip (navigates); edit chip adds a remove × and, for partners, controls
  const chip=(x,role)=>`<span class="rel-chip" onclick="openDetail('${x.id}')">${escapeHtml(shortName(x))}${role?` <span class="role">${role}</span>`:''}</span>`;
  const editChip=(x,rid)=>`<span class="rel-chip editing"><span class="rc-name" onclick="openDetail('${x.id}')">${escapeHtml(shortName(x))}</span><button class="rc-x" title="Remove this link" onclick="event.stopPropagation();removeRelFromDetail('${rid}')">×</button></span>`;
  const partnerEditChip=(pt)=>{
    const statusSel=`<select class="rc-status" onchange="changePartnerStatus('${pt.rid}',this.value)">`+
      ['married','partnered','divorced','separated'].map(s=>`<option value="${s}" ${pt.status===s?'selected':''}>${s}</option>`).join('')+`</select>`;
    return `<span class="rel-chip editing partner"><span class="rc-name" onclick="openDetail('${pt.p.id}')">${escapeHtml(shortName(pt.p))}</span>${statusSel}`+
      `<input class="rc-year" type="text" value="${escapeHtml(pt.year||'')}" placeholder="year" onchange="changePartnerYear('${pt.rid}',this.value)">`+
      `<button class="rc-x" title="Remove this link" onclick="event.stopPropagation();removeRelFromDetail('${pt.rid}')">×</button></span>`;
  };
  const sec=(label,inner,extra='')=>`<div class="detail-sec"><h4>${label}${extra}</h4><div class="rel-chips">${inner}</div></div>`;
  const linkBtn=(role,txt)=>`<button class="tiny ghost rc-link" onclick="linkExistingPrompt('${id}','${role}')">+ ${txt}</button>`;

  let relHtml='';
  if(editing){
    relHtml+=sec('Parents',
      (parents.map(e=>editChip(e.p,e.rid)).join('')||'<span class="rc-empty">none</span>')+linkBtn('parent','Link a parent'));
    relHtml+=sec('Partners',
      (partners.map(partnerEditChip).join('')||'<span class="rc-empty">none</span>')+linkBtn('partner','Link a partner'));
    relHtml+=sec('Children',
      (children.map(e=>editChip(e.p,e.rid)).join('')||'<span class="rc-empty">none</span>')+linkBtn('child','Link a child'));
    relHtml+=`<p class="detail-emptyline" style="margin-top:2px">Siblings are worked out from shared parents — edit the parent links above to change them.</p>`;
  }else{
    if(parents.length) relHtml+=sec('Parents',parents.map(e=>chip(e.p,'')).join(''));
    if(partners.length) relHtml+=sec('Partners',partners.map(pt=>chip(pt.p,pt.status)).join(''));
    if(siblings.length) relHtml+=sec('Siblings',siblings.map(x=>chip(x,'')).join(''),' <span style="font-weight:400;text-transform:none;letter-spacing:0;font-style:italic">(shared parents)</span>');
    if(children.length) relHtml+=sec('Children',children.map(e=>chip(e.p,'')).join(''));
  }
  const gallery=(p.gallery||[]);
  const galleryHtml=gallery.length?`<div class="detail-sec"><h4>Linked photos</h4><div class="gallery">${gallery.map(u=>`<img src="${escapeHtml(u)}" onerror="this.outerHTML='<div class=&quot;broken&quot;>image link broken</div>'" onclick="window.open('${escapeHtml(u)}','_blank')">`).join('')}</div></div>`:'';

  // Photos this person is tagged in (from the Memories album)
  const tagged = (typeof memoriesOfPerson==='function') ? memoriesOfPerson(id) : [];
  let taggedHtml='';
  if(tagged.length){
    const shown=tagged.slice(0,6);
    taggedHtml=`<div class="detail-sec"><h4>Photos <span class="detail-ct">${tagged.length}</span>${tagged.length>6?` <a class="detail-more" onclick="showPersonPhotos('${id}')">see all →</a>`:''}</h4>
      <div class="detail-photos">${shown.map(m=>`<figure class="detail-photo" onclick="showPersonPhotos('${id}')" title="${escapeHtml(m.title||'')}">${m.photo?`<img src="${m.photo}" alt="">`:'<div class="detail-photo-none">no image</div>'}</figure>`).join('')}</div></div>`;
  }

  // Stories about this person
  const stories = (typeof storiesOfPerson==='function') ? storiesOfPerson(id) : [];
  let storiesHtml='';
  if(stories.length){
    const shown=stories.slice(0,3);
    storiesHtml=`<div class="detail-sec"><h4>Stories <span class="detail-ct">${stories.length}</span> <a class="detail-more" onclick="openStory(null,'${id}')">+ add</a></h4>
      ${shown.map(s=>`<div class="detail-story" onclick="openStory('${s.id}')"><b>${escapeHtml(s.title||'Untitled')}</b>${s.body?`<span>${escapeHtml(s.body.slice(0,120))}${s.body.length>120?'…':''}</span>`:''}</div>`).join('')}
      ${stories.length>3?`<a class="detail-more" onclick="showPersonStories('${id}')">see all ${stories.length} →</a>`:''}</div>`;
  } else {
    storiesHtml=`<div class="detail-sec"><h4>Stories</h4><p class="detail-emptyline">No stories yet. <a class="detail-more" onclick="openStory(null,'${id}')">Write one about ${escapeHtml(shortName(p))} →</a></p></div>`;
  }
  const showPlace=v=> v==='?' ? 'unknown' : v;
  const dpLabel = p.died ? 'd. ' : 'res. ';
  const place=[p.bplace?'b. '+showPlace(p.bplace):'', p.dplace?dpLabel+showPlace(p.dplace):''].filter(Boolean).join('  ·  ');
  document.getElementById('detailModal').innerHTML=`
    <div class="detail-head">
      ${avatarHTML(p,88)}
      <div style="flex:1">
        <div class="nm">${escapeHtml(fullName(p))}</div>
        <div class="sub">${lifespan(p)?escapeHtml(lifespan(p)):''}${p.contact?'<br>'+escapeHtml(p.contact):''}${place?'<br>'+escapeHtml(place):''}</div>
      </div>
      <button class="tiny" onclick="openPerson('${p.id}')">Edit</button>
    </div>
    <div class="detail-body">
      ${p.notes?`<div class="detail-sec"><h4>Notes</h4><p>${escapeHtml(p.notes)}</p></div>`:''}
      ${taggedHtml}
      ${storiesHtml}
      ${galleryHtml}
      <div class="rels-block${editing?' is-editing':''}">
        <div class="rels-block-head">
          <h4 class="rels-block-title">Relationships</h4>
          <button class="tiny ${editing?'on':''}" onclick="toggleDetailEditRels('${p.id}')">${editing?'✓ Done editing':'✎ Edit links'}</button>
        </div>
        ${relHtml||'<p class="detail-emptyline">No relationships recorded yet. Click <b>Edit links</b> to add family.</p>'}
        ${editing?`<div class="hint" style="margin-top:9px">Use <b>+ Link</b> to connect someone already in the tree, or to create a brand-new person.</div>`:''}
      </div>
    </div>
    <div class="foot"><div></div><div style="display:flex;gap:8px">
      <button onclick="closeDetail()">Close</button>
      <button class="primary" onclick="centerOnInTree('${p.id}')">Show in tree</button>
    </div></div>`;
  document.getElementById('detailScrim').classList.add('open');
}
/* ---------- edit relationships from the detail view ---------- */
function toggleDetailEditRels(id){ detailEditRels=!detailEditRels; openDetail(id); }
function removeRelFromDetail(rid){
  const r=DB.rels.find(x=>x.id===rid); if(!r) return;
  const A=byId(r.a), B=byId(r.b);
  const desc = r.type==='parent'
    ? `${shortName(A)} → ${shortName(B)} (parent → child)`
    : `${shortName(A)} & ${shortName(B)} (${r.type.split('-')[1]})`;
  if(!confirm(`Remove this link?\n\n${desc}\n\nThe people stay; only the connection is removed.`)) return;
  DB.rels=DB.rels.filter(x=>x.id!==rid);
  touchDB(); renderAll();
  if(openDetailId) openDetail(openDetailId);
  toast('Link removed.');
}
function changePartnerStatus(rid,status){
  const r=DB.rels.find(x=>x.id===rid); if(!r) return;
  r.type='partner-'+status;
  touchDB(); renderAll();
  if(openDetailId) openDetail(openDetailId);
}
function changePartnerYear(rid,year){
  const r=DB.rels.find(x=>x.id===rid); if(!r) return;
  year=(year||'').trim();
  if(year) r.year=year; else delete r.year;
  touchDB(); renderAll();
  // don't re-open (would steal focus mid-typing); the field already holds the value
}
// Link an EXISTING person to the anchor in the given role.
function linkExistingPrompt(anchorId,role){
  const anchor=byId(anchorId);
  // candidate list excludes self and people already linked in that role
  const already=new Set();
  DB.rels.forEach(r=>{
    if(role==='parent'&&r.type==='parent'&&r.b===anchorId) already.add(r.a);
    if(role==='child'&&r.type==='parent'&&r.a===anchorId) already.add(r.b);
    if(role==='partner'&&r.type.startsWith('partner')){ if(r.a===anchorId)already.add(r.b); if(r.b===anchorId)already.add(r.a); }
  });
  const cands=DB.people.filter(x=>x.id!==anchorId && !already.has(x.id))
    .sort((a,b)=>shortName(a).localeCompare(shortName(b)));
  if(!cands.length){ toast('No other people available to link. Add them first, or use “Add a new relative”.'); return; }
  openLinkPicker(anchorId, role, cands);
}
// a small in-app picker (searchable) rather than a browser prompt
function openLinkPicker(anchorId, role, cands){
  const anchor=byId(anchorId);
  let dlg=document.getElementById('linkPicker');
  if(!dlg){ dlg=document.createElement('div'); dlg.id='linkPicker'; dlg.className='mem-dlg'; document.body.appendChild(dlg); }
  const roleWord = role==='parent'?'parent of':role==='child'?'child of':'partner of';
  const statusRow = role==='partner'
    ? `<label style="display:block;margin-top:10px;font-size:12.5px;font-weight:600;color:var(--ink-soft)">Relationship
        <select class="f" id="linkStatus" style="margin-top:5px">
          <option value="married">married</option><option value="partnered">partnered</option>
          <option value="divorced">divorced</option><option value="separated">separated</option>
        </select></label>
        <label style="display:block;margin-top:8px;font-size:12.5px;font-weight:600;color:var(--ink-soft)">Year (optional)
          <input type="text" class="f" id="linkYear" placeholder="e.g. 1992" style="margin-top:5px"></label>`
    : '';
  dlg.innerHTML=`<div class="mem-dlg-card" style="max-width:480px">
    <div class="mem-dlg-head"><h3>Link an existing person as ${roleWord} ${escapeHtml(shortName(anchor))}</h3>
      <button class="mem-x" onclick="closeLinkPicker()">&times;</button></div>
    <div class="mem-dlg-body" style="display:block">
      <input type="text" class="f" id="linkSearch" placeholder="Search by name…" autocomplete="off" oninput="filterLinkPicker()" style="width:100%">
      ${statusRow}
      <div id="linkResults" class="link-results"></div>
    </div>
    <div class="mem-dlg-foot">
      <button class="btn-arch ghost" onclick="createNewLinked()">+ Create a new person instead</button>
      <button class="btn-arch ghost" onclick="closeLinkPicker()">Cancel</button>
    </div>
  </div>`;
  dlg.style.display='flex';
  dlg._anchor=anchorId; dlg._role=role; dlg._cands=cands;
  filterLinkPicker();
  setTimeout(()=>{ const s=document.getElementById('linkSearch'); if(s)s.focus(); },50);
}
function filterLinkPicker(){
  const dlg=document.getElementById('linkPicker'); if(!dlg) return;
  const q=(document.getElementById('linkSearch').value||'').toLowerCase();
  const list=dlg._cands.filter(x=>fullName(x).toLowerCase().includes(q)).slice(0,40);
  const box=document.getElementById('linkResults');
  box.innerHTML=list.length?list.map(x=>{
    const sub=[lifespan(x),x.bplace].filter(Boolean).join(' · ');
    return `<div class="link-row" onclick="confirmLink('${x.id}')">
      ${avatarHTML(x,30)}<span class="lr-txt"><b>${escapeHtml(fullName(x))}</b>${sub?`<small>${escapeHtml(sub)}</small>`:''}</span></div>`;
  }).join(''):'<div class="ts-none">No match</div>';
}
function confirmLink(otherId){
  const dlg=document.getElementById('linkPicker'); if(!dlg) return;
  const anchorId=dlg._anchor, role=dlg._role;
  if(anchorId===otherId){ toast("A person can't be linked to themselves."); return; }
  let rec;
  if(role==='parent'){
    if(DB.rels.some(r=>r.type==='parent'&&r.a===anchorId&&r.b===otherId)){ toast('That would make a loop.'); return; }
    rec={id:uid(),type:'parent',a:otherId,b:anchorId};       // other is parent of anchor
  }else if(role==='child'){
    if(DB.rels.some(r=>r.type==='parent'&&r.a===otherId&&r.b===anchorId)){ toast('That would make a loop.'); return; }
    rec={id:uid(),type:'parent',a:anchorId,b:otherId};       // anchor is parent of other
  }else{
    const status=document.getElementById('linkStatus').value||'married';
    const year=(document.getElementById('linkYear').value||'').trim();
    rec={id:uid(),type:'partner-'+status,a:anchorId,b:otherId}; if(year)rec.year=year;
  }
  DB.rels.push(rec); touchDB(); renderAll();
  closeLinkPicker();
  if(openDetailId) openDetail(openDetailId);
  toast('Linked.');
}
function closeLinkPicker(){ const d=document.getElementById('linkPicker'); if(d) d.style.display='none'; }
// from the picker: make a brand-new person already linked in this role, then edit
function createNewLinked(){
  const dlg=document.getElementById('linkPicker'); if(!dlg) return;
  const anchorId=dlg._anchor, role=dlg._role;
  closeLinkPicker();
  addRelative(anchorId, role);   // creates the stub + link and opens the edit form
}

// Create a new person linked to `anchorId` in the given role, then open to edit.
let pendingNewPersonId=null;  // so Cancel on the edit can roll back an empty stub
function addRelative(anchorId,role){
  const np={id:uid(),first:'',last:'',maiden:'',born:'',died:'',bplace:'',dplace:'',contact:'',notes:'',gender:'',photo:'',gallery:[]};
  const anchor=byId(anchorId);
  // Suggest a likely surname (editable): a child usually takes the anchor's name;
  // a partner often does too. It's only a default — the edit form can change it.
  if(role==='child'||role==='partner') np.last=anchor.last||'';
  DB.people.push(np);
  if(role==='parent')  DB.rels.push({id:uid(),type:'parent',a:np.id,b:anchorId});
  if(role==='child'){
    DB.rels.push({id:uid(),type:'parent',a:anchorId,b:np.id});
    // Offer to add the anchor's current partner as the child's second parent.
    offerSecondParent(anchorId, np.id);
  }
  if(role==='partner') DB.rels.push({id:uid(),type:'partner-married',a:anchorId,b:np.id});
  pendingNewPersonId=np.id;
  touchDB();
  closeDetail();
  openPerson(np.id);
}
// If the anchor has exactly one CURRENT partner, ask whether they're also a
// parent of this new child. Suggest, never auto-create — remarriages make blind
// auto-linking wrong. If several current partners, ask which (simple prompt).
function offerSecondParent(anchorId, childId){
  const currents=DB.rels.filter(r=>r.type.startsWith('partner')&&isCurrent(r.type)&&(r.a===anchorId||r.b===anchorId))
    .map(r=>r.a===anchorId?r.b:r.a).map(byId).filter(Boolean);
  if(currents.length===0) return;
  if(currents.length===1){
    const other=currents[0];
    if(confirm(`Is ${shortName(other)} also a parent of this child?\n\n(${shortName(byId(anchorId))} and ${shortName(other)} are partners. OK adds ${shortName(other)} as the second parent; Cancel leaves it as a single parent for now.)`)){
      DB.rels.push({id:uid(),type:'parent',a:other.id,b:childId});
    }
  } else {
    // multiple current partners — keep it simple, don't guess
    toast('Added one parent. Add the other parent from the child\u2019s page if needed.');
  }
}
function closeDetail(){ document.getElementById('detailScrim').classList.remove('open'); }
function centerOnInTree(id){
  closeDetail();
  showTab('graph');
  document.getElementById('gFocus').value=id;
  renderGraph(true);
}
