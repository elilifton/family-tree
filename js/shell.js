/* App shell: the book cover + page-turn, the configurable family name,
   and small shell interactions. Loaded after the feature modules, before main. */

/* ---- Family name (configurable; persists in the local backup via DB.meta) ---- */
function familyName(){
  const n = DB.meta && DB.meta.familyName ? DB.meta.familyName.trim() : '';
  return n || 'Family Records';
}
function familyTitleText(){
  const n = DB.meta && DB.meta.familyName ? DB.meta.familyName.trim() : '';
  return n ? n : 'Family Records';   // shown big on cover + rail
}
// Apply the family name everywhere it appears: cover, rail, <title>, favicon letter.
function applyFamilyName(){
  const title=familyTitleText();
  const letter=(title.replace(/^The\s+/i,'')[0]||'F').toUpperCase();
  const set=(id,txt)=>{ const el=document.getElementById(id); if(el) el.textContent=txt; };
  set('coverTitle',title); set('railTitle',title);
  set('coverCrest',letter); set('railCrest',letter);
  document.title = title==='Family Records' ? 'Family Records' : title+' — Family Records';
  // favicon letter
  const fav=document.getElementById('favicon');
  if(fav){
    fav.href="data:image/svg+xml,"+encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='6' fill='#f4efe4'/><circle cx='16' cy='16' r='11' fill='none' stroke='#201c15' stroke-width='1.6'/><text x='16' y='21' text-anchor='middle' font-family='Georgia,serif' font-size='15' font-weight='600' fill='#201c15'>${letter}</text></svg>`);
  }
}
// Let the user set it. Called from an onboarding prompt or a future settings panel.
function setFamilyName(name){
  if(!DB.meta) DB.meta={};
  DB.meta.familyName=(name||'').trim();
  applyFamilyName(); touchDB();
  if(document.getElementById('p-home').classList.contains('active')) renderHome();
}

/* ---- The book cover ---- */
function openBook(){
  document.getElementById('cover').classList.add('open');
  document.getElementById('app').classList.add('revealed');
}
function closeBookReset(){   // used only if we ever want to replay
  document.getElementById('cover').classList.remove('open');
  document.getElementById('app').classList.remove('revealed');
}

/* ---- inactive account items (visible, silently inactive for now) ---- */
function acctSoon(){ toast('Accounts arrive with the shared, multi-family version.'); }

/* ---- first-time onboarding: ask the family name once ---- */
function maybeOnboard(){
  // only if no family name set yet and this looks like a fresh/own tree
  if(DB.meta && DB.meta.onboarded) return;
  // don't nag on the bundled demo; wait until there's at least the demo loaded
  const name=prompt("Welcome! What's this family's name?\n\nThis sets the title on the cover and throughout (you can change it later). For example: \"The Lifton Family\".\n\nLeave blank to skip for now.");
  if(name && name.trim()){ setFamilyName(name.trim()); }
  if(!DB.meta) DB.meta={};
  DB.meta.onboarded=true; touchDB();
}
