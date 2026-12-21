/* 'How are two people related' — kinship term logic. */
function toggleRelate(){
  const box=document.getElementById('relateBox');
  const open=box.style.display==='none';
  box.style.display=open?'block':'none';
  document.getElementById('relateBtn').textContent=open?'How are two people related? ▴':'How are two people related? ▾';
  if(open){ fillSelect(document.getElementById('relA'),'— person A —'); fillSelect(document.getElementById('relB'),'— person B —'); }
}
// map of personId -> generations-up distance to each ancestor (0 = self)
function ancestorDistances(id){
  const dist={[id]:0}; const q=[[id,0]];
  while(q.length){ const [cur,d]=q.shift();
    parentsOf(cur).forEach(p=>{ if(dist[p]===undefined||d+1<dist[p]){ dist[p]=d+1; q.push([p,d+1]); } });
  }
  return dist;
}
function ordinal(n){ const s=['th','st','nd','rd'],v=n%100; return n+(s[(v-20)%10]||s[v]||s[0]); }
function timesRemoved(n){ return n===1?'once removed':n===2?'twice removed':n===3?'thrice removed':n+' times removed'; }

// Pick a gendered word based on B's gender ('m'/'f'/'' = unspecified -> neutral).
function g(genderB,male,female,neutral){ return genderB==='m'?male:genderB==='f'?female:neutral; }

// Core: classify the consanguineous (blood) relationship from A to B.
// genderB is B's gender code; it selects father/mother, aunt/uncle, etc.
function kinshipTerm(aDist,bDist,genderB){
  // aDist = generations from common ancestor down to A; bDist = down to B
  if(aDist===0&&bDist===0) return 'the same person';
  // direct line
  if(aDist===0) return descendTerm(bDist,genderB);  // B is A's descendant
  if(bDist===0) return ascendTerm(aDist,genderB);    // B is A's ancestor
  if(aDist===1&&bDist===1) return g(genderB,'brother','sister','sibling');
  // aunt/uncle & niece/nephew (one side is 1)
  if(aDist===1){ // A is parent-level, B deeper -> B is A's niece/nephew line
    const greats=bDist-2; return (greats>0?greatPrefix(greats):'')+g(genderB,'nephew','niece','niece or nephew');
  }
  if(bDist===1){ const greats=aDist-2; return (greats>0?greatPrefix(greats):'')+g(genderB,'uncle','aunt','aunt or uncle'); }
  // cousins (gender doesn't change the English term)
  const cousinDegree=Math.min(aDist,bDist)-1;
  const removed=Math.abs(aDist-bDist);
  let term=ordinal(cousinDegree)+' cousin';
  if(removed) term+=' '+timesRemoved(removed);
  return term;
}
function descendTerm(d,genderB){ // B is d generations below A
  if(d===1) return g(genderB,'son','daughter','child');
  if(d===2) return g(genderB,'grandson','granddaughter','grandchild');
  return greatPrefix(d-2)+g(genderB,'grandson','granddaughter','grandchild');
}
function ascendTerm(d,genderB){ // B is d generations above A
  if(d===1) return g(genderB,'father','mother','parent');
  if(d===2) return g(genderB,'grandfather','grandmother','grandparent');
  return greatPrefix(d-2)+g(genderB,'grandfather','grandmother','grandparent');
}
function greatPrefix(n){ return 'great-'.repeat(n)+(n>0?'':''); }

function computeRelation(){
  const a=document.getElementById('relA').value, b=document.getElementById('relB').value;
  const out=document.getElementById('relateResult');
  if(!a||!b){ out.innerHTML='<div class="relate-result" style="color:var(--ink-soft)">Pick two people.</div>'; return; }
  if(a===b){ out.innerHTML='<div class="relate-result">They are the same person.</div>'; return; }
  const A=byId(a), B=byId(b);

  // 1) direct spouse?
  const spouseRel=DB.rels.find(r=>r.type.startsWith('partner')&&((r.a===a&&r.b===b)||(r.a===b&&r.b===a)));
  // 2) blood: find common ancestors
  const da=ancestorDistances(a), db=ancestorDistances(b);
  const common=Object.keys(da).filter(x=>db[x]!==undefined);
  let best=null;
  common.forEach(x=>{ const tot=da[x]+db[x]; if(!best||tot<best.tot) best={anc:x,tot,ad:da[x],bd:db[x]}; });

  let headline='', path='';
  if(best && !(best.ad===0&&best.bd===0)){
    // B's relationship TO A: B is 'bd' down, A is 'ad' down from common ancestor
    const term=kinshipTerm(best.ad,best.bd,B.gender||'');
    headline=`${shortName(B)} is ${shortName(A)}'s <b>${term}</b>.`;
    const ancName=shortName(byId(best.anc));
    if(best.anc===a) path=`${shortName(B)} descends directly from ${shortName(A)}.`;
    else if(best.anc===b) path=`${shortName(A)} descends directly from ${shortName(B)}.`;
    else path=`Their nearest shared ancestor is <span class="step">${escapeHtml(ancName)}</span> — ${shortName(A)} is ${best.ad} generation${best.ad>1?'s':''} down, ${shortName(B)} is ${best.bd} down.`;
  } else if(spouseRel){
    const st=spouseRel.type.split('-')[1];
    const spouseWord=st==='married'?g(B.gender||'','husband','wife','spouse'):st==='partnered'?'partner':'former '+st+' partner';
    headline=`${shortName(B)} is ${shortName(A)}'s <b>${spouseWord}</b>.`;
  } else if(spouseRel===undefined && marriedInPath(a,b)){
    headline=marriedInPath(a,b);
  } else {
    headline=`No blood or marriage connection found between ${shortName(A)} and ${shortName(B)} in the recorded data.`;
    path='They may still be connected through people not yet entered, or only by marriage further out than this tool traces.';
  }
  // if also spouses AND blood (rare), mention both
  if(best && !(best.ad===0&&best.bd===0) && spouseRel){
    path+=` They are also recorded as partners.`;
  }
  out.innerHTML=`<div class="relate-result"><div class="relate-headline">${headline}</div>${path?`<div class="relate-path">${path}</div>`:''}</div>`;
}
// detect simple married-in relationships (A's relative married B, etc.) — one hop
function marriedInPath(a,b){
  // is B the spouse of one of A's blood relatives?
  const da=ancestorDistances(a);
  for(const r of DB.rels){
    if(!r.type.startsWith('partner')) continue;
    const pair=[r.a,r.b];
    if(pair.includes(b)){
      const other=r.a===b?r.b:r.a;
      // is 'other' a blood relative of A?
      const dOther=ancestorDistances(other), dA=ancestorDistances(a);
      const sharesAnc=Object.keys(dOther).some(x=>dA[x]!==undefined);
      if(sharesAnc) return `${shortName(byId(b))} is connected to ${shortName(byId(a))} by marriage (married to ${shortName(byId(other))}, a blood relative).`;
    }
  }
  return null;
}
