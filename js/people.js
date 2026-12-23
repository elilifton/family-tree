/* People list, add/edit form, detail view, inline add-relative. */
let editPhoto=null;  // holds the in-progress profile photo (data URL) while editing
function openPerson(id){
  document.getElementById('pid').value=id||'';
  const p=id?byId(id):{};
  ['first','last','maiden','born','died','bplace','dplace','contact','notes'].forEach(k=>{document.getElementById('f_'+k).value=p[k]||'';});
  document.getElementById('f_gender').value=p.gender||'';
  document.getElementById('f_gallery').value=(p.gallery||[]).join('\n');
  editPhoto=p.photo||null;
  renderAvatarPreview();
  document.getElementById('modalTitle').textContent=id?'Edit person':'Add person';
  document.getElementById('delBtn').style.visibility=id?'visible':'hidden';
  document.getElementById('detailScrim').classList.remove('open');
  document.getElementById('scrim').classList.add('open');
  document.getElementById('f_first').focus();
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
  const rec={first:get('first'),last:get('last'),maiden:get('maiden'),born:get('born'),died:get('died'),
    bplace:get('bplace'),dplace:get('dplace'),contact:get('contact'),notes:get('notes'),gender,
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
function refreshOpenDetail(){ if(openDetailId && document.getElementById('detailScrim').classList.contains('open')) openDetail(openDetailId); }
function openDetail(id){
  const p=byId(id); if(!p)return;
  openDetailId=id;
  const {parents,children,partners,siblings}=relsFor(id);
  const chip=(x,role)=>`<span class="rel-chip" onclick="openDetail('${x.id}')">${escapeHtml(shortName(x))} <span class="role">${role}</span></span>`;
  let relHtml='';
  if(parents.length) relHtml+=`<div class="detail-sec"><h4>Parents</h4><div class="rel-chips">${parents.map(x=>chip(x,'')).join('')}</div></div>`;
  if(partners.length) relHtml+=`<div class="detail-sec"><h4>Partners</h4><div class="rel-chips">${partners.map(pt=>chip(pt.p,pt.status)).join('')}</div></div>`;
  if(siblings.length) relHtml+=`<div class="detail-sec"><h4>Siblings <span style="font-weight:400;text-transform:none;letter-spacing:0;font-style:italic">(shared parents)</span></h4><div class="rel-chips">${siblings.map(x=>chip(x,'')).join('')}</div></div>`;
  if(children.length) relHtml+=`<div class="detail-sec"><h4>Children</h4><div class="rel-chips">${children.map(x=>chip(x,'')).join('')}</div></div>`;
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
  const place=[p.bplace?'b. '+p.bplace:'',p.dplace?(p.died?'d. ':'res. ')+p.dplace:''].filter(Boolean).join('  ·  ');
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
      ${relHtml||'<div class="detail-sec"><p style="color:var(--ink-soft)">No relationships recorded yet.</p></div>'}
      <div class="detail-sec">
        <h4>Add a relative</h4>
        <div class="rel-chips">
          <button class="tiny" onclick="addRelative('${p.id}','parent')">+ Parent</button>
          <button class="tiny" onclick="addRelative('${p.id}','child')">+ Child</button>
          <button class="tiny" onclick="addRelative('${p.id}','partner')">+ Partner</button>
        </div>
        <div class="hint" style="margin-top:7px">Creates a new person already linked to ${escapeHtml(shortName(p))}, then opens them to fill in.</div>
      </div>
    </div>
    <div class="foot"><div></div><div style="display:flex;gap:8px">
      <button onclick="closeDetail()">Close</button>
      <button class="primary" onclick="centerOnInTree('${p.id}')">Show in tree</button>
    </div></div>`;
  document.getElementById('detailScrim').classList.add('open');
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
