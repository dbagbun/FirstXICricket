// ═══ CAREER — state, match archive, career stats, man of the match, milestones ═══
// S is the whole saved game. Persistent state must be listed in SAVE_KEYS (see 06-save.js).
let S=null;
function newCareer(opts={}){
  return{
    v:1,created:Date.now(),name:opts.name||'My career',
    settings:{dice:'auto',captain:'auto',knockouts:'timeline',batColours:'player',ratings:'era',history:'after',selection:'auto',form:'on',broadcast:'standard',font:'barlow',voice:false,voiceRate:1.05,future:'on',drs:'era',t20wc:'on',t20cards:'designed',assocTiers:'on',odiBlend:'on',bowlEdge:'on',odiSlog:'on',badges:'flags',t20is:'on',myTeam:+opts.myTeam||0,ballDelay:250,sound:false,tv:true},
    t20iFrom:'',      // real T20Is from this date ('' = all; old saves get theirs from where they were)
    ctSplit:1,        // catches in the field and as keeper kept apart (older saves: splitCatches)
    rtTo:'',          // retirements processed up to this date (07r retireTick; older saves: retireMigrate)
    posV:1,           // players of the series chosen by posScores (older saves: posRedo)
    awV:1,            // the year's awards scored by yearScores (older saves: awRedo)
    msV:4,            // every milestone's first ten told their order, five-fors every 5th, ten-wicket matches, runs every 1,000, wickets every 50 (older saves: msNthFew)
    xfSeen:[...EXTRA_FX],   // added ODIs, Tests and T20Is this career already knows about (extraFxCheck)
    rkSteady:2,       // steadier player rankings, real-style team ratings (older saves: rankSteady)
    done:{},          // fixture no / test id -> match id
    matches:[],       // archived scorecards (compact), oldest first
    logs:{},          // match id -> compact ball log, last LOG_KEEP matches only
    live:null,        // match in progress
    stats:perFmt(()=>({})),teams:perFmt(()=>({})),
    ms:[],msKeys:{},fast:perFmt(()=>({f50:null,f100:null})),
    tests:[],testSeq:0,cups:[],cupSeq:0,attrEdits:{},seen:{},reseed:{},rk:blankRankings(),
  };
}
const LOG_KEEP=25;

// ---------- archive ----------
const HOW_TXT={b:'b',lbw:'lbw',ct:'c',ctof:'c',ctwk:'c',st:'st',ro:'run out',hw:'hit wicket',rto:'retired out',obs:'obstructing the field',to:'timed out'};
function archiveMatch(M){
  const E={id:M.id,fmt:M.statFmt||M.fmt,fid:M.fid,sid:M.sid,series:M.series,stage:M.stage,date:M.date,venue:M.venue,city:M.city,
    teams:M.teams,toss:[M.toss.w,M.toss.choice],result:M.result,followOn:M.followOn||false,pitch:M.pitch||'',wx:M.wx||null,
    maxOv:M.maxOv,dl:M.dl&&M.dl.target?{target:M.dl.target,overs:M.inns[1]&&M.inns[1].maxOv}:null,abandoned:M.abandoned||false,
    so:M.superOver?{w:M.superOver.winner,b:M.superOver.byBoundaries,r:M.superOver.rounds.map(rd=>rd.map(x=>[x.bat,x.runs,x.wkts,x.bowler,x.balls.join(' ')]))}:null,
    xi:Object.fromEntries(M.teams.map(t=>[t,[...M.xi[t].bat,M.xi[t].wk,M.xi[t].cap]])),reseeded:M.reseeded||false,
    inns:M.inns.map(I=>({bat:I.bat,bowl:I.bowl,runs:I.runs,wkts:I.wkts,lb:I.lb,why:I.why,target:I.target,mo:I.maxOv,
      ex:[I.ex.b,I.ex.lb,I.ex.wd,I.ex.nb],
      bt:Object.entries(I.bt).sort((a,b)=>a[1].idx-b[1].idx).map(([p,B])=>[+p,B.r,B.b,B.f4,B.f6,B.out?B.out.how:'',B.out?B.out.bowler:0,B.out?B.out.fielder:0,B.fifty||0,B.hundred||0]),
      bw:I.bwOrder.map(p=>{const W=I.bw[p];return[p,W.b,W.md,W.r,W.w,W.wd,W.nb];}),
      fow:I.fow.map(f=>[f.w,f.r,f.pid,f.ov]),
      parts:I.parts.map(p=>[p.a,p.b,p.r,p.bl,p.w,p.broken?1:0,p.ra,p.rb]),
      ov:I.overs.map(o=>[o.runs,o.w]),
      mu:matchups(I)})),
    ev:M.events.filter(e=>['50','100','200','5w','hat'].includes(e.t)).map(e=>[e.t,e.pid,e.inn,e.balls||e.w||0]),
  };
  const dr=drsArchive(M);if(dr.length)E.drs=dr;
  E.motm=pickMOTM(E);
  return E;
}
// Batter v bowler in an innings: [[batter, bowler, balls faced, runs, dismissed by him]]
function matchups(I){
  const m=new Map();
  for(const b of I.balls){
    const k=b.st+':'+b.bowler,x=m.get(k)||[b.st,b.bowler,0,0,0];
    if(b.exType!=='wd')x[2]++;x[3]+=b.bat;if(b.w&&BOWLER_CREDIT[b.how])x[4]++;
    m.set(k,x);
  }
  return[...m.values()];
}
function packBalls(M){return M.inns.map(I=>I.balls.map(b=>[b.over,b.legal,b.card,b.roll,b.col,b.tok,b.st,b.bowler,b.runs,b.wkts,b.w?b.how:'',b.voided?1:0]));}

// ---------- man of the match (port of modMOTM) ----------
// Batting runs×SR/100 + bowling wkts×25 + maidens×10 − econ×3 + fielding (ct 10, st 15, ro 12)
// + 50/100/5-for bonuses (15/30/40), ×1.25 for the winning side.
function playerMatchLines(E){
  const P={};
  const g=(pid,team)=>P[pid]=P[pid]||{pid,team,r:0,b:0,bat:0,hs:0,w:0,bb:0,br:0,md:0,ct:0,ctk:0,st:0,ro:0,c50:0,c100:0,w5:0};
  for(const t of E.teams)E.xi[t].slice(0,11).forEach(p=>g(p,t));
  for(const I of E.inns){
    for(const r of I.bt){const L=g(r[0],I.bat);L.r+=r[1];L.b+=r[2];L.bat++;if(r[1]>=100)L.c100++;else if(r[1]>=50)L.c50++;
      // ct = a catch in the field, ctk = a catch as the keeper (the records keep them apart, so do the stats)
      if(r[5]){const f=r[7];if(f&&(r[5]==='ct'||r[5]==='ctof'||r[5]==='ctwk'))g(f,I.bowl)[r[5]==='ctwk'||f===E.xi[I.bowl][11]?'ctk':'ct']++;if(f&&r[5]==='st')g(f,I.bowl).st++;if(f&&r[5]==='ro')g(f,I.bowl).ro++;}}
    for(const w of I.bw){const L=g(w[0],I.bowl);L.bb+=w[1];L.md+=w[2];L.br+=w[3];L.w+=w[4];if(w[4]>=5)L.w5++;}
  }
  return P;
}
// Man of the Match: runs and wickets in each format's own currency. Test runs aren't scaled by strike rate (a long
// hundred is a match-winning hundred) and maidens count only in white-ball cricket; the winning side's men are
// favoured (x1.2) and the losing side's discounted (x.75), so a loser needs a clearly bigger match to take it.
const MOTM_W={TEST:{wk:20,md:0,c100:25,c50:8,w5:25,par:0,econ:0},ODI:{wk:22,md:4,c100:20,c50:8,w5:30,par:.85,econ:5.2},T20:{wk:22,md:10,c100:25,c50:10,w5:30,par:1.3,econ:8}};
function motmScore(L,fmt){
  const K=MOTM_W[fmt]||MOTM_W.ODI;
  let s=L.r;
  if(K.par&&L.b>0)s*=clamp(L.r/L.b/K.par,.7,1.4);
  s+=L.w*K.wk+L.md*K.md+L.c100*K.c100+L.c50*K.c50+L.w5*K.w5+(fmt==='TEST'&&L.w>=10?30:0);
  if(K.econ&&L.bb>=12)s+=(K.econ-L.br/(L.bb/6))*Math.min(L.bb/6,10)*2;
  s+=L.ct*(fmt==='TEST'?4:5)+L.ctk*(fmt==='TEST'?3:4)+L.st*6+L.ro*8;
  return s;
}
function pickMOTM(E){
  if(!E.result||E.result.type==='nr')return 0;
  const fmt=E.fmt==='LEAGUE'?'T20':E.fmt,w=E.result.winner;
  let best=0,bs=-1e9;
  for(const L of Object.values(playerMatchLines(E))){
    const s=motmScore(L,fmt)*(!w?1:L.team===w?1.2:.75);
    if(s>bs){bs=s;best=L.pid;}
  }
  return best;
}

// ---------- career stats ----------
function blankStats(){return{m:0,inn:0,no:0,r:0,b:0,hs:0,hsNo:0,f4:0,f6:0,c50:0,c100:0,c200:0,d0:0,
  bb:0,br:0,bw:0,md:0,w5:0,w10:0,best:[0,0],ct:0,ctk:0,st:0,ro:0,motm:0,cm:0,cw:0,cl:0,cd:0,teams:[],last:'',first:''};}
function applyStats(E){addStats(E,S.stats[E.fmt],S.teams[E.fmt]);}
// One match into a stats table ST and a team table TT. ok(t) picks the sides whose players, innings and results count
// (records against one nation: only the sides playing it); no ok = both sides.
function addStats(E,ST,TT,ok){
  const L=playerMatchLines(E),on=t=>!ok||ok(t);
  const g=pid=>ST[pid]=ST[pid]||blankStats();
  for(const t of E.teams){
    if(!on(t))continue;
    const T=TT[t]=TT[t]||{p:0,w:0,l:0,t:0,d:0,nr:0};
    T.p++;const r=E.result;
    if(r.type==='tie')T.t++;else if(r.type==='draw')T.d++;else if(r.type==='nr')T.nr++;else if(r.winner===t)T.w++;else T.l++;
    for(const pid of E.xi[t].slice(0,11)){
      const s=g(pid);s.m++;if(!s.teams.includes(t))s.teams.push(t);s.last=E.date;if(!s.first)s.first=E.date;
    }
    const cap=E.xi[t][12];const c=g(cap);c.cm++;
    if(r.type==='draw'||r.type==='tie'||r.type==='nr')c.cd++;else if(r.winner===t)c.cw++;else c.cl++;
  }
  for(const I of E.inns)if(on(I.bat))for(const r of I.bt){
    const s=g(r[0]);s.inn++;s.r+=r[1];s.b+=r[2];s.f4+=r[3];s.f6+=r[4];
    const notOut=!r[5];if(notOut)s.no++;
    if(r[1]>s.hs||(r[1]===s.hs&&notOut)){s.hs=r[1];s.hsNo=notOut?1:0;}
    if(r[1]>=200)s.c200++;if(r[1]>=100)s.c100++;else if(r[1]>=50)s.c50++;
    if(r[1]===0&&!notOut)s.d0++;
  }
  for(const pid in L){
    const l=L[pid];if(!on(l.team))continue;const s=g(pid);
    s.ct+=l.ct;s.ctk=(s.ctk||0)+l.ctk;s.st+=l.st;s.ro+=l.ro;
  }
  for(const I of E.inns)if(on(I.bowl))for(const w of I.bw){
    const s=g(w[0]);s.bb+=w[1];s.md+=w[2];s.br+=w[3];s.bw+=w[4];if(w[4]>=5)s.w5++;
    if(w[4]>s.best[0]||(w[4]===s.best[0]&&w[3]<s.best[1]))s.best=[w[4],w[3]];
  }
  if(E.fmt==='TEST')for(const pid in L)if(L[pid].w>=10&&on(L[pid].team))g(pid).w10++;
  if(E.motm&&(!ok||(L[E.motm]&&on(L[E.motm].team))))g(E.motm).motm++;
}
// Saves from before catches as keeper were kept apart: recount ct / ctk from the scorecards, and mark keeping
// milestones already passed as done (quietly - no back-dated entries), so the numbering of new ones is right.
function splitCatches(){
  if(S.ctSplit)return;S.ctSplit=1;
  for(const f of FORMATS)for(const s of Object.values(S.stats[f]||{})){s.ct=0;s.ctk=0;}
  for(const E of S.matches){const ST=S.stats[E.fmt];if(!ST)continue;for(const L of Object.values(playerMatchLines(E))){const s=ST[L.pid];if(s){s.ct+=L.ct;s.ctk+=L.ctk;}}}
  const d=MS_DEFS.find(x=>x.cat==='Keeping dismissals'),N=msCount();
  for(const f of FORMATS)for(const[pid,s]of Object.entries(S.stats[f]||{}))for(const t of d.thr)if(d.key(s)>=t){const k=f+':'+(+pid)+':'+d.cat+':'+t;if(!S.msKeys[k]){S.msKeys[k]=1;N[f+':'+d.cat+':'+t]=(N[f+':'+d.cat+':'+t]||0)+1;}}
}
function rebuildStats(){
  S.stats=perFmt(()=>({}));S.teams=perFmt(()=>({}));
  S.form=perFmt(()=>({}));
  for(const E of S.matches){applyStats(E);updateForm(E);}
  rebuildRankings();
}
const batAvg=s=>s.inn-s.no>0?s.r/(s.inn-s.no):NaN;
const batSR=s=>s.b?100*s.r/s.b:NaN;
const bowlAvg=s=>s.bw?s.br/s.bw:NaN;
const bowlEcon=s=>s.bb?s.br/(s.bb/6):NaN;
const bowlSR=s=>s.bw?s.bb/s.bw:NaN;

// ---------- milestones (port of modMilestones; logged live for fastest 50/100 and hat-tricks) ----------
const MS_STEP=(a,b,st)=>Array.from({length:Math.floor((b-a)/st)+1},(_,i)=>a+i*st);
const MS_DEFS=[
  {cat:'Career Runs',key:s=>s.r,thr:MS_STEP(1000,20000,1000),txt:t=>t.toLocaleString()+' career runs'},   // every 1,000
  {cat:'Centuries',key:s=>s.c100,thr:[1,...MS_STEP(5,50,5)],txt:t=>t===1?'Maiden century':t+' career centuries'},
  {cat:'Double centuries',key:s=>s.c200||0,thr:[1,2,3,5,10],txt:t=>t===1?'Maiden double century':t+' double centuries'},
  {cat:'Fifties',key:s=>s.c50,thr:[25,50,75,100],txt:t=>t+' career fifties'},
  {cat:'Sixes',key:s=>s.f6,thr:MS_STEP(50,500,50),txt:t=>t+' career sixes'},
  {cat:'Career Wickets',key:s=>s.bw,thr:MS_STEP(50,800,50),txt:t=>t+' career wickets'},   // every 50
  {cat:'Five-wicket hauls',key:s=>s.w5,thr:[1,...MS_STEP(5,70,5)],txt:t=>t===1?'First five-wicket haul':t+' five-wicket hauls'},
  {cat:'Ten-wicket matches',key:s=>s.w10||0,thr:[1,...MS_STEP(5,30,5)],txt:t=>t===1?'First ten-wicket match':t+' ten-wicket matches'},   // Tests only (w10)
  {cat:'Career Catches',key:s=>s.ct,thr:MS_STEP(25,250,25),txt:t=>t+' career catches'},
  {cat:'Keeping dismissals',key:s=>(s.ctk||0)+s.st,thr:[50,100,150,200,250,300,350,400,450,500],txt:t=>t+' dismissals as keeper'},
  {cat:'Caps',key:s=>s.m,thr:MS_STEP(50,450,50),txt:t=>t+' caps'},
  {cat:'Captaincy',key:s=>s.cm,thr:[50,100,150,200],txt:t=>t+' matches as captain'},
  {cat:'Wins as captain',key:s=>s.cw,thr:[25,50,75,100,150],txt:t=>t+' wins as captain'},
  {cat:'Man of the Match',key:s=>s.motm,thr:MS_STEP(10,60,10),txt:t=>t+' Man of the Match awards'},
  // the double, and every multiple of it: 2,000 runs and 100 wickets, 3,000 and 150 ...
  {cat:'All-rounder',key:s=>Math.min(Math.floor(s.r/1000),Math.floor(s.bw/50)),thr:[1,2,3,4,5,6,8,10],
    txt:t=>t===1?'The double: 1,000 runs and 50 wickets':`The double: ${(1000*t).toLocaleString()} runs and ${50*t} wickets`},
];
// International milestones across Tests, ODIs and T20Is together (fmt 'ALL', shown as 'Intl'), for men who have played
// more than one of them (a one-format man has the format's own milestone already).
const MS_INTL=[
  {cat:'International runs',key:c=>c.r,thr:MS_STEP(10000,35000,5000),txt:t=>t.toLocaleString()+' international runs'},
  {cat:'International hundreds',key:c=>c.c100,thr:[25,50,75,100],txt:t=>t+' international hundreds'},
  {cat:'International wickets',key:c=>c.bw,thr:MS_STEP(300,1300,100),txt:t=>t+' international wickets'},
  {cat:'International caps',key:c=>c.m,thr:MS_STEP(300,650,50),txt:t=>t+' international matches'},
];
function intlStats(pid){
  const c={r:0,c100:0,bw:0,m:0,n:0};
  for(const f of INTL){const s=S.stats[f]&&S.stats[f][pid];if(!s||!s.m)continue;c.n++;c.r+=s.r;c.c100+=s.c100;c.bw+=s.bw;c.m+=s.m;}
  return c;
}
// How many players reached each career milestone before (per format, in this career's records): S.msN[fmt:cat:thr].
// Rebuilt from S.ms for saves that don't have it yet.
const MS_COUNTED=new Set([...MS_DEFS,...MS_INTL].map(d=>d.cat));
// The order is said for the first MS_NTH_SHOW to reach any career milestone ("100 career wickets - the 1st player to
// get there"), never for a maiden century or a first five-for (everyone gets one). It's counted either way.
const MS_NTH_SHOW=10,msIsFirst=(cat,thr)=>thr===1&&(cat==='Centuries'||cat==='Five-wicket hauls');
const msShowNth=(cat,thr,nth)=>!!nth&&!msIsFirst(cat,thr)&&nth<=MS_NTH_SHOW;
const MS_NTH_TXT=nth=>` - the ${ordinal(nth)} player to get there`;
// Saves from before every milestone said it (and before the five-for steps of 5 and ten-wicket matches): add it to
// the first ten of each, and mark the new milestones a player has already passed - quietly, counted but not
// back-dated - so the next match doesn't log them late. Once per version (S.msV: 2 = order for all, five-fors every 5th,
// ten-wicket matches; 3 = runs every 1,000 and wickets every 50; 4 = doubles, fifties, sixes, captaincy, Man of the Match,
// the double's multiples, hundreds every 5, more caps and catches, international totals).
function msNthFew(){
  if(!S||(S.msV||0)>=4)return;S.msV=4;
  for(const m of S.ms||[])if(m.nth&&MS_COUNTED.has(m.cat)&&msShowNth(m.cat,m.thr,m.nth)&&!/player to get there/.test(m.text))m.text+=MS_NTH_TXT(m.nth);
  const N=msCount();S.msKeys=S.msKeys||{};
  for(const f of FORMATS)for(const[pid,s]of Object.entries(S.stats[f]||{}))for(const d of MS_DEFS)for(const t of d.thr)if(d.key(s)>=t){
    const k=f+':'+(+pid)+':'+d.cat+':'+t;if(!S.msKeys[k]){S.msKeys[k]=1;N[f+':'+d.cat+':'+t]=(N[f+':'+d.cat+':'+t]||0)+1;}}
  const P=new Set();for(const f of INTL)for(const p of Object.keys(S.stats[f]||{}))P.add(+p);
  for(const pid of P){const c=intlStats(pid);if(c.n<2)continue;for(const d of MS_INTL)for(const t of d.thr)if(d.key(c)>=t){
    const k='ALL:'+pid+':'+d.cat+':'+t;if(!S.msKeys[k]){S.msKeys[k]=1;N['ALL:'+d.cat+':'+t]=(N['ALL:'+d.cat+':'+t]||0)+1;}}}
}
function msCount(){if(!S.msN){S.msN={};for(const m of S.ms)if(MS_COUNTED.has(m.cat)){const k=m.fmt+':'+m.cat+':'+m.thr;S.msN[k]=(S.msN[k]||0)+1;}}return S.msN;}
function logMilestone(fmt,pid,cat,thr,E,text,extra){
  const k=fmt+':'+(+pid)+':'+cat+':'+thr;
  if(S.msKeys[k])return null;
  S.msKeys[k]=1;
  let nth=0;
  if(MS_COUNTED.has(cat)){const N=msCount(),c=fmt+':'+cat+':'+thr;nth=N[c]=(N[c]||0)+1;
    if(msShowNth(cat,thr,nth))text+=MS_NTH_TXT(nth);}
  const m={fmt,pid:+pid,cat,thr,mid:E?E.id:'',date:E?E.date:'',text,team:extra?.team||0};
  if(nth)m.nth=nth;
  S.ms.push(m);return m;
}
function checkMilestones(E){
  const out=[],ST=S.stats[E.fmt];
  for(const t of E.teams)for(const pid of E.xi[t].slice(0,11)){
    const s=ST[pid];if(!s)continue;
    for(const d of MS_DEFS){const v=d.key(s);for(const thr of d.thr)if(v>=thr){const m=logMilestone(E.fmt,pid,d.cat,thr,E,d.txt(thr),{team:t});if(m)out.push(m);}}
    if(INTL.includes(E.fmt)){const c=intlStats(pid);if(c.n>=2)for(const d of MS_INTL){const v=d.key(c);for(const thr of d.thr)if(v>=thr){const m=logMilestone('ALL',pid,d.cat,thr,E,d.txt(thr),{team:t});if(m)out.push(m);}}}
  }
  for(const e of E.ev)if(e[0]==='hat'){const m=logMilestone(E.fmt,e[1],'Hat-trick',E.id,E,'Hat-trick!');if(m)out.push(m);}
  return out;
}
// Fastest 50/100: checked the moment the batter gets there, against the record as it stood.
function liveFastest(M,e){
  if(!S||(e.t!=='50'&&e.t!=='100'))return null;
  const key=e.t==='50'?'f50':'f100',F=S.fast[M.fmt],cur=F[key];
  if(cur&&cur.balls<=e.balls)return null;
  F[key]={pid:e.pid,balls:e.balls,mid:M.id,date:M.date};
  // the first one sets the benchmark quietly, and records only start to count after 10 matches in the format
  if(!cur||S.matches.filter(m=>m.fmt===M.fmt).length<10)return null;
  const m=logMilestone(M.fmt,e.pid,'Fastest '+e.t,M.id+':'+e.balls,{id:M.id,date:M.date},`Fastest ${e.t} on record: ${e.balls} balls`);
  return m;
}
