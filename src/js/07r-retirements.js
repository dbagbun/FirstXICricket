// ═══ RETIREMENTS — real players retire on the day of their last real international, and the career looks back ═══
// realLast(): pid -> the date of his last international in the real data (ODIs, Tests, T20Is). A man whose last game
// came more than RET_CUT_DAYS before the end of the real calendar really retired then; the rest play on into the
// future (07g), which retires them in its own time (g.ret). recordMatch -> retireTick(E): everyone whose last day has
// passed (and the men whose last game this was) retires once - S.hof.retired[pid] = date (the Hall of Fame counts from
// it), a note on the Legends page, and for anyone with RET_NOTICE_CAPS internationals in the career (or a place in the
// record book) a 'Retired' milestone (fmt 'ALL') with his career line and m.refl, the landmarks of his career. Records,
// leaderboards and the players list mark retired men (rlink: grey, †).
const RET_CUT_DAYS=365,RET_NOTICE_CAPS=25,RET_NOTE_CAPS=10,RET_LOOK_MAX=10;
let REAL_LAST=null,RET_LIST=null,REAL_FMTS=null;
function realLast(){
  if(REAL_LAST)return REAL_LAST;
  const m=new Map(),F=new Map(),up=(p,d,f)=>{if(!p)return;if(!(m.get(p)>=d))m.set(p,d);if(!F.has(p))F.set(p,new Set());F.get(p).add(f);};
  for(const[L,X,f]of[[FIX,WORLD.xi,'ODI'],[TFIX,WORLD.txi,'TEST'],[IFIX,WORLD.t20xi,'T20']])if(X)for(const x of L){const s=X[x.cid];if(s)for(const t in s)for(const p of s[t].slice(0,11))up(+p,x.date,f);}
  REAL_FMTS=F;return REAL_LAST=m;
}
// the formats he played for real (ODI, TEST, T20)
const realFmts=pid=>{realLast();return REAL_FMTS.get(+pid)||new Set();};
const retCut=()=>addDays(LAST_REAL,-RET_CUT_DAYS);
// the day a real player retired, if he did within the real calendar (null: still playing at its end)
const realRetDate=pid=>{const d=realLast().get(+pid);return d&&d<retCut()?d:null;};
function retList(){
  if(RET_LIST)return RET_LIST;
  const cut=retCut();RET_LIST=[];for(const[p,d]of realLast())if(d<cut)RET_LIST.push([d,p]);
  return RET_LIST.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1]-b[1]);
}
const isRetired=(pid,date)=>{const d=S&&S.hof&&S.hof.retired[pid];return!!d&&d<=(date||careerDate());};
// a player link that shows a retired man in grey with a dagger
const rlink=pid=>isRetired(pid)?plink(pid).replace('class="plink"','class="plink retd"')+'<sup class="ret-mark" title="Retired">†</sup>':plink(pid);
const RET_KEY_HTML='<div class="muted" style="font-size:12px;margin-top:6px"><span class="ret-mark">†</span> retired (names in grey)</div>';
const msFmt=m=>m.fmt==='ALL'?'Intl':m.fmt;
function retireTick(E){
  if(!S||S.sandbox||!E||!E.date)return[];
  const H=hof(),out=[],from=S.rtTo||'',L=retList(),inE=new Set(E.teams.flatMap(t=>(E.xi[t]||[]).slice(0,11)));
  let lo=0,hi=L.length;while(lo<hi){const mid=(lo+hi)>>1;if(L[mid][0]<from)lo=mid+1;else hi=mid;}
  // the men whose last day is behind us, and the men whose last game this was (anyone else on today's date waits)
  for(let i=lo;i<L.length&&L[i][0]<=E.date;i++){const[d,p]=L[i];if(d===E.date&&!inE.has(p))continue;retireOne(p,d,E,out);}
  if(E.date>from)S.rtTo=E.date;
  if(S.gen){
    for(const p in S.gen.players){const g=S.gen.players[p];if(g.ret&&g.ret<=E.date&&!H.retired[p]&&capsOf(+p))retireOne(+p,g.ret,E,out);}
    // real players the future left out of its pool (no ODIs in the last two years) retire as the future starts
    if(S.gen.init&&!S.rtGen){S.rtGen=1;for(const[p,d]of realLast())if(!S.gen.players[p]&&!H.retired[p]&&capsOf(p))retireOne(p,d,E,out);}
  }
  return out;
}
function retireOne(p,d,E,out){
  const H=hof();if(H.retired[p])return;H.retired[p]=d;
  const c=careerOf(p);if(!c.m)return;
  if(c.m>=RET_NOTE_CAPS)H.notes.push({date:d,text:`${pName(p)} retires: ${c.m} internationals, ${c.r.toLocaleString()} runs${c.w?`, ${c.w} wickets`:''}.`,pid:p});
  if(S.prefill||!(c.m>=RET_NOTICE_CAPS||S.ms.some(m=>m.pid===p&&m.cat==='Records')))return;
  const m=logMilestone('ALL',p,'Retired',0,E,retireText(p));
  if(m){m.date=d;m.car=retireCareer(p);m.refl=retireLook(p);out.push(m);}
}
const RET_FMT={ODI:['ODI','ODIs'],TEST:['Test','Tests'],T20:['T20I','T20Is'],LEAGUE:['league match','league matches']};
// His career in every form of the game, kept on the notice (m.car): one row per format he played - in this career, or
// for real but not here (none:1) - Tests, ODIs, T20Is, then franchise league cricket if he played it.
const RET_KEYS=['m','inn','no','r','hs','hsNo','c100','c50','bw','br','best','w5','w10','ct','ctk','st'];
function retireCareer(p){
  const rows=[],real=realFmts(p);
  for(const f of['TEST','ODI','T20','LEAGUE']){const s=S.stats[f]&&S.stats[f][p];
    if(s&&s.m){const r={f};for(const k of RET_KEYS)r[k]=Array.isArray(s[k])?[...s[k]]:s[k];rows.push(r);}
    else if(real.has(f))rows.push({f,none:1});}
  return rows;
}
function retireText(p){
  const parts=[],car=retireCareer(p);
  for(const s of car){const f=s.f;if(s.none){parts.push(`${RET_FMT[f][1]}: none in this career`);continue;}
    const bits=[`${s.m} ${RET_FMT[f][s.m===1?0:1]}`];
    if(s.inn)bits.push(`${s.r.toLocaleString()} runs`+(s.inn-s.no>0?` at ${batAvg(s).toFixed(2)}`:'')+(s.c100?` (${s.c100} ${s.c100===1?'hundred':'hundreds'})`:''));
    if(s.bw)bits.push(`${s.bw} ${s.bw===1?'wicket':'wickets'} at ${bowlAvg(s).toFixed(2)}`+(s.w5?` (${s.w5} five-for${s.w5===1?'':'s'})`:''));
    if((s.ctk||0)+s.st>=20)bits.push(`${(s.ctk||0)+s.st} dismissals as keeper`);
    parts.push((f==='LEAGUE'?'franchise cricket: ':'')+bits.join(', '));}
  const intl=car.filter(s=>!s.none&&s.f!=='LEAGUE');
  if(intl.length>1){const T=retireTotal(intl);parts.push(`all internationals: ${T.m} matches, ${T.r.toLocaleString()} runs`+(T.bw?`, ${T.bw} wickets`:''));}
  return'Retires from international cricket - '+parts.join(' · ');
}
// Looking back: his biggest landmark of each kind in each format, the records he set, the milestones he got to first,
// his awards and his Man of the Match count - at most RET_LOOK_MAX lines.
function retireLook(p){
  const ms=S.ms.filter(m=>m.pid===p&&m.cat!=='Retired'),FL={ODI:'ODI',TEST:'Test',T20:'T20I',LEAGUE:'league'};
  const tag=m=>` (${FL[m.fmt]||m.fmt}, ${String(m.date).slice(0,4)})`,out=[],seen=new Set(),add=s=>{if(!seen.has(s)){seen.add(s);out.push(s);}};
  const ORDER=['Career Runs','Centuries','Career Wickets','Five-wicket hauls','Ten-wicket matches','Keeping dismissals','All-rounder','Caps'];
  const best={};for(const m of ms)if(ORDER.includes(m.cat)&&(m.thr>1||m.cat==='All-rounder')){const k=m.fmt+'|'+m.cat;if(!best[k]||m.thr>best[k].thr)best[k]=m;}
  for(const cat of ORDER)for(const f of['TEST','ODI','T20','LEAGUE']){const m=best[f+'|'+cat];if(m)add(m.text.replace(/ - the .*$/,'')+tag(m)+(m.nth&&m.nth<=MS_NTH_SHOW?` - the ${ordinal(m.nth)} to get there`:''));}
  // firsts below his best (the first to 5,000 ODI runs, even if he went on to 9,000)
  for(const m of ms)if(m.nth===1&&ORDER.includes(m.cat)&&!msIsFirst(m.cat,m.thr))add(m.text.replace(/ - the .*$/,'')+tag(m)+' - the first to get there');
  for(const m of ms.filter(m=>m.cat==='Records').sort((a,b)=>a.rec.pos-b.rec.pos).slice(0,3))add(m.text+tag(m));
  for(const m of ms)if(m.cat==='Hat-trick')add('Hat-trick'+tag(m));
  for(const[y,A]of Object.entries(R_().awards||{}))for(const[k,n]of AWARD_NAMES)if(A[k]&&A[k].pid===p)add(`${n} ${y}`);
  {const W={};for(const x of oneReigns(p)){const k=x.fmt+':'+x.kind;W[k]=W[k]||[x,0];W[k][1]+=x.weeks;}   // No.1 reigns (07b)
    for(const[x,w]of Object.values(W))add(`No.1 ${FMT_NAME[x.fmt]||x.fmt} ${ONE_NAME[x.kind]} for ${w} week${w===1?'':'s'}`);}
  const c=careerOf(p);if(c.motm>=3)add(`${c.motm} Man of the Match awards`);
  if(c.first&&c.last)add(`Internationals in this career: ${c.first.slice(0,4)}${c.last.slice(0,4)!==c.first.slice(0,4)?'-'+c.last.slice(0,4):''}`);
  return out.slice(0,RET_LOOK_MAX);
}
function retireTotal(L){
  const T={m:0,inn:0,no:0,r:0,hs:0,hsNo:0,c100:0,c50:0,bw:0,br:0,best:[0,0],w5:0,w10:0,ct:0,ctk:0,st:0};
  for(const s of L){for(const k of['m','inn','no','r','c100','c50','bw','br','w5','w10','ct','ctk','st'])T[k]+=s[k]||0;
    if(s.hs>T.hs||(s.hs===T.hs&&s.hsNo)){T.hs=s.hs;T.hsNo=s.hsNo;}
    if(s.best&&(s.best[0]>T.best[0]||(s.best[0]===T.best[0]&&s.best[1]<T.best[1])))T.best=[...s.best];}
  return T;
}
// the table on the notice: every format, then all internationals together
function retireTable(m){
  const car=m.car||retireCareer(m.pid);if(!car.length)return'';
  const nm={TEST:'Tests',ODI:'ODIs',T20:'T20Is',LEAGUE:'League'};
  const row=(label,s)=>s.none?`<tr><td>${label}</td><td class="muted" colspan="10">played for real, not in this career</td></tr>`
    :`<tr><td>${label}</td><td class="r">${s.m}</td><td class="r">${s.r.toLocaleString()}</td><td class="r hide-sm">${s.inn?s.hs+(s.hsNo?'*':''):'-'}</td><td class="r">${s.inn?f2(batAvg(s)):'-'}</td><td class="r">${s.c100}</td>
      <td class="r">${s.bw}</td><td class="r hide-sm">${s.bw?s.best[0]+'/'+s.best[1]:'-'}</td><td class="r">${s.bw?f2(bowlAvg(s)):'-'}</td><td class="r">${s.w5}</td><td class="r hide-sm">${s.ct+(s.ctk||0)}${s.st?'/'+s.st:''}</td></tr>`;
  const intl=car.filter(s=>!s.none&&s.f!=='LEAGUE');
  return`<div class="tbl-wrap"><table class="num ret-tbl"><tr><th></th><th class="r">M</th><th class="r">Runs</th><th class="r hide-sm">HS</th><th class="r">Avg</th><th class="r">100</th><th class="r">Wkts</th><th class="r hide-sm">BB</th><th class="r">Avg</th><th class="r">5w</th><th class="r hide-sm">Ct/St</th></tr>
    ${car.filter(s=>s.f!=='LEAGUE').map(s=>row(nm[s.f],s)).join('')}${intl.length>1?row('<b>All</b>',retireTotal(intl)):''}${car.filter(s=>s.f==='LEAGUE').map(s=>row(nm.LEAGUE,s)).join('')}</table></div>`;
}
// the result screen, the scorecard and the profile
const retireHTML=L=>L.length?`<h3 style="margin-top:12px">Retirements</h3>${L.map(m=>`<div class="ret-card">🎩 <b>${plink(m.pid)}</b> <span class="muted">${fmtDate(m.date)}</span>
  ${retireTable(m)}${m.refl&&m.refl.length?`<div class="muted" style="font-size:12px;margin-top:4px">Looking back:</div><ul class="ret-look">${m.refl.map(r=>`<li>${esc(r)}</li>`).join('')}</ul>`:''}</div>`).join('')}`:'';
function retireProfileHTML(pid){
  if(!isRetired(pid))return'';
  const m=S.ms.find(x=>x.pid===pid&&x.cat==='Retired');
  return`<div class="banner ret-card" style="margin-bottom:10px">🎩 <b>Retired</b> <span class="muted">${fmtDate(S.hof.retired[pid])}</span>${m?retireTable(m):''}${m&&m.refl&&m.refl.length?`<ul class="ret-look">${m.refl.map(r=>`<li>${esc(r)}</li>`).join('')}</ul>`:''}</div>`;
}
// Saves from before real retirements: everyone whose real last day is behind the career is marked retired quietly (on
// the real date), and the old "50 caps and two years without a game" guesses are put right. Once (S.rtTo).
function retireMigrate(){
  if(!S||S.rtTo!==undefined)return;
  const H=hof(),d=careerDate();
  for(const p in H.retired){if(H.inducted[p]||!realLast().has(+p))continue;
    const r=realRetDate(+p)||(S.gen&&S.gen.players[p]&&S.gen.players[p].ret)||null;
    if(r&&r<=d)H.retired[p]=r;else delete H.retired[p];}
  for(const[rd,p]of retList()){if(rd>=d)break;if(!H.retired[p])H.retired[p]=rd;}
  if(S.gen&&S.gen.init){S.rtGen=1;for(const[p,rd]of realLast())if(!S.gen.players[p]&&!H.retired[p]&&rd<=d)H.retired[p]=rd;}
  S.rtTo=d;
}
