/* Data model, data-safety (autosave/restore/undo), import/export, tabs. */
let DB = { version:1, people:[], rels:[], memories:[], stories:[] };
const uid = () => Math.random().toString(36).slice(2,9);
const LS_KEY='familyRecords.autosave.v1';
let dirtySinceExport=false;    // changed since last Export to a file?
let lastExportedAt=null;
let autosaveTimer=null;

// Call this after ANY mutation to DB. Marks dirty and schedules a backup.
function touchDB(){
  dirtySinceExport=true;
  updateSaveIndicator('saving');
  clearTimeout(autosaveTimer);
  autosaveTimer=setTimeout(saveLocal, 1500);   // debounce bursts of edits
}
let _lsFailed=false;
function saveLocal(){
  try{
    localStorage.setItem(LS_KEY, JSON.stringify({savedAt:Date.now(),db:DB}));
    _lsFailed=false; updateSaveIndicator('saved');
  }catch(e){ _lsFailed=true; updateSaveIndicator('error'); /* quota or privacy mode — Export still works */ }
}
// Visible, plain-language save state in the sidebar. "Saved" means saved in THIS
// browser; the file backup is the copy that survives clearing the browser.
function updateSaveIndicator(state){
  const el=document.getElementById('saveState'); const txt=document.getElementById('saveStateText');
  if(!el||!txt) return;
  el.classList.remove('is-saved','is-saving','is-dirty','is-error');
  if(state==='error'){ el.classList.add('is-error'); txt.textContent="Couldn't save here — save a copy to your computer"; return; }
  if(state==='saving'){ el.classList.add('is-saving'); txt.textContent='Saving…'; return; }
  // 'saved'
  el.classList.add('is-saved');
  txt.textContent = dirtySinceExport ? 'Saved in this browser' : 'Saved · copy on your computer';
}
function loadLocal(){
  try{
    const raw=localStorage.getItem(LS_KEY); if(!raw) return null;
    const o=JSON.parse(raw); if(!o.db||!o.db.people||!o.db.rels) return null;
    return o;
  }catch{ return null; }
}
// On startup: if a local backup exists and is non-empty, offer to restore it.
function maybeRestore(){
  const o=loadLocal();
  if(!o || !o.db.people.length) return false;
  // If the seeded/demo DB is what's showing, prefer the backup silently only
  // when it's clearly richer; otherwise ask.
  const when=new Date(o.savedAt);
  const ago=timeAgo(o.savedAt);
  const msg=`Found a saved backup in this browser (${o.db.people.length} people, from ${ago}). Restore it?\n\nOK = restore your saved work.\nCancel = keep what's currently loaded.`;
  if(confirm(msg)){ DB=o.db; normalizeDB(); renderAll(); toast('Restored your saved work.'); return true; }
  return false;
}
function timeAgo(ts){
  const s=Math.floor((Date.now()-ts)/1000);
  if(s<60) return 'just now';
  if(s<3600) return Math.floor(s/60)+' min ago';
  if(s<86400) return Math.floor(s/3600)+' hr ago';
  return Math.floor(s/86400)+' day(s) ago';
}
// Ensure older/imported data has the fields newer code expects.
function normalizeDB(){
  DB.people.forEach(p=>{ if(p.gender===undefined)p.gender=''; if(!Array.isArray(p.gallery))p.gallery=p.gallery?[p.gallery]:[]; if(p.lifeUnknown===undefined)p.lifeUnknown=false; });
  if(!Array.isArray(DB.memories)) DB.memories=[];
  DB.memories.forEach(m=>{ if(!Array.isArray(m.tagged))m.tagged=[]; if(m.title===undefined)m.title=''; if(m.desc===undefined)m.desc=''; if(m.date===undefined)m.date=''; });
  if(!Array.isArray(DB.stories)) DB.stories=[];
  DB.stories.forEach(s=>{ if(!Array.isArray(s.people))s.people=[]; if(s.title===undefined)s.title=''; if(s.body===undefined)s.body=''; if(s.date===undefined)s.date=''; if(s.memoryId===undefined)s.memoryId=''; });
}
/* ---------- persistence (file) ---------- */
function doExport(){
  const blob=new Blob([JSON.stringify(DB,null,2)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download='family-records.json'; a.click();
  dirtySinceExport=false; lastExportedAt=Date.now(); saveLocal();
  updateSaveIndicator('saved');
  toast('Saved a copy as family-records.json — keep this file safe.');
}
function doImport(){ document.getElementById('fileIn').click(); }
document.getElementById('fileIn').addEventListener('change',e=>{
  const file=e.target.files[0]; if(!file)return;
  const r=new FileReader();
  r.onload=()=>{
    let d; try{ d=JSON.parse(r.result); if(!d.people||!d.rels)throw 0; }
    catch{ toast('That file could not be read as family records.'); return; }
    // Confirm before replacing non-trivial existing work.
    if(DB.people.length>0){
      if(!confirm(`Import will REPLACE the ${DB.people.length} people currently loaded with ${d.people.length} from the file.\n\nOK = replace.  Cancel = keep current.\n\n(Tip: Export first if you're unsure.)`)) return;
    }
    DB=d; normalizeDB(); dirtySinceExport=true; saveLocal(); renderAll();
    toast('Imported '+DB.people.length+' people.');
  };
  r.readAsText(file); e.target.value='';
});

// Warn if closing with changes not yet written to a file.
window.addEventListener('beforeunload',e=>{
  saveLocal();
  if(dirtySinceExport && DB.people.length){ e.preventDefault(); e.returnValue=''; }
});
/* ---------- tabs ---------- */
function showTab(t){
  // panels present in the DOM
  ['home','people','rels','graph','memories','stories'].forEach(x=>{
    const panel=document.getElementById('p-'+x);
    if(panel) panel.classList.toggle('active',x===t);
  });
  // rail nav active state
  const navMap={home:'nav-home',graph:'nav-graph',people:'nav-people',rels:'nav-rels',memories:'nav-memories',stories:'nav-stories'};
  Object.values(navMap).forEach(id=>{ const el=document.getElementById(id); if(el) el.classList.remove('active'); });
  const active=document.getElementById(navMap[t]); if(active) active.classList.add('active');
  if(t==='rels')renderRels();
  if(t==='graph')renderGraph(true);
  if(t==='home')renderHome();
  if(t==='memories')renderMemories();
  if(t==='stories')renderStories();
}
function renderAll(){
  renderPeople();
  // keep rail counts in sync
  const pc=document.getElementById('navPeopleCt'); if(pc) pc.textContent=DB.people.length;
  const rc=document.getElementById('navRelsCt'); if(rc) rc.textContent=DB.rels.length;
  const mc=document.getElementById('navMemCt'); if(mc) mc.textContent=(DB.memories||[]).length;
  const sc=document.getElementById('navStoryCt'); if(sc) sc.textContent=(DB.stories||[]).length;
  if(document.getElementById('p-home') && document.getElementById('p-home').classList.contains('active')) renderHome();
  if(document.getElementById('p-rels').classList.contains('active'))renderRels();
  if(document.getElementById('p-graph').classList.contains('active'))renderGraph(true);
  const pm=document.getElementById('p-memories'); if(pm && pm.classList.contains('active'))renderMemories();
  const ps=document.getElementById('p-stories'); if(ps && ps.classList.contains('active'))renderStories();
}
