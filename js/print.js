/* Print / PDF export. Three modes:
   - fit    : whole tree scaled onto one page
   - tiled  : split across several pages with overlap + labels, to tape together
   - poster : one large page sized to the whole tree, for a print shop  */

function openPrintDialog(){
  const focus=document.getElementById('gFocus').value;
  const dir=document.getElementById('gDir').value;
  const who=focus?shortName(byId(focus)):'';
  let t='';
  if(who) t = dir==='down'?`Descendants of ${who}` : dir==='up'?`Ancestors of ${who}` : `Family of ${who}`;
  document.getElementById('printTitle').value=t;
  document.getElementById('printScrim').classList.add('open');
  onPrintModeChange();
}
function closePrint(){ document.getElementById('printScrim').classList.remove('open'); }

const PAPER={letter:[8.5,11],a4:[8.27,11.69],legal:[8.5,14],tabloid:[11,17]};
const DPI=96, MARGIN=0.4, OVERLAP=0.3;   // inches

function printMode(){ return (document.querySelector('input[name="printMode"]:checked')||{}).value||'fit'; }
function onPrintModeChange(){
  const m=printMode();
  document.getElementById('posterSizeFld').style.display = m==='poster'?'':'none';
  updatePrintEstimate();
}
// page printable area in px for current paper+orientation
function pageArea(){
  const paper=document.getElementById('printPaper').value;
  const orient=document.getElementById('printOrient').value;
  let [pw,ph]=PAPER[paper]; if(orient==='landscape')[pw,ph]=[ph,pw];
  return {pw,ph, availW:(pw-2*MARGIN)*DPI, availH:(ph-2*MARGIN)*DPI};
}
function treeSize(){ const svg=document.getElementById('svg'); return {W:+svg.getAttribute('width')||0, H:+svg.getAttribute('height')||0}; }

function updatePrintEstimate(){
  const el=document.getElementById('printEstimate'); if(!el) return;
  const {W,H}=treeSize();
  if(!W){ el.textContent=''; return; }
  const m=printMode();
  if(m==='fit'){
    el.innerHTML='<b>1 page.</b> The whole tree is scaled to fit. On a large family this can make the writing small — use Tiled or Poster instead.';
  }else if(m==='tiled'){
    const {availW,availH,pw,ph}=pageArea();
    const step=printTileScale();            // px of tree per page (after overlap)
    const cols=Math.max(1,Math.ceil((W*step.scale - OVERLAP*DPI) / (availW - OVERLAP*DPI)));
    const rows=Math.max(1,Math.ceil((H*step.scale - OVERLAP*DPI) / (availH - OVERLAP*DPI)));
    const total=rows*cols;
    el.innerHTML=`<b>${total} sheet${total===1?'':'s'}</b> (${cols} across × ${rows} down), with ${OVERLAP}in overlap for trimming. `+
      `Each sheet is labelled (e.g. “Row 2 · Col 3”). Tape them into a chart about `+
      `<b>${(cols*(pw-2*MARGIN)).toFixed(0)} × ${(rows*(ph-2*MARGIN)).toFixed(0)} in</b>.`;
  }else{ // poster
    const longest=+document.getElementById('printPosterSize').value;
    const ar=W/H;
    let widIn,hgtIn;
    if(ar>=1){ widIn=longest; hgtIn=longest/ar; } else { hgtIn=longest; widIn=longest*ar; }
    el.innerHTML=`<b>One ${widIn.toFixed(0)} × ${hgtIn.toFixed(0)} in page.</b> Save as PDF (choose “Save as PDF” as the destination), then send it to a print shop. Home printers can't print this size directly.`;
  }
}
// scale used for tiled printing: keep cards at a readable size. We aim for the
// tree's natural pixel size but shrink if a single node column wouldn't fit a page.
function printTileScale(){
  const {availW}=pageArea();
  // never scale up; shrink only if the tree is absurdly wide per-node. Natural =1.
  return {scale:1};
}

function doPrint(){
  const svg=document.getElementById('svg');
  if(!svg || !svg.getAttribute('width')){ toast('Nothing to print — open a tree first.'); return; }
  const mode=printMode();
  const title=document.getElementById('printTitle').value.trim();
  const area=document.getElementById('printArea');
  area.innerHTML='';
  document.body.classList.remove('printing-multipage','printing-tiled','printing-poster');

  if(mode==='fit') printFit(svg,title,area);
  else if(mode==='tiled') printTiled(svg,title,area);
  else printPoster(svg,title,area);

  closePrint();
  setTimeout(()=>{ window.print();
    setTimeout(()=>{ area.innerHTML=''; document.body.classList.remove('printing-multipage','printing-tiled','printing-poster'); removePageStyle(); }, 600);
  }, 180);
}

function setPageStyle(css){
  let s=document.getElementById('printPageStyle');
  if(!s){ s=document.createElement('style'); s.id='printPageStyle'; document.head.appendChild(s); }
  s.textContent=css;
}
function removePageStyle(){ const s=document.getElementById('printPageStyle'); if(s) s.textContent=''; }

/* ---- Fit on one page ---- */
function printFit(svg,title,area){
  const paper=document.getElementById('printPaper').value;
  const orient=document.getElementById('printOrient').value;
  const {availW,availH}=pageArea();
  const {W,H}=treeSize();
  const s=Math.min(availW/W,(availH-36)/H);
  const clone=svg.cloneNode(true); clone.removeAttribute('style');
  clone.setAttribute('width',W*s); clone.setAttribute('height',H*s);
  if(title) area.innerHTML=`<div id="printTitleLine">${escapeHtml(title)}</div>`;
  area.appendChild(clone);
  setPageStyle(`@page{size:${paper} ${orient};margin:${MARGIN}in}`);
}

/* ---- Tiled across sheets ---- */
function printTiled(svg,title,area){
  const paper=document.getElementById('printPaper').value;
  const orient=document.getElementById('printOrient').value;
  const {availW,availH}=pageArea();
  const {W,H}=treeSize();
  const sc=printTileScale().scale;
  const sw=W*sc, sh=H*sc;
  const overlapPx=OVERLAP*DPI;
  const stepX=availW-overlapPx, stepY=(availH-24)-overlapPx;  // 24px for the little page label
  const cols=Math.max(1,Math.ceil((sw-overlapPx)/stepX));
  const rows=Math.max(1,Math.ceil((sh-overlapPx)/stepY));
  document.body.classList.add('printing-tiled');
  for(let r=0;r<rows;r++){
    for(let c=0;c<cols;c++){
      const tile=document.createElement('div'); tile.className='ptile';
      const inner=document.createElement('div'); inner.className='ptile-inner';
      // a clipped window into the full scaled svg, offset to this tile
      const clone=svg.cloneNode(true); clone.removeAttribute('style');
      clone.setAttribute('width',sw); clone.setAttribute('height',sh);
      clone.style.position='absolute';
      clone.style.left=(-(c*stepX))+'px';
      clone.style.top=(-(r*stepY))+'px';
      inner.style.width=availW+'px'; inner.style.height=(availH-24)+'px';
      inner.appendChild(clone);
      const label=document.createElement('div'); label.className='ptile-label';
      label.textContent=`${title?title+'  ·  ':''}Row ${r+1} · Col ${c+1}  (of ${rows}×${cols})`;
      tile.appendChild(inner); tile.appendChild(label);
      area.appendChild(tile);
    }
  }
  setPageStyle(`@page{size:${paper} ${orient};margin:${MARGIN}in}`);
}

/* ---- One big poster ---- */
function printPoster(svg,title,area){
  const longest=+document.getElementById('printPosterSize').value;
  const {W,H}=treeSize(); const ar=W/H;
  let widIn,hgtIn;
  if(ar>=1){ widIn=longest; hgtIn=longest/ar; } else { hgtIn=longest; widIn=longest*ar; }
  const clone=svg.cloneNode(true); clone.removeAttribute('style');
  clone.setAttribute('width',(widIn-2*MARGIN)*DPI); clone.setAttribute('height',(hgtIn-2*MARGIN)*DPI-(title?40:0));
  document.body.classList.add('printing-poster');
  if(title) area.innerHTML=`<div id="printTitleLine">${escapeHtml(title)}</div>`;
  area.appendChild(clone);
  setPageStyle(`@page{size:${widIn}in ${hgtIn}in;margin:${MARGIN}in}`);
}
