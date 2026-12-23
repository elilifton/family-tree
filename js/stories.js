/* Stories: things written ABOUT people — how they met, what they were like,
   the tale behind a photograph. A story is tagged with one or more people and
   may optionally link to a memory (then it shows as "the story behind this
   photo" on that memory too). Stored in DB.stories, autosaved and carried by
   JSON import/export like everything else. */

let editStoryId=null;
let storyPeople=[];        // person ids tagged in the form
let storyFilterPerson='';  // when set, the list shows only this person's stories

/* ---------- lookups ---------- */
function storiesOfPerson(id){ return (DB.stories||[]).filter(s=>(s.people||[]).includes(id)); }
function storiesForMemory(memId){ return (DB.stories||[]).filter(s=>s.memoryId===memId); }
function showPersonStories(id){ storyFilterPerson=id; showTab('stories'); }
function clearStoryFilter(){ storyFilterPerson=''; renderStories(); }

/* ---------- list ---------- */
function renderStories(){
  const area=document.getElementById('storyArea');
  const count=document.getElementById('storyCount');
  const bar=document.getElementById('storyFilterBar');
  if(bar){
    if(storyFilterPerson && byId(storyFilterPerson)){
      bar.style.display='';
      bar.innerHTML=`<span class="filter-pill">Stories about <b>${escapeHtml(shortName(byId(storyFilterPerson)))}</b> <button class="filter-x" onclick="clearStoryFilter()" title="Show all">&times;</button></span>`;
    } else { bar.style.display='none'; bar.innerHTML=''; storyFilterPerson=''; }
  }
  let items=(DB.stories||[]).slice();
  if(storyFilterPerson) items=items.filter(s=>(s.people||[]).includes(storyFilterPerson));
  if(count) count.textContent=(DB.stories||[]).length;
  if(!area) return;

  if(items.length===0){
    if(storyFilterPerson && byId(storyFilterPerson)){
      area.innerHTML=`<div class="mem-empty"><p>No stories about ${escapeHtml(shortName(byId(storyFilterPerson)))} yet.</p>
        <button class="btn-arch" onclick="openStory(null,'${storyFilterPerson}')">+ Write one</button>
        <button class="btn-arch ghost" onclick="clearStoryFilter()">Show all stories</button></div>`;
    }else{
      area.innerHTML=`<div class="mem-empty">
        <p>No stories yet. Write down what you don't want the family to forget — a person, a moment, the story behind a photo.</p>
        <button class="btn-arch" onclick="openStory()">+ Write your first story</button>
      </div>`;
    }
    return;
  }
  // newest-dated first; undated last
  items.sort((a,b)=>{
    const da=parseDate(a.date), db=parseDate(b.date);
    const ka=da?(da.y||0)*10000+(da.m||0)*100+(da.d||0):-1;
    const kb=db?(db.y||0)*10000+(db.m||0)*100+(db.d||0):-1;
    return kb-ka;
  });
  area.innerHTML=`<div class="story-list">`+items.map(s=>storyCardHTML(s)).join('')+`</div>`;
}

function storyCardHTML(s){
  const about=(s.people||[]).map(id=>{ const p=byId(id); return p?`<span class="mem-chip" onclick="event.stopPropagation();openDetail('${id}')">${escapeHtml(shortName(p))}</span>`:''; }).join('');
  const mem=s.memoryId?(DB.memories||[]).find(m=>m.id===s.memoryId):null;
  const memTag=mem?`<span class="story-memlink">❦ behind a photo</span>`:'';
  const thumb=mem&&mem.photo?`<div class="story-thumb"><img src="${mem.photo}" alt=""></div>`:'';
  const dateLbl=s.date?`<span class="mem-date">${escapeHtml(s.date)}</span>`:'';
  const body=escapeHtml(s.body||'');
  return `<article class="story-card" onclick="openStory('${s.id}')">
    ${thumb}
    <div class="story-main">
      <div class="mem-top"><h4>${escapeHtml(s.title||'Untitled')}</h4><span class="story-meta">${memTag}${dateLbl}</span></div>
      ${body?`<p class="story-body">${body}</p>`:''}
      ${about?`<div class="mem-chips">${about}</div>`:''}
    </div>
  </article>`;
}

/* ---------- add / edit ---------- */
// openStory(id?) to edit; openStory(null, personId) to start pre-tagged;
// openStory(null, null, memoryId) to start linked to a photo.
function openStory(id, prePerson, preMemory){
  editStoryId=id||null;
  const s=id?(DB.stories||[]).find(x=>x.id===id):null;
  storyPeople = s?(s.people||[]).slice() : (prePerson?[prePerson]:[]);
  const linkedMem = s?s.memoryId||'' : (preMemory||'');

  let dlg=document.getElementById('storyDlg');
  if(!dlg){ dlg=document.createElement('div'); dlg.id='storyDlg'; dlg.className='mem-dlg'; document.body.appendChild(dlg); }
  const people=(DB.people||[]).slice().sort((a,b)=>shortName(a).localeCompare(shortName(b)));
  const mems=(DB.memories||[]).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  dlg.innerHTML=`
    <div class="mem-dlg-card">
      <div class="mem-dlg-head">
        <h3>${id?'Edit story':'Write a story'}</h3>
        <button class="mem-x" onclick="closeStory()" title="Close">&times;</button>
      </div>
      <div class="mem-dlg-body story-dlg-body">
        <div class="mem-fields" style="grid-column:1/-1">
          <label>Title</label>
          <input type="text" class="f" id="storyTitle" placeholder="e.g. How Grandpa met Grandma" value="${s?escapeHtml(s.title||''):''}">
          <label>Story</label>
          <textarea class="f" id="storyBody" rows="8" placeholder="Write it however you'd tell it.">${s?escapeHtml(s.body||''):''}</textarea>
          <label>Date <span class="mem-hint">optional — when it happened, any form</span></label>
          <input type="text" class="f date" id="storyDate" placeholder="e.g. 1952 or summer 1952" value="${s?escapeHtml(s.date||''):''}">
          <label>Who is this story about?</label>
          <div class="mem-tagpick" id="storyTagPick">
            ${people.length?people.map(p=>`<label class="mem-tag-opt"><input type="checkbox" value="${p.id}" ${storyPeople.includes(p.id)?'checked':''} onchange="onStoryTagToggle('${p.id}',this.checked)"> ${escapeHtml(shortName(p))}</label>`).join('')
              :`<span class="mem-hint">Add people on the People page first, then tag them here.</span>`}
          </div>
          <label>Behind a photo? <span class="mem-hint">optional — link this story to a memory</span></label>
          <select class="f" id="storyMem">
            <option value="">— not linked to a photo —</option>
            ${mems.map(m=>`<option value="${m.id}" ${linkedMem===m.id?'selected':''}>${escapeHtml(m.title||'Untitled')}${m.date?' ('+escapeHtml(m.date)+')':''}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="mem-dlg-foot">
        ${id?`<button class="btn-arch ghost danger" onclick="deleteStory('${id}')">Delete</button>`:'<span></span>'}
        <div>
          <button class="btn-arch ghost" onclick="closeStory()">Cancel</button>
          <button class="btn-arch" onclick="saveStory()">${id?'Save changes':'Add story'}</button>
        </div>
      </div>
    </div>`;
  dlg.style.display='flex';
}
function closeStory(){ const d=document.getElementById('storyDlg'); if(d) d.style.display='none'; editStoryId=null; storyPeople=[]; }
function onStoryTagToggle(id,on){ if(on){ if(!storyPeople.includes(id)) storyPeople.push(id); } else storyPeople=storyPeople.filter(x=>x!==id); }

function saveStory(){
  const title=(document.getElementById('storyTitle').value||'').trim();
  const body=(document.getElementById('storyBody').value||'').trim();
  const date=(document.getElementById('storyDate').value||'').trim();
  const memoryId=document.getElementById('storyMem').value||'';
  if(!title && !body){ toast('Give the story a title or some words first.'); return; }
  if(editStoryId){
    const s=(DB.stories||[]).find(x=>x.id===editStoryId);
    if(s){ s.title=title; s.body=body; s.date=date; s.people=storyPeople.slice(); s.memoryId=memoryId; }
  }else{
    if(!Array.isArray(DB.stories)) DB.stories=[];
    DB.stories.push({id:uid(),title,body,date,people:storyPeople.slice(),memoryId});
  }
  touchDB(); closeStory(); renderAll(); renderStories();
  // if a person detail is open, refresh it so the new story shows
  if(typeof refreshOpenDetail==='function') refreshOpenDetail();
  toast(editStoryId?'Story updated.':'Story added.');
}
function deleteStory(id){
  if(!confirm('Delete this story? This cannot be undone.')) return;
  DB.stories=(DB.stories||[]).filter(x=>x.id!==id);
  touchDB(); closeStory(); renderAll(); renderStories();
  if(typeof refreshOpenDetail==='function') refreshOpenDetail();
  toast('Story deleted.');
}
