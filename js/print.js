/* Print / PDF export. */
/* ---------- PRINT / PDF ---------- */
function openPrintDialog(){
  // default the title to the current view
  const focus=document.getElementById('gFocus').value;
  const dir=document.getElementById('gDir').value;
  const who=focus?shortName(byId(focus)):'';
  let t='';
  if(who) t = dir==='down'?`Descendants of ${who}` : dir==='up'?`Ancestors of ${who}` : `Family of ${who}`;
  document.getElementById('printTitle').value=t;
  document.getElementById('printScrim').classList.add('open');
}
function closePrint(){ document.getElementById('printScrim').classList.remove('open'); }
// printable area (inches) for each paper size, portrait; margins ~1cm each side.
const PAPER={letter:[8.5,11],a4:[8.27,11.69],legal:[8.5,14],tabloid:[11,17]};
function doPrint(){
  const svg=document.getElementById('svg');
  if(!svg || !svg.getAttribute('width')){ toast('Nothing to print — open a tree first.'); return; }
  const paper=document.getElementById('printPaper').value;
  const orient=document.getElementById('printOrient').value;
  const title=document.getElementById('printTitle').value.trim();
  const multipage=document.getElementById('printMultipage').checked;

  let [pw,ph]=PAPER[paper];
  if(orient==='landscape') [pw,ph]=[ph,pw];
  const MARGIN=0.8;                          // inches, matches @page roughly
  const DPI=96;
  const availW=(pw-2*MARGIN)*DPI;
  const availH=(ph-2*MARGIN)*DPI - 36;       // reserve ~36px for the title line
  const W=+svg.getAttribute('width'), H=+svg.getAttribute('height');

  const clone=svg.cloneNode(true);
  clone.removeAttribute('style');
  if(multipage){
    // keep boxes at natural size; let the browser paginate. Fit width only.
    const s=Math.min(1, availW/W);
    clone.setAttribute('width', W*s); clone.setAttribute('height', H*s);
    document.body.classList.add('printing-multipage');
  }else{
    // scale to fit the whole tree on one page
    const s=Math.min(availW/W, availH/H);
    clone.setAttribute('width', W*s); clone.setAttribute('height', H*s);
    document.body.classList.remove('printing-multipage');
  }

  const area=document.getElementById('printArea');
  area.innerHTML = (title?`<div id="printTitleLine">${escapeHtml(title)}</div>`:'') ;
  area.appendChild(clone);

  // set the @page size so the browser's default matches the user's choice
  let styleEl=document.getElementById('printPageStyle');
  if(!styleEl){ styleEl=document.createElement('style'); styleEl.id='printPageStyle'; document.head.appendChild(styleEl); }
  styleEl.textContent=`@page{size:${paper} ${orient};margin:${MARGIN}in}`;

  closePrint();
  // give layout a beat, then print, then clean up
  setTimeout(()=>{
    window.print();
    setTimeout(()=>{ area.innerHTML=''; document.body.classList.remove('printing-multipage'); }, 500);
  }, 150);
}
