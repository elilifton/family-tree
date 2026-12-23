/* Shared helpers — loaded first so every other module can use them. */
function trim(s,n){ return s.length>n?s.slice(0,n-1)+'…':s; }
function escapeHtml(s){ return (s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
let toastT;
function toast(msg){ const el=document.getElementById('toast'); el.innerHTML=escapeHtml(msg); el.classList.add('show'); clearTimeout(toastT); toastT=setTimeout(()=>el.classList.remove('show'),2600); }
function showUndoToast(msg){
  const el=document.getElementById('toast');
  el.innerHTML=escapeHtml(msg)+' <button class="tiny" style="margin-left:10px;background:var(--paper-2);color:var(--ink);border:none;padding:3px 9px" onclick="undoDelete();document.getElementById(\'toast\').classList.remove(\'show\')">Undo</button>';
  el.classList.add('show'); clearTimeout(toastT); toastT=setTimeout(()=>el.classList.remove('show'),6000);
}
/* ---------- helpers ---------- */
const byId = id => DB.people.find(p=>p.id===id);
function fullName(p){ if(!p)return'Unknown'; const m=p.maiden?` (${p.maiden})`:''; return ([p.first,p.last].filter(Boolean).join(' ').trim()+m)||'Unnamed'; }
function shortName(p){ return p?([p.first,p.last].filter(Boolean).join(' ').trim()||'Unnamed'):'Unknown'; }
function lifespan(p){
  if(!p) return '';
  const rawB=p.born||'', rawD=p.died||'';
  const b = rawB==='?' ? '?' : rawB;
  // death side depends on status: explicit-unknown person, deceased, or living
  let d;
  if(rawD==='?') d='?';                       // deceased, date unknown
  else if(rawD) d=rawD;                        // deceased with a date
  else if(p.lifeUnknown) d='?';               // we don't know if living/dead
  else d='living';
  if(!b && d==='living') return '';           // nothing known worth showing
  if(!b && !rawD && p.lifeUnknown) return '';
  return `${b||'?'} – ${d}`;
}
const isCurrent = type => type==='partner-married'||type==='partner-partnered';
function initials(p){ return ((p.first||'?')[0]||'')+((p.last||'')[0]||''); }
// avatar as <img> if photo exists, else initials fallback circle
function avatarHTML(p,size){
  if(p.photo) return `<img class="avatar" style="width:${size}px;height:${size}px" src="${p.photo}" alt="">`;
  return `<span class="avatar avatar-fallback" style="width:${size}px;height:${size}px;font-size:${Math.round(size*0.38)}px">${escapeHtml(initials(p))}</span>`;
}
