/* Memories (the family album): photos with a date, a description, and the
   people tagged in them. Each memory feeds "On this day in the family" when
   its date lands on today's month+day. Stored in DB.memories and carried by
   the same localStorage autosave + JSON import/export as everything else. */

let editMemoryId=null;   // id when editing an existing memory, else null
let memPhoto=null;       // dataURL of the photo currently in the form
let memTagged=[];        // person ids tagged in the form

/* ---------- grid ---------- */
function renderMemories(){
  const area=document.getElementById('memArea');
  const count=document.getElementById('memCount');
  const mems=(DB.memories||[]).slice();
  if(count) count.textContent=mems.length;
  if(!area) return;

  if(mems.length===0){
    area.innerHTML=`<div class="mem-empty">
      <p>No memories yet. Add a photograph — a wedding, a reunion, an old portrait — tag who's in it, and give it a date.</p>
      <button class="btn-arch" onclick="openMemory()">+ Add your first memory</button>
    </div>`;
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
    return `<figure class="mem-card" onclick="openMemory('${m.id}')">
      ${photo}
      <figcaption>
        <div class="mem-top"><h4>${escapeHtml(m.title||'Untitled')}</h4><span class="mem-date">${dateLbl}</span></div>
        ${m.desc?`<p class="mem-desc">${escapeHtml(m.desc)}</p>`:''}
        ${chips?`<div class="mem-chips">${chips}</div>`:''}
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
  toast(editMemoryId?'Memory updated.':'Memory added.');
}
function deleteMemory(id){
  if(!confirm('Delete this memory? This cannot be undone.')) return;
  DB.memories=(DB.memories||[]).filter(x=>x.id!==id);
  touchDB();
  closeMemory();
  renderAll();
  renderMemories();
  toast('Memory deleted.');
}

/* Memories that fall on a given {m,d} — used by "On this day". */
function memoriesOnDay(today){
  return (DB.memories||[]).filter(m=>{ const dt=parseDate(m.date); return sameMonthDay(dt,today); })
    .map(m=>({mem:m, dt:parseDate(m.date)}));
}
