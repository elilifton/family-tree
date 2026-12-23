/* Memories (the family album): photos with a date, a description, and the
   people tagged in them. Each memory feeds "On this day in the family" when
   its date lands on today's month+day. Stored in DB.memories and carried by
   the same localStorage autosave + JSON import/export as everything else. */

let editMemoryId=null;   // id when editing an existing memory, else null
let memPhoto=null;       // dataURL of the photo currently in the form
let memTagged=[];        // person ids tagged in the form
let memFilterPerson='';  // when set, the grid shows only this person's photos

/* All memories a person is tagged in (newest-dated first). */
function memoriesOfPerson(id){
  return (DB.memories||[]).filter(m=>(m.tagged||[]).includes(id))
    .slice().sort((a,b)=>{
      const da=parseDate(a.date), db=parseDate(b.date);
      const ka=da?(da.y||0)*10000+(da.m||0)*100+(da.d||0):-1;
      const kb=db?(db.y||0)*10000+(db.m||0)*100+(db.d||0):-1;
      return kb-ka;
    });
}
// jump from a person's page to the album filtered to them
function showPersonPhotos(id){ memFilterPerson=id; showTab('memories'); }

/* ---------- grid ---------- */
function renderMemories(){
  const area=document.getElementById('memArea');
  const count=document.getElementById('memCount');
  // filter bar: only shows when there's an active person filter to clear
  const bar=document.getElementById('memFilterBar');
  if(bar){
    if(memFilterPerson && byId(memFilterPerson)){
      bar.style.display='';
      bar.innerHTML=`<span class="filter-pill">Showing photos of <b>${escapeHtml(shortName(byId(memFilterPerson)))}</b> <button class="filter-x" onclick="clearMemFilter()" title="Show all">&times;</button></span>`;
    } else { bar.style.display='none'; bar.innerHTML=''; memFilterPerson=''; }
  }
  let mems=(DB.memories||[]).slice();
  if(memFilterPerson) mems=mems.filter(m=>(m.tagged||[]).includes(memFilterPerson));
  if(count) count.textContent=(DB.memories||[]).length;
  if(!area) return;

  if(mems.length===0){
    if(memFilterPerson && byId(memFilterPerson)){
      area.innerHTML=`<div class="mem-empty"><p>No photos tag ${escapeHtml(shortName(byId(memFilterPerson)))} yet.</p>
        <button class="btn-arch ghost" onclick="clearMemFilter()">Show all memories</button></div>`;
    }else{
      area.innerHTML=`<div class="mem-empty">
        <p>No memories yet. Add a photograph — a wedding, a reunion, an old portrait — tag who's in it, and give it a date.</p>
        <button class="btn-arch" onclick="openMemory()">+ Add your first memory</button>
      </div>`;
    }
    return;
  }
  // newest-dated first; undated sink to the bottom
  mems.sort((a,b)=>{
    const da=parseDate(a.date), db=parseDate(b.date);
    const ka=da?(da.y||0)*10000+(da.m||0)*100+(da.d||0):-1;
    const kb=db?(db.y||0)*10000+(db.m||0)*100+(db.d||0):-1;
    return kb-ka;
  });
  area.innerHTML=`<div class="mem-grid">`+mems.map(m=>{
    const chips=(m.tagged||[]).map(id=>{ const p=byId(id); return p?`<span class="mem-chip">${escapeHtml(shortName(p))}</span>`:''; }).join('');
    const photo=m.photo
      ? `<div class="mem-photo"><img src="${m.photo}" alt="${escapeHtml(m.title||'')}"></div>`
      : `<div class="mem-photo mem-photo-none">No photo</div>`;
    const dateLbl=m.date?escapeHtml(m.date):'<span class="mem-nodate">undated</span>';
    const linkedStories=(typeof storiesForMemory==='function')?storiesForMemory(m.id):[];
    const storyLine=linkedStories.length
      ? `<div class="mem-storyline">❦ ${linkedStories.length===1?'1 story':linkedStories.length+' stories'} behind this photo</div>`
      : '';
    return `<figure class="mem-card" onclick="openMemory('${m.id}')">
      ${photo}
      <figcaption>
        <div class="mem-top"><h4>${escapeHtml(m.title||'Untitled')}</h4><span class="mem-date">${dateLbl}</span></div>
        ${m.desc?`<p class="mem-desc">${escapeHtml(m.desc)}</p>`:''}
        ${chips?`<div class="mem-chips">${chips}</div>`:''}
        ${storyLine}
      </figcaption>
    </figure>`;
  }).join('')+`</div>`;
}

/* ---------- add / edit dialog ---------- */
function openMemory(id){
  editMemoryId = id||null;
  const m = id ? (DB.memories||[]).find(x=>x.id===id) : null;
  memPhoto = m?m.photo||null:null;
  memTagged = m?(m.tagged||[]).slice():[];

  let dlg=document.getElementById('memDlg');
  if(!dlg){ dlg=document.createElement('div'); dlg.id='memDlg'; dlg.className='mem-dlg'; document.body.appendChild(dlg); }
  const people=(DB.people||[]).slice().sort((a,b)=>shortName(a).localeCompare(shortName(b)));
  dlg.innerHTML=`
    <div class="mem-dlg-card">
      <div class="mem-dlg-head">
        <h3>${id?'Edit memory':'Add a memory'}</h3>
        <button class="mem-x" onclick="closeMemory()" title="Close">&times;</button>
      </div>
      <div class="mem-dlg-body">
        <div class="mem-photo-field">
          <div class="mem-photo-preview" id="memPhotoPreview"></div>
          <div class="mem-photo-actions">
            <input type="file" id="memPhotoIn" accept="image/*" style="display:none" onchange="onMemPhotoPicked(event)">
            <button class="btn-arch ghost" onclick="document.getElementById('memPhotoIn').click()">Choose photo</button>
            <button class="btn-arch ghost" id="memPhotoClear" onclick="clearMemPhoto()" style="display:none">Remove</button>
          </div>
        </div>
        <div class="mem-fields">
          <label>Title</label>
          <input type="text" class="f" id="memTitle" placeholder="e.g. Grandparents' 50th anniversary" value="${m?escapeHtml(m.title||''):''}">
          <label>Date <span class="mem-hint">any form — 1969, June 1969, 1969-06-14</span></label>
          <input type="text" class="f date" id="memDate" placeholder="e.g. 1969-06-14" value="${m?escapeHtml(m.date||''):''}">
          <label>Description</label>
          <textarea class="f" id="memDesc" rows="3" placeholder="What's happening in this photo? Where was it taken?">${m?escapeHtml(m.desc||''):''}</textarea>
          <label>People in this memory</label>
          <div class="mem-tagpick" id="memTagPick">
            ${people.length?people.map(p=>`<label class="mem-tag-opt"><input type="checkbox" value="${p.id}" ${memTagged.includes(p.id)?'checked':''} onchange="onMemTagToggle('${p.id}',this.checked)"> ${escapeHtml(shortName(p))}</label>`).join('')
              :`<span class="mem-hint">Add people on the People page first, then tag them here.</span>`}
          </div>
          ${id?renderMemStoriesBlock(id):'<label>Stories</label><div class="mem-hint">Save this memory first, then you can add the story behind it.</div>'}
        </div>
      </div>
      <div class="mem-dlg-foot">
        ${id?`<button class="btn-arch ghost danger" onclick="deleteMemory('${id}')">Delete</button>`:'<span></span>'}
        <div>
          <button class="btn-arch ghost" onclick="closeMemory()">Cancel</button>
          <button class="btn-arch" onclick="saveMemory()">${id?'Save changes':'Add memory'}</button>
        </div>
      </div>
    </div>`;
  dlg.style.display='flex';
  renderMemPhotoPreview();
}
function closeMemory(){ const d=document.getElementById('memDlg'); if(d) d.style.display='none'; editMemoryId=null; memPhoto=null; memTagged=[]; }
function clearMemFilter(){ memFilterPerson=''; renderMemories(); }
// "Stories behind this photo" block inside the memory editor (edit mode only)
function renderMemStoriesBlock(memId){
  const linked=(typeof storiesForMemory==='function')?storiesForMemory(memId):[];
  const list=linked.map(s=>`<div class="mem-story-row" onclick="closeMemory();openStory('${s.id}')"><b>${escapeHtml(s.title||'Untitled')}</b>${s.body?`<span>${escapeHtml(s.body.slice(0,90))}${s.body.length>90?'…':''}</span>`:''}</div>`).join('');
  return `<label>Stories behind this photo</label>
    ${list||'<div class="mem-hint">None yet.</div>'}
    <button class="btn-arch ghost" style="margin-top:8px" onclick="closeMemory();openStory(null,null,'${memId}')">+ Add a story behind this photo</button>`;
}

function renderMemPhotoPreview(){
  const box=document.getElementById('memPhotoPreview');
  const clr=document.getElementById('memPhotoClear');
  if(!box) return;
  if(memPhoto){ box.innerHTML=`<img src="${memPhoto}" alt="">`; if(clr)clr.style.display=''; }
  else { box.innerHTML=`<span class="mem-photo-ph">No photo yet</span>`; if(clr)clr.style.display='none'; }
}
function onMemPhotoPicked(e){
  const file=e.target.files[0]; if(!file)return;
  const r=new FileReader();
  // larger than avatars — the photo is the point of this page
  r.onload=()=>downscaleImage(r.result,1200,dataUrl=>{ memPhoto=dataUrl; renderMemPhotoPreview(); });
  r.readAsDataURL(file); e.target.value='';
}
function clearMemPhoto(){ memPhoto=null; renderMemPhotoPreview(); }
function onMemTagToggle(id,on){
  if(on){ if(!memTagged.includes(id)) memTagged.push(id); }
  else { memTagged=memTagged.filter(x=>x!==id); }
}

function saveMemory(){
  const title=(document.getElementById('memTitle').value||'').trim();
  const date=(document.getElementById('memDate').value||'').trim();
  const desc=(document.getElementById('memDesc').value||'').trim();
  if(!title && !memPhoto && !desc){ toast('Add a title, a photo, or a description first.'); return; }
  if(editMemoryId){
    const m=(DB.memories||[]).find(x=>x.id===editMemoryId);
    if(m){ m.title=title; m.date=date; m.desc=desc; m.photo=memPhoto; m.tagged=memTagged.slice(); }
  }else{
    if(!Array.isArray(DB.memories)) DB.memories=[];
    DB.memories.push({id:uid(),title,date,desc,photo:memPhoto,tagged:memTagged.slice()});
  }
  touchDB();
  closeMemory();
  renderAll();
  renderMemories();
  if(typeof refreshOpenDetail==='function') refreshOpenDetail();
  toast(editMemoryId?'Memory updated.':'Memory added.');
}
function deleteMemory(id){
  if(!confirm('Delete this memory? This cannot be undone.')) return;
  DB.memories=(DB.memories||[]).filter(x=>x.id!==id);
  // detach any stories that pointed at this photo
  (DB.stories||[]).forEach(s=>{ if(s.memoryId===id) s.memoryId=''; });
  touchDB();
  closeMemory();
  renderAll();
  renderMemories();
  if(typeof refreshOpenDetail==='function') refreshOpenDetail();
  toast('Memory deleted.');
}

/* Memories that fall on a given {m,d} — used by "On this day". */
function memoriesOnDay(today){
  return (DB.memories||[]).filter(m=>{ const dt=parseDate(m.date); return sameMonthDay(dt,today); })
    .map(m=>({mem:m, dt:parseDate(m.date)}));
}
