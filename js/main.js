/* Seed demo data + startup wiring. Loaded last. */
/* ---------- seed demo: includes a remarriage with kids from both unions ---------- */
(function seed(){
  const mk=(first,last,born,died,bplace)=>{const id=uid();DB.people.push({id,first,last,maiden:'',born,died:died||'',bplace:bplace||'',dplace:''});return id;};
  const g1=mk('Margaret','Hale','1938','2019','Leeds');
  const g2=mk('Arthur','Hale','1935','2008','York');
  const susan=mk('Susan','Carter','1962','','Leeds');
  const david=mk('David','Carter','1960','','Manchester');     // current spouse
  const tom=mk('Tom','Reed','1958','','Bristol');              // Susan's ex
  const eli=mk('Eli','Carter','1990','','New York');           // David + Susan
  const nora=mk('Nora','Carter','1993','','New York');         // David + Susan
  const jake=mk('Jake','Reed','1985','','Bristol');            // Tom + Susan (past union)
  DB.rels.push(
    {id:uid(),type:'partner-married',a:g1,b:g2,year:'1959'},
    {id:uid(),type:'parent',a:g1,b:susan},{id:uid(),type:'parent',a:g2,b:susan},
    {id:uid(),type:'partner-married',a:susan,b:david,year:'1988'},
    {id:uid(),type:'partner-divorced',a:susan,b:tom,year:'1984'},
    {id:uid(),type:'parent',a:susan,b:eli},{id:uid(),type:'parent',a:david,b:eli},
    {id:uid(),type:'parent',a:susan,b:nora},{id:uid(),type:'parent',a:david,b:nora},
    {id:uid(),type:'parent',a:susan,b:jake},{id:uid(),type:'parent',a:tom,b:jake}
  );
})();
normalizeDB();
applyFamilyName();          // set cover/rail/title/favicon from DB.meta
onModeChange();
showTab('home');            // open on the Home view, behind the cover
renderAll();
// Offer to restore a browser backup from a previous session, if one exists.
maybeRestore();
applyFamilyName();          // re-apply in case restore changed the family name
showTab('home');
document.getElementById('detailScrim').addEventListener('click',e=>{ if(e.target.id==='detailScrim') closeDetail(); });
document.getElementById('scrim').addEventListener('click',e=>{ if(e.target.id==='scrim') closeModal(); });
document.getElementById('printScrim').addEventListener('click',e=>{ if(e.target.id==='printScrim') closePrint(); });
window.addEventListener('resize',()=>{ if(document.getElementById('p-graph').classList.contains('active'))applyView(); });
updateSaveIndicator('saved');   // reflect initial state in the sidebar
