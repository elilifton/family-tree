/* Tree layout engine, rendering, scope controls, zoom/pan. */
/* ============================================================
   LAYOUT ENGINE  (the v2 core)
   Approach: build "couple units". A unit is a node-or-couple that
   shares a horizontal generation row. Children attach to the unit
   (the specific parent pair), drawn with a bracket/bus connector.
   ------------------------------------------------------------
   Constants
   ============================================================ */
const NW=196, NH=62;        // node box (wider + taller so names wrap, don't clip)
const COUPLE_GAP=30;        // gap between two bonded partners
const SIB_GAP=34;           // gap between sibling units
const GEN_GAP=78;           // vertical gap between generations
const PAD=40;
const BUS_DROP=26;          // how far the descent bus drops before the horizontal bar

function parentsOf(id){ return DB.rels.filter(r=>r.type==='parent'&&r.b===id).map(r=>r.a); }

/* Shared node card — one <foreignObject> card, used by every tree view so they
   look and behave identically (semantic zoom, hover, info button, add buttons).
   x,y = screen top-left. opts: {focus, dim, noAdd}. */
function treeNodeHTML(id,x,y,opts){
  opts=opts||{};
  const p=byId(id); if(!p) return '';
  const isF=id===opts.focus;
  const dim=!!opts.dim;
  const dec=!!p.died;
  const unk=!dec && !!p.lifeUnknown;
  const hasPhoto=!!p.photo;
  const av=hasPhoto?`<span class="av"><img src="${escapeHtml(p.photo)}" alt=""></span>`:`<span class="av">${escapeHtml(initials(p))}</span>`;
  const dates=escapeHtml(lifespan(p)||'');
  const shP=v=> v==='?'?'unknown':v;
  const placeBits=[p.bplace?'b. '+shP(p.bplace):'', p.dplace?(p.died?'d. ':'res. ')+shP(p.dplace):''].filter(Boolean).join(' · ');
  const place=escapeHtml(placeBits);
  const addBtns = opts.noAdd ? '' :
    `<button class="taddbtn up" title="Add parent" onclick="event.stopPropagation();treeAddPop(event,'${id}','parent')">+</button>`+
    `<button class="taddbtn down" title="Add child" onclick="event.stopPropagation();treeAddPop(event,'${id}','child')">+</button>`+
    `<button class="taddbtn side" title="Add partner" onclick="event.stopPropagation();treeAddPop(event,'${id}','partner')">+</button>`;
  const lifeCls=dec?'is-dead':(unk?'is-unknown':'is-living');
  const cls=['tnode', isF?'focus':'', dim?'dim':'', dec?'dec':'', hasPhoto?'has-photo':'no-photo', lifeCls].filter(Boolean).join(' ');
  return `<foreignObject x="${x}" y="${y}" width="${NW}" height="${NH}" style="overflow:visible">`+
    `<div xmlns="http://www.w3.org/1999/xhtml" class="${cls}" `+
    `onclick="nodeClick('${id}')" onmouseenter="treeHover(event,'${id}')" onmouseleave="treeHoverOut()">`+
      `<span class="life-dot" title="${dec?'deceased':(unk?'living/deceased unknown':'living')}"></span>`+
      `<button class="tinfo" title="View full profile" onclick="event.stopPropagation();openFromTree('${id}')">i</button>`+
      `${av}`+
      `<div class="who"><div class="tnm">${escapeHtml(shortName(p))}</div>`+
        `<div class="tdt">${dates}</div>`+
        `${place?`<div class="tplace">${place}</div>`:''}</div>`+
      `${addBtns}`+
    `</div></foreignObject>`;
}
function childrenOf2(id){ return DB.rels.filter(r=>r.type==='parent'&&r.a===id).map(r=>r.b); }
// Children of a UNIT (1 or 2 members). A child belongs here if EITHER member
// is a parent — this handles children linked to only one spouse, and children
// from a past union where the person is now bonded to someone else.
// To avoid drawing a child under two different units, each child is assigned to
// a single "home" unit elsewhere (childHome map); pass it to filter.
function childrenOfUnit(members){
  const set=new Set(members);
  return DB.people.filter(pe=>{
    const par=parentsOf(pe.id);
    return par.some(p=>set.has(p));
  }).map(pe=>pe.id);
}
function partnerLinks(id,includePast){
  return DB.rels.filter(r=>r.type.startsWith('partner')&&(r.a===id||r.b===id)&&(includePast||isCurrent(r.type)))
    .map(r=>({other:r.a===id?r.b:r.a,status:r.type.split('-')[1],current:isCurrent(r.type),year:r.year||''}));
}

// tree orientation: 'td' top-down (default) or 'lr' left-to-right
let ORIENT='td';
// people whose branch the user has manually collapsed (hide descendants/ancestors past them)
const collapsed=new Set();
// descent buses the user has folded, keyed by the sorted member ids of the
// parent couple (e.g. "p3|p7"). Folding a bus hides everyone below that couple.
const collapsedBus=new Set();
// Is this child's descent hidden because its parent bus is folded? A child
// descends from a bus whose key is the sorted set of its positioned parents;
// but a child may have just one recorded parent, so we test every couple key
// that any of its parents participates in, plus the single-parent key.
function busFoldedForChild(childId){
  if(!collapsedBus.size) return false;
  const par=parentsOf(childId);
  if(!par.length) return false;
  // single-parent bus key
  if(par.length===1 && collapsedBus.has(par[0])) return true;
  // any couple the parents form
  for(const key of collapsedBus){
    const members=key.split('|');
    if(members.length>=2 && members.every(m=>par.includes(m))) return true;
    if(members.length===1 && par.includes(members[0]) && par.length===1) return true;
  }
  return false;
}
// Count how many people sit below a folded bus (for the "+N" badge).
function countBranch(u){
  const start=DB.people.filter(pe=>{ const pr=parentsOf(pe.id); return u.members.some(mm=>pr.includes(mm)); }).map(pe=>pe.id);
  const seen=new Set(), q=[...start];
  while(q.length){ const c=q.shift(); if(seen.has(c))continue; seen.add(c); childrenOf2(c).forEach(k=>q.push(k)); }
  return seen.size;
}

/* Determine generation levels via BFS from focus (negative=up).
   opts: {dir, includePast, maxUp, maxDown, line, immediate}
   line: 'all' follow both parents; 'surname' follow only the parent whose
   surname matches the focus person; 'other' follow the other parent. */
function computeLevels(focus,opts){
  const {dir,includePast,maxUp,maxDown,line,immediate,showSpouses}=opts;
  const focusSurname=(byId(focus)||{}).last||'';
  const level={[focus]:0}; const q=[focus]; const seen=new Set([focus]);
  const lineExcluded=new Set();   // parents dropped by the one-line filter

  // which parents to follow when ascending.
  // 'all' follows everyone. 'p1'/'p2' follow only ONE of the focus person's
  // two parents (their first/second as entered), then the full tree above that
  // parent. This is explicit and reliable, unlike guessing from surnames.
  function parentsToFollow(id){
    const par=parentsOf(id);
    if(line==='all') return par;
    if(id===focus && par.length>=2){
      const keep = line==='p1' ? par[0] : par[1];
      par.filter(p=>p!==keep).forEach(p=>lineExcluded.add(p));
      return [keep];
    }
    return par;   // above the chosen parent, show their full ancestry
  }

  while(q.length){
    const cur=q.shift(), L=level[cur];
    if(immediate && cur!==focus) continue;           // immediate: don't expand past neighbors
    if(collapsed.has(cur) && cur!==focus) continue;  // manual collapse stops expansion here
    if(dir!=='down' && -L<maxUp){
      parentsToFollow(cur).forEach(p=>{ if(!seen.has(p)){seen.add(p);level[p]=L-1;q.push(p);} });
    }
    if(dir!=='up' && L<maxDown){
      DB.rels.filter(r=>r.type==='parent'&&r.a===cur).map(r=>r.b)
        .forEach(c=>{ if(!seen.has(c)&&!busFoldedForChild(c)){seen.add(c);level[c]=L+1;q.push(c);} });
    }
  }
  // partners share the level of their mate (so couples sit together),
  // except a co-parent deliberately dropped by the one-line filter.
  // When showSpouses is off (blood-relatives-only descendant view), skip this.
  let changed=showSpouses;
  while(changed){ changed=false;
    DB.rels.filter(r=>r.type.startsWith('partner')).forEach(r=>{
      if(!includePast&&!isCurrent(r.type))return;
      if(level[r.a]!==undefined&&level[r.b]===undefined&&!lineExcluded.has(r.b)){level[r.b]=level[r.a];seen.add(r.b);changed=true;}
      if(level[r.b]!==undefined&&level[r.a]===undefined&&!lineExcluded.has(r.a)){level[r.a]=level[r.b];seen.add(r.a);changed=true;}
    });
  }
  // living-only filter (applied last so it can't strip a needed connector mid-walk)
  if(opts.livingOnly){
    Object.keys(level).forEach(id=>{ const p=byId(id); if(p&&p.died&&id!==focus) delete level[id]; });
  }
  return level;
}

/* ============================================================================
   VIEW DISPATCH — the app offers several tree VIEW TYPES that share one graph
   layer (parentsOf / childrenOf2 / byId / partnerLinks / computeLevels) but
   draw it differently. renderGraph() is the single entry point everything calls;
   it routes to the renderer for the active view.
     - 'flow'     : the generational flow layout (descendants / ancestors / both)
                    via the tidy packer — the original view. Great for descendants.
     - 'pedigree' : ancestors as a left→right bracket — handles the exponential
                    doubling that the flow layout can't show past a few gens.
   Future renderers (fan, hourglass, timeline) slot in here the same way.
   ========================================================================== */
let treeView='flow';
function setTreeView(v){
  if(treeView===v) return;
  treeView=v;
  document.querySelectorAll('.viewpick [data-view]').forEach(b=>b.classList.toggle('on', b.dataset.view===v));
  // the flow-only controls (orientation, scope dir, collapse…) don't all apply
  // to pedigree; dim the ones that don't rather than remove them.
  syncViewControls();
  renderGraph(true);
}
function syncViewControls(){
  const ped = treeView==='pedigree';
  // orientation + descendants/ancestors direction are flow concepts
  [['orientBtn',ped],['gDir',ped]].forEach(([id,dim])=>{
    const el=document.getElementById(id); if(el){ el.style.opacity=dim?0.4:1; el.disabled=dim; }
  });
}
function renderGraph(resetView){
  if(treeView==='pedigree'){ renderPedigree(resetView); return; }
  renderFlow(resetView);
}
function renderFlow(resetView){
  const focusSel=document.getElementById('gFocus'), prev=focusSel.value;
  fillSelect(focusSel,'');
  if([...focusSel.options].some(o=>o.value===prev))focusSel.value=prev;
  // keep the Trace-line dropdown in sync (same people list)
  const line2=document.getElementById('gLine2');
  if(line2){ const pv=line2.value; fillSelect(line2,'— none —'); if([...line2.options].some(o=>o.value===pv))line2.value=pv; }
  const focus=focusSel.value, dir=document.getElementById('gDir').value, includePast=document.getElementById('gPast').checked;
  const svg=document.getElementById('svg');

  /* Orientation + layout-space box dimensions.
     The engine always packs along layout-x (the "sibling" axis) and stacks
     generations along layout-y. In the left-to-right view the final picture is
     rotated 90°, so the sibling axis ends up VERTICAL on screen and the
     generation axis HORIZONTAL. For packing to be tight and correct in both
     views, a node's size ALONG EACH LAYOUT AXIS must match the screen dimension
     that axis maps to:
        BX = size along layout-x (sibling axis)  -> screen height NH in LR, width NW in TD
        BY = size along layout-y (generation axis)-> screen width NW in LR, height NH in TD
     After the rotation the on-screen card is always NW×NH. */
  const LR = (ORIENT==='lr');
  const BX = LR ? NH : NW;    // sibling-axis box extent in layout space
  const BY = LR ? NW : NH;    // generation-axis box extent in layout space
  // keep the orientation button label in sync even on a plain re-render
  const _ob=document.getElementById('orientBtn'); if(_ob) _ob.innerHTML = LR ? '➡ Left-to-right' : '⬇ Top-down';

  if(!focus){
    svg.setAttribute('width',460);svg.setAttribute('height',120);
    svg.innerHTML=`<text x="20" y="60" font-family="Inter" font-size="14" fill="#5c574c">Add people and relationships, then choose someone to center on.</text>`;
    return;
  }

  const upRaw=+document.getElementById('gUp').value, downRaw=+document.getElementById('gDown').value;
  const immediate=document.getElementById('gImmediate').checked;
  const opts={
    dir, includePast,
    maxUp: immediate?1:(upRaw>=8?Infinity:upRaw),
    maxDown: immediate?1:(downRaw>=8?Infinity:downRaw),
    line: document.getElementById('gLine').value,
    immediate,
    showSpouses: document.getElementById('gSpouses').checked,
    livingOnly: document.getElementById('gLivingOnly').checked
  };
  const level=computeLevels(focus,opts);
  const inView=new Set(Object.keys(level));
  const st=document.getElementById('scopeStatus');
  if(st){
    const who=shortName(byId(focus));
    const lead = dir==='down' ? `Descendants of ${who}: ${inView.size} people` : `Showing ${inView.size} of ${DB.people.length} people`;
    st.textContent=`${lead}. Click a box to recenter; click the centered person again to collapse/expand its branches.`;
  }

  /* ----- Build couple-units per generation row -----
     For each level, group people into units. A unit is either
     {members:[id]} (single) or {members:[id,id], status, current}.
     Each person belongs to at most one unit per row; if a person has
     multiple partners in view, we create multiple adjacent units that
     share that person (handled by placing the shared person once and
     chaining). For clarity in v2 we render the person once and bond
     them to their *current* partner tightly; past partners attach as
     a separate small unit beside them. */
  const pos={};                  // id -> {x,y}
  const rows={};                 // level -> [units]
  const placed=new Set();
  const extraLinks=[];           // ex-partners that couldn't sit adjacent -> draw an arc

  // The distinct generation levels are the VALUES of `level` (e.g. -1,0,1),
  // not its keys (which are person IDs). Collect unique values and sort.
  const distinctLevels=[...new Set(Object.values(level))].sort((a,b)=>a-b);
  distinctLevels.forEach(L=>{
    const peopleAtL=Object.keys(level).filter(id=>level[id]===L);
    const units=[];
    peopleAtL.forEach(id=>{
      if(placed.has(id))return;
      const links=partnerLinks(id,includePast).filter(l=>level[l.other]===L&&inView.has(l.other));
      // Choose the partner to sit ADJACENT to. Priority:
      //   1. a partner this person had in-view children with (descent reads cleanly)
      //   2. otherwise a current partner
      //   3. otherwise any past partner
      // The non-chosen partners become arc links.
      const hasKidsWith=other=> DB.people.some(pe=>{ const par=parentsOf(pe.id); return inView.has(pe.id)&&par.includes(id)&&par.includes(other); });
      const withKids=links.find(l=>!placed.has(l.other)&&hasKidsWith(l.other));
      const current=links.find(l=>l.current&&!placed.has(l.other));
      const past=links.find(l=>!l.current&&!placed.has(l.other));
      const chosen = withKids || current || past;
      if(chosen){
        units.push({members:[id,chosen.other],status:chosen.status,current:chosen.current,year:chosen.year});
        placed.add(id);placed.add(chosen.other);
        links.filter(l=>l.other!==chosen.other).forEach(l=>extraLinks.push({from:id,to:l.other,status:l.status,current:l.current,year:l.year}));
      } else {
        units.push({members:[id]}); placed.add(id);
        links.forEach(l=>extraLinks.push({from:id,to:l.other,status:l.status,current:l.current,year:l.year}));
      }
    });
    rows[L]=units;
  });

  /* ----- Width of a unit ----- */
  const unitWidth=u=> u.members.length===2 ? BX*2+COUPLE_GAP : BX;

  /* ----- Tidy-tree positioning -----
     Naive per-row packing put children nowhere near their parents, so
     descent lines sprayed across the canvas and looked broken. Instead we
     build a unit-tree (each unit's children are the units containing its
     kids) and lay it out with a post-order walk: leaves pack left-to-right,
     each parent centers over the span of its children, and we track the
     rightmost x used per level to prevent subtrees from overlapping. */
  const levelsSorted=Object.keys(rows).map(Number).sort((a,b)=>a-b);
  // Generation pitch = generation-axis box extent + the inter-generation gap.
  // BY is NW in LR (generations run horizontally, must clear the card width) and
  // NH in TD (generations stack, clear the card height).
  const GENPITCH = BY + GEN_GAP;
  const rowY={}; levelsSorted.forEach((L,i)=>rowY[L]=PAD+i*GENPITCH);

  // index: person -> their unit, and give each unit an id + level
  const unitOf={};
  levelsSorted.forEach(L=> rows[L].forEach((u,i)=>{ u.level=L; u.uid=L+'_'+i; u.members.forEach(m=>unitOf[m]=u); }));

  // Assign each in-view child to exactly ONE "home" unit so it's drawn once.
  // Scoring, best first:
  //   +2  unit holds BOTH parents (intact couple)
  //   +1  the parent in this unit is "in-line" (has their own parent in view,
  //        i.e. is a blood descendant within the tree, not married-in)
  //   +0  unit holds one parent who is married-in
  // This keeps a child from a PAST union (e.g. parent later remarried someone
  // else) attached to the blood parent's subtree instead of floating off the
  // married-in ex.
  const childHome={};   // childId -> unit
  const hasParentInView=id=> parentsOf(id).some(p=>inView.has(p));
  Object.keys(level).forEach(cid=>{
    const par=parentsOf(cid).filter(p=>inView.has(p));
    if(!par.length) return;
    let best=null, bestScore=-1;
    const cand=new Set(par.map(p=>unitOf[p]).filter(Boolean));
    cand.forEach(u=>{
      if(u.level!==level[cid]-1) return;
      const here=u.members.filter(m=>par.includes(m));
      let score=here.length===2 ? 2 : (here.some(m=>hasParentInView(m)) ? 1 : 0);
      if(score>bestScore){ bestScore=score; best=u; }
    });
    if(best) childHome[cid]=best;
  });

  // children-units of a unit = distinct units of children whose HOME is this unit
  function childUnitsOf(u){
    const seenU=new Set(), out=[];
    Object.keys(childHome).forEach(cid=>{
      if(childHome[cid]!==u) return;
      const cu=unitOf[cid]; if(cu&&!seenU.has(cu.uid)){seenU.add(cu.uid);out.push(cu);}
    });
    out.sort((a,b)=>{
      const ay=+( (byId(a.members[0])||{}).born )||9999, by=+( (byId(b.members[0])||{}).born )||9999;
      return ay-by;
    });
    return out;
  }
  // children (people) whose home is this unit, for descent-line drawing
  function homeKids(u){ return Object.keys(childHome).filter(cid=>childHome[cid]===u); }

  // A single-person unit whose only tie to the tree is an ex-partner link
  // should NOT be a root (that would float it off as its own tree). We place
  // these beside their former partner afterward.
  const exOnlyUnit=u=>{
    if(u.members.length!==1) return false;
    const m=u.members[0];
    const isChildSomewhere=childHome[m]!==undefined; // they descend from someone in view
    const hasExLink=extraLinks.some(l=>l.from===m||l.to===m);
    const hasKidsHere=homeKidsExist(u);
    return hasExLink && !isChildSomewhere && !hasKidsHere;
  };
  function homeKidsExist(u){ return Object.keys(childHome).some(cid=>childHome[cid]===u); }

  // roots = units with no parent IN VIEW (topmost ancestors), minus ex-only units
  const childUnitIds=new Set();
  levelsSorted.forEach(L=> rows[L].forEach(u=> childUnitsOf(u).forEach(cu=>childUnitIds.add(cu.uid)) ));
  const roots=[];
  levelsSorted.forEach(L=> rows[L].forEach(u=>{ if(!childUnitIds.has(u.uid) && !exOnlyUnit(u)) roots.push(u); }));

  /* Recursive subtree layout (Reingold–Tilford style, simplified).
     Each unit owns a horizontal "slot." Leaves take their own width.
     A parent's subtree width is the sum of its children's subtree widths
     (plus gaps); the parent is centered over that span. We lay subtrees
     out left-to-right with a running cursor per call, so sibling subtrees
     never overlap and every parent sits directly above its children. */
  const placedUnits=new Set();
  // layoutSubtree returns the [left,right] x-extent it occupied
  function layoutSubtree(u, leftStart){
    if(placedUnits.has(u.uid)){
      // shared node (rare in graphs): leave where it is
      return [u.x, u.x+unitWidth(u)];
    }
    placedUnits.add(u.uid);
    u.y=rowY[u.level];
    const kids=childUnitsOf(u).filter(cu=>!placedUnits.has(cu.uid));
    const w=unitWidth(u);
    if(kids.length===0){
      u.x=leftStart;
      return [u.x, u.x+w];
    }
    // lay out children left to right starting at leftStart
    let cursor=leftStart, childLeft=Infinity, childRight=-Infinity;
    kids.forEach(k=>{
      const [l,r]=layoutSubtree(k, cursor);
      childLeft=Math.min(childLeft,l); childRight=Math.max(childRight,r);
      cursor=r+SIB_GAP;
    });
    // center parent over the children span
    const span=(childLeft+childRight)/2;
    u.x=span-w/2;
    // the subtree's extent is the wider of (parent box) and (children span)
    const left=Math.min(u.x, childLeft);
    const right=Math.max(u.x+w, childRight);
    // if parent box pokes left of childLeft, nudge whole child block right
    if(u.x<childLeft && u.x<leftStart){
      // keep parent at leftStart instead and recenter children under it
      const dx=leftStart-u.x; u.x+=dx;
    }
    return [Math.min(left,leftStart), right];
  }
  // place each root tree, stacking them left to right
  let rootCursor=PAD;
  roots.forEach(r=>{ const [,right]=layoutSubtree(r, rootCursor); rootCursor=right+SIB_GAP*2; });
  // Place any unreached units (isolated, or a detached ex-partner who couldn't
  // bond adjacently). For a detached ex, sit them right beside the partner they
  // were with, shoving that row's later units right to make room — so the
  // ex-partner arc stays short instead of spanning the whole canvas.
  const levelRight={}; levelsSorted.forEach(L=>levelRight[L]=PAD);
  levelsSorted.forEach(L=> rows[L].forEach(u=>{ if(placedUnits.has(u.uid)) levelRight[L]=Math.max(levelRight[L],u.x+unitWidth(u)+SIB_GAP); }));

  // who is each unplaced unit's "anchor" (an already-placed ex/partner)?
  function exAnchorX(u){
    // look through extraLinks for a link touching this unit's member(s)
    for(const m of u.members){
      const lk=extraLinks.find(l=>(l.from===m&&pos2(l.to))||(l.to===m&&pos2(l.from)));
      if(lk){ const otherId=lk.from===m?lk.to:lk.from; const ou=unitOf[otherId]; if(ou&&placedUnits.has(ou.uid)) return ou.x+unitWidth(ou); }
    }
    return null;
  }
  // helper: is this person already positioned (their unit placed)?
  function pos2(id){ const u=unitOf[id]; return u&&placedUnits.has(u.uid); }

  levelsSorted.forEach(L=> rows[L].forEach(u=>{
    if(placedUnits.has(u.uid)) return;
    const w=unitWidth(u);
    const anchorRight=exAnchorX(u);
    if(anchorRight!=null){
      // desired x: just right of the anchor partner
      let desired=anchorRight+SIB_GAP;
      // shove any placed units on this level that sit at/after desired to the right
      const shift=w+SIB_GAP;
      rows[L].forEach(other=>{ if(other!==u && placedUnits.has(other.uid) && other.x>=desired){ shiftUnitTree(other,shift); } });
      u.x=desired; u.y=rowY[L]; placedUnits.add(u.uid);
      levelRight[L]=Math.max(levelRight[L], u.x+w+SIB_GAP);
    } else {
      u.x=levelRight[L]; u.y=rowY[L]; levelRight[L]=u.x+w+SIB_GAP; placedUnits.add(u.uid);
    }
  }));

  // shift a placed unit and its descendant subtree right by dx (keeps kids aligned)
  function shiftUnitTree(u,dx){
    u.x+=dx;
    childUnitsOf(u).filter(cu=>placedUnits.has(cu.uid)).forEach(cu=>shiftUnitTree(cu,dx));
  }

  // commit member positions and compute extent
  let maxRight=0, minLeft=Infinity;
  levelsSorted.forEach(L=> rows[L].forEach(u=>{
    u.members.forEach((m,idx)=>{ pos[m]={x:u.x+idx*(BX+COUPLE_GAP),y:u.y}; });
    maxRight=Math.max(maxRight,u.x+unitWidth(u));
    minLeft=Math.min(minLeft,u.x);
  }));
  // normalize so leftmost is at PAD
  const norm=PAD-minLeft;
  if(norm!==0){ Object.keys(pos).forEach(id=>pos[id].x+=norm); maxRight+=norm; }

  /* ----- Collision-resolution pass -----
     Guarantee no two boxes overlap: within each generation row, sort by x and
     push any box that starts before the previous one ends rightward by just
     enough (plus a gap). This can't create new overlaps because we only ever
     move boxes right, in order. It may widen the tree slightly, which is the
     correct trade for never overlapping. Runs on final per-person positions,
     so it catches overlaps from any layout path (remarriages, ex-arcs, etc.). */
  (function resolveCollisions(){
    const GAP=14;                 // min gap between boxes along the sibling axis
    const byRow={};
    Object.keys(pos).forEach(id=>{ const y=Math.round(pos[id].y); (byRow[y]||(byRow[y]=[])).push(id); });
    let newMax=0;
    Object.keys(byRow).forEach(y=>{
      const row=byRow[y].sort((a,b)=>pos[a].x-pos[b].x);
      for(let i=1;i<row.length;i++){
        const prev=row[i-1], cur=row[i];
        const minX=pos[prev].x+BX+GAP;          // BX = sibling-axis box extent
        if(pos[cur].x<minX) pos[cur].x=minX;    // push along the axis just enough
      }
      const last=row[row.length-1];
      newMax=Math.max(newMax,pos[last].x+BX);
    });
    maxRight=Math.max(maxRight,newMax);
  })();

  /* ----- Orientation transform -----
     The layout engine always computes in top-down "layout space". For the
     left-to-right view we rotate the whole picture 90°: a layout point's
     generation axis (y, downward) becomes screen-x (rightward), and its
     sibling axis (x) becomes screen-y. Boxes keep their NW×NH shape (text
     stays upright) by transforming each node's CENTER, then re-placing the
     box around it. Every path segment is built from transformed endpoints,
     so horizontal layout segments become vertical on screen and vice versa —
     which is exactly what a rotated tree needs. (LR, BX, BY defined above.)
     A node's layout box is [x,x+BX] x [y,y+BY]; its layout center is
     (x+BX/2, y+BY/2), which T maps to the correct on-screen center. */
  // transform a layout point -> screen point
  const T = (px,py)=> LR ? {x:py, y:px} : {x:px, y:py};
  // layout-space center of a node
  const cxOf = id=> pos[id].x + BX/2;
  const cyOf = id=> pos[id].y + BY/2;
  // screen top-left of a node (card is always NW x NH on screen)
  const nodeXY = id=>{ const c=T(cxOf(id), cyOf(id)); return {x:c.x-NW/2, y:c.y-NH/2}; };
  // a segment "M ax ay L bx by" from two LAYOUT points
  const seg = (ax,ay,bx,by)=>{ const A=T(ax,ay), B=T(bx,by); return `M${A.x} ${A.y} L ${B.x} ${B.y}`; };
  // place a label given a LAYOUT anchor
  const lblAt = (px,py)=>{ const P=T(px,py); return P; };

  const unitCenterX=(p1,p2)=> p2!==undefined ? (cxOf(p1) + cxOf(p2))/2 : cxOf(p1);

  let bonds='', lineage='', nodes='', collCtrls='', genLabels='';

  /* ----- Numbered generation labels -----
     One quiet marker per generation, oldest-first (Generation 1 at the top in
     top-down, at the left in left-to-right). Placed in the gap just ahead of
     each row along the generation axis, centered on that row's sibling-axis
     span, so it works unchanged in both orientations. */
  (function drawGenLabels(){
    // sibling-axis span of each level's people (grouped by their layout-y = rowY[L])
    const span={};
    Object.keys(pos).forEach(id=>{ const L=level[id]; if(L===undefined)return;
      const x=pos[id].x; (span[L]||(span[L]={min:Infinity,max:-Infinity}));
      span[L].min=Math.min(span[L].min,x); span[L].max=Math.max(span[L].max,x+BX);
    });
    levelsSorted.forEach((L,i)=>{
      const s=span[L]; if(!s||s.min===Infinity) return;
      // TD: center the label above the row. LR: anchor it at the row's start
      // (top of the column) so it reads top-to-bottom and never clips the edge.
      const sibAnchor = LR ? s.min : (s.min+s.max)/2;
      const genPos=rowY[L]-18;                    // just ahead of the row on the gen axis
      const P=T(sibAnchor, genPos);
      const anchor = LR ? 'start' : 'middle';
      genLabels+=`<text class="genlabel" x="${P.x}" y="${P.y}" text-anchor="${anchor}">Generation ${i+1}</text>`;
    });
  })();

  // partner bonds + descent buses, iterate the units we built
  levelsSorted.forEach(L=>{
    rows[L].forEach(u=>{
      // bond line for couples: connect the two partners' inner edges along the
      // sibling axis (layout-x), at their shared generation-axis center.
      if(u.members.length===2){
        const [a,b]=u.members;
        const x1=Math.min(pos[a].x,pos[b].x)+BX, x2=Math.max(pos[a].x,pos[b].x), y=cyOf(a);
        bonds+=`<path class="bond ${u.current?'current':'past'}" d="${seg(x1,y,x2,y)}"/>`;
        const lbl=[u.current?'':u.status, u.year?(u.current?'m. '+u.year:u.year):''].filter(Boolean).join(' · ');
        if(lbl){ const LP=lblAt((x1+x2)/2, y-5); bonds+=`<text class="bondlabel" x="${LP.x}" y="${LP.y}">${escapeHtml(lbl)}</text>`; }
      }
      // descent: all children whose HOME unit is this one (handles single-linked
      // parents and kids from past unions, not just both-parent couples)
      const [p1,p2]=u.members;
      const kids=homeKids(u).filter(c=>pos[c]);
      if(kids.length){
        // Group children by their ACTUAL parent pair. A child from a past union
        // descends from (blood parent + ex), not (blood parent + current spouse),
        // so each group gets its own bus anchored at that pair's true midpoint.
        const groups={};
        kids.forEach(c=>{
          const par=parentsOf(c).filter(p=>pos[p]);
          // sibling-axis anchor = midpoint of this child's positioned parents
          const xs=par.map(p=>cxOf(p));
          const anchorX = xs.length? (Math.min(...xs)+Math.max(...xs))/2 : cxOf(p1);
          const key=anchorX.toFixed(1);
          (groups[key]||=[]).push(c);
        });
        const startY=pos[p1].y+BY;        // generation-axis bottom edge of the couple
        const barY=startY+BUS_DROP;
        Object.keys(groups).forEach(key=>{
          const cx=+key, grp=groups[key];
          const cpts=grp.map(c=>cxOf(c));
          const minX=Math.min(...cpts), maxX=Math.max(...cpts);
          // stem out from couple, cross-bar across kids, branch to each child
          lineage+=`<path class="lineage" d="${seg(cx,startY,cx,barY)}"/>`;
          lineage+=`<path class="lineage" d="${seg(Math.min(minX,cx),barY,Math.max(maxX,cx),barY)}"/>`;
          grp.forEach(c=>{ const ccx=cxOf(c); lineage+=`<path class="lineage" d="${seg(ccx,barY,ccx,pos[c].y)}"/>`; });
        });
      }
      // Collapse toggle ON THE DESCENT LINE (not the person). Folds the whole
      // branch below this couple. Only when showing descendants.
      if(dir!=='up'){
        const busKey=u.members.slice().sort().join('|');
        const realKids = DB.people.some(pe=>{ const pr=parentsOf(pe.id); return u.members.some(mm=>pr.includes(mm)); });
        if(realKids){
          const cxBus = u.members.length===2 ? unitCenterX(p1,p2) : cxOf(p1);
          const yBus = pos[p1].y+BY+2;
          const folded = collapsedBus.has(busKey);
          const inner = folded ? ('<span class="n">+'+countBranch(u)+'</span>') : '&#8211;';
          const CB=T(cxBus, yBus+11);   // transform the control's center
          collCtrls+=`<foreignObject x="${CB.x-11}" y="${CB.y-11}" width="22" height="22" style="overflow:visible">`+
            `<div xmlns="http://www.w3.org/1999/xhtml" class="tcoll" title="fold / unfold this branch" `+
            `onclick="event.stopPropagation();toggleBusCollapse('${busKey}')">${inner}</div>`+
            `</foreignObject>`;
        }
      }
    });
  });

  // Connector arcs for ex-partners that couldn't sit adjacent.
  // A dipped curve below the row links the two boxes, styled as a past union.
  const arcSeen=new Set();
  extraLinks.forEach(lk=>{
    if(!pos[lk.from]||!pos[lk.to])return;
    const key=[lk.from,lk.to].sort().join('|'); if(arcSeen.has(key))return; arcSeen.add(key);
    const ax=cxOf(lk.from), bx=cxOf(lk.to), y=pos[lk.from].y+BY;   // generation-axis edge
    const dip=Math.min(BUS_DROP-6, 18);
    const my=y+dip, midx=(ax+bx)/2;
    const cls=lk.current?'current':'past';
    // transform each control point of the dipped cubic
    const P0=T(ax,y), P1=T(ax,my), P2=T(bx,my), P3=T(bx,y);
    bonds+=`<path class="bond ${cls}" fill="none" d="M${P0.x} ${P0.y} C ${P1.x} ${P1.y}, ${P2.x} ${P2.y}, ${P3.x} ${P3.y}"/>`;
    const lbl=[lk.current?'':lk.status, lk.year||''].filter(Boolean).join(' · ');
    if(lbl){ const LP=T(midx,my+11); bonds+=`<text class="bondlabel" x="${LP.x}" y="${LP.y}">${escapeHtml(lbl)}</text>`; }
  });
  // lineage set for "Trace line" (dim everyone not on the chosen person's line)
  const traceId=(typeof lineTraceId!=='undefined')?lineTraceId:'';
  let traceSet=null;
  if(traceId && inView.has(traceId)){
    traceSet=new Set([traceId]); const q=[traceId];
    while(q.length){ const c=q.shift();
      parentsOf(c).concat(childrenOf2(c)).forEach(x=>{ if(inView.has(x)&&!traceSet.has(x)){ traceSet.add(x); q.push(x); } });
    }
  }

  Object.keys(pos).forEach(id=>{
    const {x,y}=nodeXY(id);
    nodes+=treeNodeHTML(id,x,y,{focus, dim: traceSet?!traceSet.has(id):false});
  });

  // layout-space extent, then swap axes for the left-to-right view
  const layoutW=Math.max(maxRight+PAD,460);
  const layoutH=PAD+levelsSorted.length*GENPITCH+PAD;
  const W = LR ? layoutH : layoutW;
  const H = LR ? layoutW : layoutH;
  svg.setAttribute('width',W); svg.setAttribute('height',H);
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  svg.innerHTML=genLabels+bonds+lineage+nodes+collCtrls;
  GRAPH_SIZE={W,H};
  // minimap + zoom-to-node need SCREEN positions (top-left of each box)
  const screenPos={}; Object.keys(pos).forEach(id=>{ screenPos[id]=nodeXY(id); });
  TREE_POS=screenPos; TREE_WH={W,H};  // expose for minimap
  drawMinimap();
  // Defer fit to the next frame: when switching tabs the panel may not be
  // laid out yet, so clientWidth/Height read 0. requestAnimationFrame waits
  // until the browser has measured the now-visible panel.
  if(resetView) requestAnimationFrame(()=>fitGraph(false));
}

/* ============================================================================
   PEDIGREE (ancestor bracket) RENDERER
   Focus person on the LEFT; parents to the right; grandparents further right —
   each generation doubling. Because it grows rightward and packs vertically, it
   stays readable where the flow layout would blow up. Shares the graph layer
   (parentsOf) and the node card (treeNodeHTML) and the same view/zoom/minimap.
   ========================================================================== */
function renderPedigree(resetView){
  const focusSel=document.getElementById('gFocus');
  const focus=focusSel.value;
  const svg=document.getElementById('svg');
  if(!focus){
    svg.setAttribute('width',460);svg.setAttribute('height',120);
    svg.innerHTML=`<text x="20" y="60" font-family="Inter" font-size="14" fill="#5c574c">Choose a person to see their ancestors.</text>`;
    return;
  }
  // depth: reuse the "generations up" slider (8 = all); pedigree caps hard at 7
  // so an unbounded tree can't produce thousands of boxes.
  const upRaw=+document.getElementById('gUp').value;
  const MAXGEN = Math.min(7, upRaw>=8 ? 7 : Math.max(1,upRaw));

  const COLW = NW + 70;      // horizontal distance between generations
  const ROWH = NH + 18;      // minimum vertical slot height
  const pos={};              // id -> {x,y,gen}
  const links=[];            // {childId, parentId}
  let nextSlot=0;            // running leaf slot counter (in ROWH units)
  const seen=new Set();      // cycle guard: a person already placed on this walk

  // Recursive placement. Returns the vertical slot (in ROWH units) of `id`.
  // A node sits at the midpoint of its parents; leaves take the next free slot.
  function place(id, gen){
    const parents = gen<MAXGEN ? parentsOf(id).filter(pid=>byId(pid)) : [];
    const fresh = parents.filter(pid=>!seen.has(pid));
    let slot;
    if(!fresh.length){
      slot=nextSlot; nextSlot++;
    }else{
      fresh.forEach(pid=>seen.add(pid));
      const slots=fresh.map(pid=>place(pid, gen+1));
      slot=(Math.min(...slots)+Math.max(...slots))/2;
      fresh.forEach(pid=>links.push({childId:id, parentId:pid}));
    }
    pos[id]={gen, slot};
    return slot;
  }
  seen.add(focus);
  place(focus, 0);

  // convert (gen,slot) -> screen x,y
  let maxX=0,maxSlot=0;
  Object.values(pos).forEach(v=>{ maxSlot=Math.max(maxSlot,v.slot); maxX=Math.max(maxX,v.gen); });
  const xy=id=>{ const v=pos[id]; return {x:PAD+v.gen*COLW, y:PAD+v.slot*ROWH}; };

  let nodes='', lines='', labels='';
  // elbow connectors (child right-edge -> parent left-edge)
  links.forEach(({childId,parentId})=>{
    const c=xy(childId), p=xy(parentId);
    const cx=c.x+NW, cy=c.y+NH/2, px=p.x, py=p.y+NH/2;
    const midx=(cx+px)/2;
    lines+=`<path class="lineage" d="M${cx} ${cy} H ${midx} V ${py} H ${px}"/>`;
  });
  // generation column labels (Self / Parents / Grandparents / Great-…)
  const genName=g=> g===0?'Self' : g===1?'Parents' : g===2?'Grandparents'
    : ('Great-'.repeat(g-2)+'grandparents');
  for(let g=0;g<=maxX;g++){
    labels+=`<text class="genlabel" x="${PAD+g*COLW}" y="${PAD-14}" text-anchor="start">${escapeHtml(genName(g))}</text>`;
  }
  Object.keys(pos).forEach(id=>{ const {x,y}=xy(id); nodes+=treeNodeHTML(id,x,y,{focus}); });

  const W=Math.max(PAD*2+(maxX+1)*COLW,460), H=Math.max(PAD*2+(maxSlot+1)*ROWH,200);
  svg.setAttribute('width',W); svg.setAttribute('height',H);
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  svg.innerHTML=labels+lines+nodes;
  GRAPH_SIZE={W,H};
  const screenPos={}; Object.keys(pos).forEach(id=>{ screenPos[id]=xy(id); });
  TREE_POS=screenPos; TREE_WH={W,H};
  drawMinimap();

  const st=document.getElementById('scopeStatus');
  if(st){ const who=shortName(byId(focus));
    st.textContent=`Ancestors of ${who}: ${Object.keys(pos).length} people across ${maxX+1} generation${maxX?'s':''}. Click a box to see that person's ancestors.`; }

  if(resetView) requestAnimationFrame(()=>fitGraph(false));
}
// Single click re-centers; double click zooms in. Debounced so a double
// click doesn't first fire the single-click recenter (the old jump).
let _clickT=null, _clickId=null;
function nodeClick(id){
  if(_clickT && _clickId===id){        // second click = double
    clearTimeout(_clickT); _clickT=null; _clickId=null; zoomToNode(id); return;
  }
  _clickId=id;
  _clickT=setTimeout(()=>{ _clickT=null; _clickId=null; recenter(id); }, 230);
}
function recenter(id){
  const cur=document.getElementById('gFocus').value;
  if(id===cur){ zoomToNode(id); return; }   // re-click the center = zoom to it
  collapsed.delete(id);                       // expand a node when you navigate to it
  document.getElementById('gFocus').value=id; renderGraph(true);
}

/* ---------- hover preview card ---------- */
let _hoverT=null, _hoverId=null;
// where the card should live: inside the fullscreen element if we're in
// fullscreen (body-level nodes aren't rendered then), else on body.
function hoverHost(){ return document.fullscreenElement || document.body; }
function treeHover(ev,id){
  clearTimeout(_hoverT); _hoverId=id;
  const p=byId(id); if(!p) return;
  let card=document.getElementById('treeHoverCard');
  if(!card){ card=document.createElement('div'); card.id='treeHoverCard'; card.className='tree-hover';
    card.addEventListener('mouseenter',()=>clearTimeout(_hoverT));
    card.addEventListener('mouseleave',treeHoverOut);
  }
  const host=hoverHost();
  if(card.parentNode!==host) host.appendChild(card);   // re-home for fullscreen
  const av=p.photo?`<div class="th-photo"><img src="${escapeHtml(p.photo)}" alt=""></div>`:`<div class="th-photo th-initials">${escapeHtml(initials(p))}</div>`;
  const dates=escapeHtml(lifespan(p)||'');
  const status=p.died?'<span class="th-status dead">Deceased</span>':(p.lifeUnknown?'<span class="th-status unknown">Status unknown</span>':'<span class="th-status living">Living</span>');
  const hp=v=> v==='?'?'unknown':v;
  const places=[p.bplace?'Born '+hp(p.bplace):'', p.dplace?(p.died?'Died '+hp(p.dplace):'Lives '+hp(p.dplace)):''].filter(Boolean);
  card.innerHTML=`${av}<div class="th-body">`+
    `<div class="th-name">${escapeHtml(fullName(p))}</div>`+
    `<div class="th-dates">${dates||'—'} ${status}</div>`+
    places.map(x=>`<div class="th-place">${escapeHtml(x)}</div>`).join('')+
    `<button class="th-open" onmousedown="event.preventDefault()" onclick="openFromTree('${id}')">View full profile →</button>`+
    `</div>`;
  card.style.display='flex';
  positionHoverCard(ev);
}
// open a person's full detail from the tree (hover card button or node info dot)
function openFromTree(id){
  const c=document.getElementById('treeHoverCard'); if(c) c.style.display='none';
  // if we're in fullscreen, leave it first so the detail panel is visible
  if(document.fullscreenElement){ (document.exitFullscreen||document.webkitExitFullscreen||function(){}).call(document); setTimeout(()=>openDetail(id),180); }
  else openDetail(id);
}
function positionHoverCard(ev){
  const card=document.getElementById('treeHoverCard'); if(!card) return;
  const pad=14, cw=card.offsetWidth||260, chh=card.offsetHeight||120;
  let x=ev.clientX+pad, y=ev.clientY+pad;
  if(x+cw>window.innerWidth-8) x=ev.clientX-cw-pad;
  if(y+chh>window.innerHeight-8) y=ev.clientY-chh-pad;
  card.style.left=Math.max(8,x)+'px'; card.style.top=Math.max(8,y)+'px';
}
function treeHoverOut(){
  _hoverT=setTimeout(()=>{ const c=document.getElementById('treeHoverCard'); if(c) c.style.display='none'; }, 120);
}
/* ---------- focus mode ---------- */
// When on, show only the centered person + a tight range of generations and
// auto-fit. Remembers the prior slider values so turning it off restores them.
let focusMode=false;
let _preFocus=null;
function toggleFocusMode(){
  const up=document.getElementById('gUp'), down=document.getElementById('gDown');
  const upVal=document.getElementById('upVal'), downVal=document.getElementById('downVal');
  focusMode=!focusMode;
  const btn=document.getElementById('focusBtn');
  if(focusMode){
    _preFocus={up:up.value, down:down.value};
    // default focused range: the person, their parents, and their children
    up.value=1; down.value=1;
    upVal.textContent='1'; downVal.textContent='1';
    if(btn){ btn.classList.add('on'); btn.textContent='◉ Focused'; }
  }else{
    if(_preFocus){ up.value=_preFocus.up; down.value=_preFocus.down;
      upVal.textContent=up.value==8?'all':up.value; downVal.textContent=down.value==8?'all':down.value; }
    if(btn){ btn.classList.remove('on'); btn.textContent='◎ Focus'; }
  }
  renderGraph(true);
}
function onModeChange(){
  const dir=document.getElementById('gDir').value;
  // The parent-line filter only makes sense when ancestors are shown.
  const lineSel=document.getElementById('gLine');
  lineSel.disabled = (dir==='down');
  lineSel.style.opacity = (dir==='down')?.45:1;
  // The married-in-spouses toggle is most meaningful in descendant view; keep it usable everywhere.
  renderGraph(true);
}
function toggleScope(){
  const p=document.getElementById('scopePanel'); p.classList.toggle('open');
  document.getElementById('scopeBtn').textContent=p.classList.contains('open')?'Scope ▴':'Scope ▾';
  if(p.classList.contains('open')) requestAnimationFrame(applyView);
}
function resetScope(){
  document.getElementById('gUp').value=8; document.getElementById('upVal').textContent='all';
  document.getElementById('gDown').value=8; document.getElementById('downVal').textContent='all';
  document.getElementById('gLine').value='all';
  document.getElementById('gSpouses').checked=true;
  document.getElementById('gPast').checked=true;
  document.getElementById('gImmediate').checked=false;
  document.getElementById('gLivingOnly').checked=false;
  collapsed.clear(); collapsedBus.clear();
  renderGraph(true); toast('Scope reset.');
}

/* ---------- zoom & pan ---------- */
let GRAPH_SIZE={W:100,H:100};
let view={scale:1,tx:0,ty:0};
let TREE_POS={}, TREE_WH={W:100,H:100};
// minimum zoom = the scale that fits the whole tree, so you can't zoom out
// into empty space past the tree. Recomputed on fit.
let MIN_SCALE=0.25;
// semantic-zoom threshold: at/above this scale, cards show dates + places
const SEMANTIC_ZOOM_IN=0.72;
function wrapSize(){ const w=document.getElementById('graphWrap'); return {cw:w.clientWidth,ch:w.clientHeight}; }
function fitScale(){
  const {cw,ch}=wrapSize(); if(cw<10) return 0.25;
  const s=Math.min((cw-24)/GRAPH_SIZE.W,(ch-24)/GRAPH_SIZE.H,1);
  return Math.max(0.12, isFinite(s)&&s>0?s:1);
}
function clampScale(s){ return Math.min(2.5, Math.max(MIN_SCALE, s)); }
// Keep the tree in frame: you can't pan off into empty space. When the scaled
// tree is larger than the viewport, panning is bounded by its edges (plus a
// small margin so the outer cards aren't jammed against the screen). When it's
// smaller than the viewport on an axis, it's centered on that axis.
const PAN_MARGIN=60;   // px of breathing room allowed past each edge
function clampPan(){
  const {cw,ch}=wrapSize(); if(cw<10) return;
  const contentW=GRAPH_SIZE.W*view.scale, contentH=GRAPH_SIZE.H*view.scale;
  const m=PAN_MARGIN;
  if(contentW<=cw){ view.tx=(cw-contentW)/2; }            // narrower than view → center
  else{ view.tx=Math.min(m, Math.max(cw-contentW-m, view.tx)); }
  if(contentH<=ch){ view.ty=Math.max(12,(ch-contentH)/2); }
  else{ view.ty=Math.min(m, Math.max(ch-contentH-m, view.ty)); }
}
function applyView(animate){
  const vp=document.getElementById('viewport');
  clampPan();
  // Smooth glide for deliberate moves (recenter, zoom buttons, fit, jump);
  // no transition during drag/wheel so they track the cursor 1:1.
  vp.style.transition = animate ? 'transform .4s cubic-bezier(.4,.0,.2,1)' : 'none';
  vp.style.transform=`translate(${view.tx}px,${view.ty}px) scale(${view.scale})`;
  const zl=document.getElementById('zoomLvl'); if(zl) zl.textContent=Math.round(view.scale*100)+'%';
  // Semantic zoom: below the threshold show the compact card (photo + name);
  // at/above it reveal dates + places. Class lives on the wrap so CSS can switch
  // every node at once without re-rendering on each zoom tick.
  const wrap=document.getElementById('graphWrap');
  if(wrap){ const detailed = view.scale >= SEMANTIC_ZOOM_IN;
    wrap.classList.toggle('zoom-detail', detailed);
    wrap.classList.toggle('zoom-compact', !detailed);
  }
  updateMiniBox();
}
function zoomBy(dir){ zoomAt(dir>0?1.2:1/1.2, true); }   // button = animate
// zoom keeping the canvas center fixed
function zoomAt(factor,animate){
  const {cw,ch}=wrapSize(); const cx=cw/2, cy=ch/2;
  const ns=clampScale(view.scale*factor);
  const k=ns/view.scale;
  view.tx = cx - (cx-view.tx)*k;
  view.ty = cy - (cy-view.ty)*k;
  view.scale=ns; applyView(animate);
}
function fitGraph(animate){
  const {cw,ch}=wrapSize();
  if(cw<10||ch<10){ setTimeout(fitGraph,60); return; }
  MIN_SCALE=fitScale();              // can't zoom out past the whole tree
  view.scale=MIN_SCALE;
  view.tx=Math.max(0,(cw - GRAPH_SIZE.W*view.scale)/2);
  view.ty=18;
  applyView(animate!==false);
}
// smoothly center+zoom on one person (double-click, re-click, trace)
function zoomToNode(id){
  const p=TREE_POS[id]; if(!p) return;
  const {cw,ch}=wrapSize();
  const target=Math.min(1.1, Math.max(view.scale, 0.9));
  view.scale=clampScale(target);
  const nodeCx=(p.x+NW/2)*view.scale, nodeCy=(p.y+NH/2)*view.scale;
  view.tx=cw/2-nodeCx; view.ty=ch/2-nodeCy;
  applyView(true);   // glide
}
(function setupPan(){
  const wrap=document.getElementById('graphWrap');
  let dragging=false,sx,sy,ox,oy;
  wrap.addEventListener('mousedown',e=>{ if(e.target.closest('.tnode')||e.target.closest('.minimap')||e.target.closest('.tcoll')||e.target.closest('.taddbtn'))return; dragging=true;wrap.classList.add('dragging');sx=e.clientX;sy=e.clientY;ox=view.tx;oy=view.ty; });
  window.addEventListener('mousemove',e=>{ if(!dragging)return; view.tx=ox+(e.clientX-sx); view.ty=oy+(e.clientY-sy); applyView(false); });
  window.addEventListener('mouseup',()=>{ dragging=false;wrap.classList.remove('dragging'); });
  wrap.addEventListener('wheel',e=>{ if(e.target.closest('.minimap'))return; e.preventDefault(); zoomAt(e.deltaY<0?1.08:1/1.08, false); },{passive:false});
  let tsx,tsy,tox,toy,td=false;
  wrap.addEventListener('touchstart',e=>{ if(e.target.closest('.tnode')||e.touches.length>1)return; td=true;tsx=e.touches[0].clientX;tsy=e.touches[0].clientY;tox=view.tx;toy=view.ty; });
  wrap.addEventListener('touchmove',e=>{ if(!td)return; view.tx=tox+(e.touches[0].clientX-tsx);view.ty=toy+(e.touches[0].clientY-tsy);applyView(); },{passive:true});
  wrap.addEventListener('touchend',()=>{td=false;});
})();

/* ---------- Search: jump to a person ---------- */
let _searchMatches=[], _searchSel=-1;
function onTreeSearch(q){
  const box=document.getElementById('treeSearchResults');
  q=(q||'').trim().toLowerCase();
  if(!q){ box.classList.remove('open'); box.innerHTML=''; _searchMatches=[]; _searchSel=-1; return; }
  const people=(DB.people||[]).map(p=>({p, name:fullName(p).toLowerCase()}))
    .filter(x=>x.name.includes(q))
    .sort((a,b)=>{ // prefer matches that start with the query
      const as=a.name.startsWith(q)?0:1, bs=b.name.startsWith(q)?0:1;
      return as-bs || a.name.localeCompare(b.name);
    }).slice(0,8);
  _searchMatches=people.map(x=>x.p); _searchSel=people.length?0:-1;
  if(!people.length){ box.innerHTML='<div class="ts-none">No one by that name</div>'; box.classList.add('open'); return; }
  box.innerHTML=people.map((x,i)=>{
    const p=x.p; const sub=[lifespan(p), p.bplace].filter(Boolean).join(' · ');
    const av=p.photo?`<span class="ts-av"><img src="${escapeHtml(p.photo)}" alt=""></span>`:`<span class="ts-av ts-ini">${escapeHtml(initials(p))}</span>`;
    return `<div class="ts-row${i===0?' sel':''}" data-i="${i}" onmousedown="event.preventDefault();pickSearch(${i})" onmouseenter="searchHover(${i})">
      ${av}<span class="ts-txt"><b>${escapeHtml(fullName(p))}</b>${sub?`<small>${escapeHtml(sub)}</small>`:''}</span></div>`;
  }).join('');
  box.classList.add('open');
}
function searchHover(i){ _searchSel=i; const box=document.getElementById('treeSearchResults');
  [...box.querySelectorAll('.ts-row')].forEach(r=>r.classList.toggle('sel', +r.dataset.i===i)); }
function treeSearchKey(ev){
  const box=document.getElementById('treeSearchResults');
  if(ev.key==='ArrowDown'){ ev.preventDefault(); _searchSel=Math.min(_searchMatches.length-1,_searchSel+1); searchHover(_searchSel); }
  else if(ev.key==='ArrowUp'){ ev.preventDefault(); _searchSel=Math.max(0,_searchSel-1); searchHover(_searchSel); }
  else if(ev.key==='Enter'){ ev.preventDefault(); if(_searchSel>=0) pickSearch(_searchSel); }
  else if(ev.key==='Escape'){ box.classList.remove('open'); ev.target.blur(); }
}
function pickSearch(i){
  const p=_searchMatches[i]; if(!p) return;
  const box=document.getElementById('treeSearchResults'); box.classList.remove('open');
  const input=document.getElementById('treeSearch'); if(input){ input.value=''; input.blur(); }
  // center on them so they're guaranteed visible, then glide-zoom in
  if(focusMode){ /* keep focus mode but recenter on the found person */ }
  collapsed.delete(p.id); collapsedBus.clear();
  document.getElementById('gFocus').value=p.id;
  renderGraph(true);
  setTimeout(()=>zoomToNode(p.id), 60);
}
// close results when clicking away
document.addEventListener('mousedown',e=>{ if(!e.target.closest('.tree-search')){ const b=document.getElementById('treeSearchResults'); if(b) b.classList.remove('open'); } });

/* ---------- Fullscreen ---------- */
function toggleTreeFullscreen(){
  const wrap=document.getElementById('graphWrap');
  const btn=document.getElementById('fsBtn');
  const fsEl=document.fullscreenElement||document.webkitFullscreenElement;
  if(!fsEl){
    const req=wrap.requestFullscreen||wrap.webkitRequestFullscreen;
    if(req){ req.call(wrap).then(()=>{ wrap.classList.add('is-fullscreen'); if(btn)btn.textContent='⤡ Exit'; setTimeout(()=>fitGraph(true),120); })
      .catch(()=>toast('Fullscreen not available in this browser.')); }
    else toast('Fullscreen not supported here.');
  } else {
    const exit=document.exitFullscreen||document.webkitExitFullscreen;
    if(exit) exit.call(document);
  }
}
document.addEventListener('fullscreenchange',()=>{
  const wrap=document.getElementById('graphWrap'); const btn=document.getElementById('fsBtn');
  if(!document.fullscreenElement){ if(wrap)wrap.classList.remove('is-fullscreen'); if(btn)btn.textContent='⤢ Fullscreen'; }
  setTimeout(()=>{ try{fitGraph(true);}catch(e){} },120);
});

/* ---------- Explore / Build mode ---------- */
let treeMode='explore';
function setMode(m){
  treeMode=m;
  document.body.classList.toggle('build-mode', m==='build');
  document.getElementById('mode-explore').classList.toggle('on',m==='explore');
  document.getElementById('mode-build').classList.toggle('on',m==='build');
  const hint=document.getElementById('modeHint');
  if(hint) hint.textContent = m==='build'
    ? 'Build mode · hover a card for + to add a parent, child or partner'
    : 'Click a card to re-center · double-click to zoom in';
}

/* ---------- Trace line (dim others + zoom to line) ---------- */
let lineTraceId='';
function onLineChange(){
  lineTraceId=document.getElementById('gLine2').value;
  renderGraph(false);
  if(lineTraceId && TREE_POS[lineTraceId]) requestAnimationFrame(()=>zoomToNode(lineTraceId));
}

/* ---------- collapse ---------- */
function toggleCollapseNode(id){
  if(collapsed.has(id)) collapsed.delete(id); else collapsed.add(id);
  renderGraph(false);
  requestAnimationFrame(()=>fitGraph(true));
}
// Fold / unfold a whole descent branch from its line (not from a person).
function toggleBusCollapse(busKey){
  if(collapsedBus.has(busKey)) collapsedBus.delete(busKey); else collapsedBus.add(busKey);
  renderGraph(false);
  // Rescale to fit what's still visible after folding/unfolding.
  requestAnimationFrame(()=>fitGraph(true));
}
// Switch between top-down and left-to-right layouts.
function toggleOrient(){
  ORIENT = ORIENT==='lr' ? 'td' : 'lr';
  const btn=document.getElementById('orientBtn');
  if(btn) btn.innerHTML = ORIENT==='lr' ? '➡ Left-to-right' : '⬇ Top-down';
  renderGraph(true);   // relayout + refit for the new orientation
}

/* ---------- inline add on the tree (Build mode) ---------- */
let treeAddCtx=null;
function treeAddPop(ev,anchorId,role){
  treeAddCtx={anchorId,role};
  let pop=document.getElementById('treeAddPop');
  if(!pop){ pop=document.createElement('div'); pop.id='treeAddPop'; pop.className='addpop'; document.body.appendChild(pop); }
  const a=byId(anchorId);
  const label=role==='parent'?`parent of ${shortName(a)}`:role==='child'?`child of ${shortName(a)}`:`partner of ${shortName(a)}`;
  pop.innerHTML=`<h4>Add a ${role} <span style="font-weight:400;color:#6a6253;font-style:italic">(${escapeHtml(label)})</span></h4>`+
    `<input id="tAddFirst" placeholder="First name">`+
    `<input id="tAddLast" placeholder="Last name" value="${escapeHtml(role!=='parent'?(a.last||''):'')}">`+
    `<div class="row"><button class="save" onclick="doTreeAdd()">Add</button><button class="cancel" onclick="closeTreeAdd()">Cancel</button></div>`;
  pop.style.left=Math.min(ev.clientX,window.innerWidth-280)+'px';
  pop.style.top=Math.min(ev.clientY,window.innerHeight-200)+'px';
  pop.classList.add('open');
  setTimeout(()=>{const f=document.getElementById('tAddFirst');if(f)f.focus();},30);
}
function closeTreeAdd(){ const p=document.getElementById('treeAddPop'); if(p)p.classList.remove('open'); treeAddCtx=null; }
function doTreeAdd(){
  if(!treeAddCtx) return;
  const f=document.getElementById('tAddFirst').value.trim();
  const l=document.getElementById('tAddLast').value.trim();
  if(!f&&!l){ toast('Give a name.'); return; }
  const np={id:uid(),first:f,last:l,maiden:'',born:'',died:'',bplace:'',dplace:'',contact:'',notes:'',gender:'',photo:'',gallery:[]};
  DB.people.push(np);
  const {anchorId,role}=treeAddCtx;
  if(role==='parent') DB.rels.push({id:uid(),type:'parent',a:np.id,b:anchorId});
  if(role==='child'){
    DB.rels.push({id:uid(),type:'parent',a:anchorId,b:np.id});
    const cur=partnerLinks(anchorId,false).filter(x=>true);
    if(cur.length===1 && confirm(`Is ${shortName(byId(cur[0].other))} also a parent of ${f||'this child'}?`))
      DB.rels.push({id:uid(),type:'parent',a:cur[0].other,b:np.id});
  }
  if(role==='partner') DB.rels.push({id:uid(),type:'partner-married',a:anchorId,b:np.id});
  closeTreeAdd(); touchDB(); fillSelect(document.getElementById('gFocus'),''); renderGraph(false);
  const l2=document.getElementById('gLine2'); if(l2) fillSelect(l2,'— none —');
  toast('Added '+(f||l)+'.');
}

/* ---------- minimap ---------- */
function drawMinimap(){
  const mini=document.getElementById('miniSvg'); if(!mini) return;
  const {W,H}=TREE_WH;
  mini.setAttribute('viewBox',`0 0 ${W} ${H}`);
  let dots='';
  Object.keys(TREE_POS).forEach(id=>{ const p=TREE_POS[id];
    dots+=`<rect x="${p.x}" y="${p.y}" width="${NW}" height="${NH}" rx="6" fill="#b9ac8c" opacity=".55"/>`; });
  mini.innerHTML=dots;
  updateMiniBox();
}
function updateMiniBox(){
  const box=document.getElementById('miniBox'); const mini=document.getElementById('minimap'); if(!box||!mini) return;
  const {cw,ch}=wrapSize(); const {W,H}=TREE_WH;
  const mw=mini.clientWidth, mh=mini.clientHeight;
  const sx=mw/W, sy=mh/H;
  // visible region in tree coords: from (-tx/scale) size (cw/scale)
  const vx=-view.tx/view.scale, vy=-view.ty/view.scale, vw=cw/view.scale, vh=ch/view.scale;
  box.style.left=(vx*sx)+'px'; box.style.top=(vy*sy)+'px';
  box.style.width=Math.max(8,vw*sx)+'px'; box.style.height=Math.max(8,vh*sy)+'px';
}
function minimapTo(clientX,clientY,animate){
  const mini=document.getElementById('minimap'); const r=mini.getBoundingClientRect();
  const {W,H}=TREE_WH; const mw=mini.clientWidth, mh=mini.clientHeight;
  const tx=(clientX-r.left)/mw*W, ty=(clientY-r.top)/mh*H;  // tree coords under cursor
  const {cw,ch}=wrapSize();
  view.tx=cw/2 - tx*view.scale; view.ty=ch/2 - ty*view.scale; applyView(animate);
}
function minimapJump(ev){ minimapTo(ev.clientX,ev.clientY,true); }
// drag the viewport box around the minimap for continuous scrubbing
(function miniDrag(){
  let on=false;
  document.addEventListener('mousedown',e=>{ const m=document.getElementById('minimap'); if(m&&m.contains(e.target)){on=true;minimapTo(e.clientX,e.clientY,false);e.preventDefault();} });
  document.addEventListener('mousemove',e=>{ if(on) minimapTo(e.clientX,e.clientY,false); });
  document.addEventListener('mouseup',()=>{ on=false; });
})();
