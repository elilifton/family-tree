/* Home view: the welcome hero + "On this day in the family".
   "On this day" is computed from real records — any person whose birth or
   death falls on today's month+day, and any partnership whose year+date we can
   match. Dates in this app are free-text (e.g. "1905", "1969-06-14"), so we
   parse defensively and only show events we can actually place on today. */

// Parse a free-text date into {y, m, d} where any part may be null.
function parseDate(s){
  if(!s) return null;
  s=(''+s).trim();
  // ISO-ish: YYYY-MM-DD or YYYY/MM/DD
  let m=s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if(m) return {y:+m[1],m:+m[2],d:+m[3]};
  // Month name forms: "June 14, 1969" / "14 June 1969"
  const months={january:1,february:2,march:3,april:4,may:5,june:6,july:7,august:8,september:9,october:10,november:11,december:12,
    jan:1,feb:2,mar:3,apr:4,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12};
  const low=s.toLowerCase();
  let mon=null; for(const k in months){ if(new RegExp('\\b'+k+'\\b').test(low)){ mon=months[k]; break; } }
  const dayM=low.match(/\b(\d{1,2})\b(?!\d)/);
  const yrM=s.match(/\b(\d{4})\b/);
  if(mon && dayM) return {y:yrM?+yrM[1]:null,m:mon,d:+dayM[1]};
  // Year only
  if(yrM) return {y:+yrM[1],m:null,d:null};
  return null;
}
function sameMonthDay(dt, today){ return dt && dt.m===today.m && dt.d===today.d; }
function yearsAgo(y){ if(!y) return ''; const n=new Date().getFullYear()-y; return n>0? n+' year'+(n===1?'':'s')+' ago':''; }

const MONTH_NAMES=['January','February','March','April','May','June','July','August','September','October','November','December'];

function renderHome(){
  // family-name-driven hero subline
  const sub=document.getElementById('homeSub');
  if(sub){
    const fam=(familyName()||'the family');
    sub.textContent=`A record of ${fam==='Family Records'?'the family':fam} — births, marriages, the places people left and the places they made home. Begin anywhere; follow the line wherever it leads.`;
  }
  renderOnThisDay();
}

function renderOnThisDay(){
  const list=document.getElementById('otdList'); if(!list) return;
  const now=new Date();
  const today={m:now.getMonth()+1,d:now.getDate()};
  const dateEl=document.getElementById('otdDate');
  if(dateEl) dateEl.textContent=`${MONTH_NAMES[today.m-1]} ${today.d}`;

  const events=[];
  DB.people.forEach(p=>{
    const b=parseDate(p.born); if(sameMonthDay(b,today)) events.push({who:p,type:'Birth',verb:'was born',place:p.bplace,year:b.y});
    const d=parseDate(p.died); if(sameMonthDay(d,today)) events.push({who:p,type:'Remembered',verb:'passed away',place:p.dplace,year:d.y});
  });
  // marriages: partnership rels that carry a full date in a `year`-style field
  DB.rels.forEach(r=>{
    if(!r.type || !r.type.startsWith('partner')) return;
    const dt=parseDate(r.year); // many only have a year; show only if full m/d matches
    if(sameMonthDay(dt,today)){
      const a=byId(r.a), b=byId(r.b);
      if(a&&b) events.push({pair:[a,b],type:'Marriage',verb:'were married',place:'',year:dt.y});
    }
  });
  // memories (family album) whose date lands on today
  (typeof memoriesOnDay==='function'?memoriesOnDay(today):[]).forEach(({mem,dt})=>{
    events.push({memory:mem,type:'Memory',year:dt.y});
  });

  if(events.length===0){
    list.innerHTML=`<div class="otd-empty">No recorded family events fall on today's date — yet. As you add birthdays and anniversaries, they'll appear here.</div>`;
    return;
  }
  // sort oldest first
  events.sort((x,y)=>(x.year||9999)-(y.year||9999));
  list.innerHTML=events.map(e=>{
    let av, nameHTML;
    if(e.memory){
      const m=e.memory;
      av=m.photo?`<img src="${m.photo}" alt="">`:'❦';
      const who=(m.tagged||[]).map(id=>shortName(byId(id))).filter(Boolean);
      const whoLbl=who.length?(' · '+who.slice(0,3).join(', ')+(who.length>3?` +${who.length-3}`:'')):'';
      nameHTML=`<b>${escapeHtml(m.title||'A family memory')}</b>${escapeHtml(whoLbl)}`;
      const ago=yearsAgo(e.year);
      const small=[m.desc||'', ago].filter(Boolean).join(' · ');
      return `<div class="otd" onclick="showTab('memories')" style="cursor:pointer"><div class="av">${av}</div><div class="what">${nameHTML}<small>${escapeHtml(small)}</small></div><span class="tag">Memory</span></div>`;
    }
    if(e.pair){
      const [a,b]=e.pair;
      av=(initials(a)[0]||'')+'&'+(initials(b)[0]||'');
      nameHTML=`<b>${escapeHtml(shortName(a))} &amp; ${escapeHtml(shortName(b))}</b> ${e.verb}`;
    }else{
      const p=e.who;
      av=p.photo?`<img src="${p.photo}" alt="">`:escapeHtml(initials(p));
      nameHTML=`<b>${escapeHtml(shortName(p))}</b> ${e.verb}`;
    }
    const where=[e.place, e.year].filter(Boolean).join(', ');
    const ago=e.type==='Marriage'||e.type==='Birth'?yearsAgo(e.year):'';
    const small=[where, ago].filter(Boolean).join(' · ');
    return `<div class="otd"><div class="av">${av}</div><div class="what">${nameHTML}<small>${escapeHtml(small)}</small></div><span class="tag">${e.type}</span></div>`;
  }).join('');
}
