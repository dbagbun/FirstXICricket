// ═══ RECORDS — computed from career stats and the match archive (top 10 per record) ═══
const REC_MIN={ODI:{inn:20,balls:500,wkts:30,bb:600,cap:10},TEST:{inn:15,balls:1000,wkts:30,bb:1500,cap:8},T20:{inn:12,balls:250,wkts:20,bb:300,cap:8},LEAGUE:{inn:12,balls:250,wkts:20,bb:300,cap:8}};
const REC_GROUPS=[
  ['Batting',['runs','hs','avg','sr','c100','c50','f6','f4','fast50','fast100','ducks']],
  ['Bowling',['wkts','bbi','bbm','bavg','econ','bsr','w5','w10','md']],   // w10: Tests only
  ['Fielding',['ct','wkd','wkct','st','ro']],
  ['Captaincy',['capw','cappct']],
  ['Partnerships',['part','p1','p2','p3','p4','p5','p6','p7','p8','p9','p10']],
  ['Team',['tot','low','winr','winw','teamwl']],
  ['Awards',['motm','caps']],
];
const REC_NAME={runs:'Most runs',hs:'Highest individual score',avg:'Highest batting average',sr:'Highest strike rate',c100:'Most hundreds',c50:'Most fifties',
  f6:'Most sixes',f4:'Most fours',fast50:'Fastest fifty',fast100:'Fastest hundred',ducks:'Most ducks',wkts:'Most wickets',bbi:'Best bowling in an innings',
  bbm:'Best bowling in a match',bavg:'Best bowling average',econ:'Best economy rate',bsr:'Best bowling strike rate',w5:'Most five-wicket hauls',w10:'Most ten-wicket matches',md:'Most maidens',
  ct:'Most catches (fielder)',wkd:'Most wicketkeeping dismissals',wkct:'Most catches (wicketkeeper)',st:'Most stumpings',ro:'Most run outs',capw:'Most wins as captain',cappct:'Best win % as captain',
  part:'Highest partnership (any wicket)',tot:'Highest team totals',low:'Lowest completed totals',winr:'Biggest wins by runs',winw:'Biggest wins by wickets',
  teamwl:'Team results',motm:'Most Man of the Match awards',caps:'Most caps'};
for(let w=1;w<=10;w++)REC_NAME['p'+w]=`Highest ${ordinal(w)}-wicket partnership`;

let REC_CACHE=null;
// Records against one nation (vs) and/or for one side (team): only matches between them, and only the side(s) facing
// vs - its players' runs and wickets, its totals, its wins - counted from the archive. Qualification x REC_VS_MIN.
const REC_VS_MIN=.4;
const recMin=(fmt,F)=>{const m=REC_MIN[fmt];if(!F||!(F.team||F.vs))return m;const o={};for(const k in m)o[k]=Math.max(1,Math.round(m[k]*REC_VS_MIN));return o;};
function recSide(F){
  const team=+(F&&F.team)||0,vs=+(F&&F.vs)||0;if(!team&&!vs)return null;
  return{team,vs,match:E=>(!team||E.teams.includes(team))&&(!vs||E.teams.includes(vs))&&!(team&&team===vs),ok:t=>team?t===team:t!==vs};
}
function recordsData(fmt,F){
  const R=recSide(F),key=fmt+':'+S.matches.length+':'+(R?R.team+'v'+R.vs:'');
  if(REC_CACHE&&REC_CACHE.key===key&&REC_CACHE.S===S)return REC_CACHE.data;
  let ST=S.stats[fmt],TT=S.teams[fmt];
  if(R){ST={};TT={};for(const E of S.matches)if(E.fmt===fmt&&R.match(E))addStats(E,ST,TT,R.ok);}
  const on=t=>!R||R.ok(t),inM=E=>E.fmt===fmt&&(!R||R.match(E));
  const min=recMin(fmt,F),P=Object.entries(ST).map(([pid,s])=>({pid:+pid,s}));
  const team=s=>s.teams.map(teamShort).join('/');
  const top=(arr,val,fmtv,dir=-1,filter=()=>true)=>arr.filter(x=>filter(x)&&isFinite(val(x))).sort((a,b)=>dir*(val(a)-val(b))||0).slice(0,10)
    .map(x=>({pid:x.pid,v:val(x),txt:fmtv(x),team:team(x.s)}));
  const D={};
  D.runs=top(P,x=>x.s.r,x=>x.s.r.toLocaleString());
  D.hs=top(P,x=>x.s.hs+(x.s.hsNo?.5:0),x=>x.s.hs+(x.s.hsNo?'*':''));
  D.avg=top(P,x=>batAvg(x.s),x=>f2(batAvg(x.s)),-1,x=>x.s.inn>=min.inn);
  D.sr=top(P,x=>batSR(x.s),x=>f2(batSR(x.s)),-1,x=>x.s.b>=min.balls);
  D.c100=top(P,x=>x.s.c100,x=>x.s.c100,-1,x=>x.s.c100>0);
  D.c50=top(P,x=>x.s.c50,x=>x.s.c50,-1,x=>x.s.c50>0);
  D.f6=top(P,x=>x.s.f6,x=>x.s.f6,-1,x=>x.s.f6>0);
  D.f4=top(P,x=>x.s.f4,x=>x.s.f4,-1,x=>x.s.f4>0);
  D.ducks=top(P,x=>x.s.d0,x=>x.s.d0,-1,x=>x.s.d0>0);
  D.wkts=top(P,x=>x.s.bw,x=>x.s.bw,-1,x=>x.s.bw>0);
  D.bbi=top(P,x=>x.s.best[0]*1000-x.s.best[1],x=>x.s.best[0]+'/'+x.s.best[1],-1,x=>x.s.best[0]>0);
  D.bavg=top(P,x=>bowlAvg(x.s),x=>f2(bowlAvg(x.s)),1,x=>x.s.bw>=min.wkts);
  D.econ=top(P,x=>bowlEcon(x.s),x=>f2(bowlEcon(x.s)),1,x=>x.s.bb>=min.bb);
  D.bsr=top(P,x=>bowlSR(x.s),x=>f1(bowlSR(x.s)),1,x=>x.s.bw>=min.wkts);
  D.w5=top(P,x=>x.s.w5,x=>x.s.w5,-1,x=>x.s.w5>0);
  D.w10=top(P,x=>x.s.w10||0,x=>x.s.w10||0,-1,x=>(x.s.w10||0)>0);
  D.md=top(P,x=>x.s.md,x=>x.s.md,-1,x=>x.s.md>0);
  D.ro=top(P,x=>x.s.ro,x=>x.s.ro,-1,x=>x.s.ro>0);
  D.st=top(P,x=>x.s.st,x=>x.s.st,-1,x=>x.s.st>0);
  D.wkct=top(P,x=>x.s.ctk||0,x=>x.s.ctk||0,-1,x=>(x.s.ctk||0)>0);   // catches taken keeping wicket (the stats' WkCt)
  D.motm=top(P,x=>x.s.motm,x=>x.s.motm,-1,x=>x.s.motm>0);
  D.caps=top(P,x=>x.s.m,x=>x.s.m);
  D.capw=top(P,x=>x.s.cw,x=>x.s.cw+' of '+x.s.cm,-1,x=>x.s.cw>0);
  D.cappct=top(P,x=>x.s.cw/x.s.cm*100,x=>f1(x.s.cw/x.s.cm*100)+'% ('+x.s.cm+')',-1,x=>x.s.cm>=min.cap);
  // per-match archive scans
  const keepers=new Map(),fielders=new Map(),f50=[],f100=[],bbm=[],parts=[],tots=[],lows=[],winr=[],winw=[];
  for(const E of S.matches){
    if(!inM(E))continue;
    const mb={};
    E.inns.forEach((I,ii)=>{
      const sub={mid:E.id,date:E.date,team:teamShort(I.bat),vs:teamShort(I.bowl)};
      if(on(I.bat)){tots.push({v:I.runs+(I.wkts<10?.1:0),txt:I.runs+(I.wkts<10?'/'+I.wkts+(I.why==='declared'?'d':''):''),...sub,label:teamName(I.bat)});
      if(I.why==='all out')lows.push({v:I.runs,txt:String(I.runs),...sub,label:teamName(I.bat)});
      }
      for(const r of I.bt){
        if(r[8]&&on(I.bat))f50.push({pid:r[0],v:r[8],txt:r[8]+' balls',...sub});
        if(r[9]&&on(I.bat))f100.push({pid:r[0],v:r[9],txt:r[9]+' balls',...sub});
        // catches in the field to the fielders; the keeper's catches and stumpings to the keepers (nothing else: an old
        // scorecard can carry a fielder on a bowled or lbw)
        const f=r[7],how=r[5];if(!on(I.bowl)||!f||!(how==='ct'||how==='ctof'||how==='ctwk'||how==='st'))continue;
        const m=how==='st'||how==='ctwk'||f===E.xi[I.bowl][11]?keepers:fielders;
        m.set(f,(m.get(f)||0)+1);
      }
      if(on(I.bat))for(const p of I.parts)parts.push({v:p[2],txt:p[2]+(p[5]?'':'*'),w:p[4],a:p[0],b:p[1],...sub});
      if(on(I.bowl))for(const w of I.bw){const x=mb[w[0]]=mb[w[0]]||{w:0,r:0,team:I.bowl};x.w+=w[4];x.r+=w[3];}
    });
    if(fmt==='TEST')for(const pid in mb)bbm.push({pid:+pid,v:mb[pid].w*1000-mb[pid].r,txt:mb[pid].w+'/'+mb[pid].r,mid:E.id,date:E.date});
    const r=E.result;if(r.winner&&!on(r.winner))continue;
    if(r.type==='runs')winr.push({v:r.margin,txt:r.margin+' runs',label:teamName(r.winner),mid:E.id,date:E.date,vs:teamShort(otherOf(E,r.winner))});
    if(r.type==='inns')winr.push({v:r.margin+1000,txt:'Inns & '+r.margin,label:teamName(r.winner),mid:E.id,date:E.date,vs:teamShort(otherOf(E,r.winner))});
    if(r.type==='wkts'){const I=E.inns[E.inns.length-1],left=fmt==='TEST'?0:(I.mo||50)*6-I.lb;winw.push({v:r.margin*1000+left,txt:r.margin+' wkts'+(left?` (${left} balls left)`:''),label:teamName(r.winner),mid:E.id,date:E.date,vs:teamShort(otherOf(E,r.winner))});}
  }
  const t10=(a,dir=-1)=>a.sort((x,y)=>dir*(x.v-y.v)).slice(0,10);
  const pteam=pid=>ST[pid]?team(ST[pid]):'';
  D.ct=[...fielders].map(([pid,v])=>({pid,v,txt:v,team:pteam(pid)})).sort((a,b)=>b.v-a.v).slice(0,10);
  D.wkd=[...keepers].map(([pid,v])=>{const st=ST[pid]?.st||0;return{pid,v,txt:v+` (${v-st} ct, ${st} st)`,team:pteam(pid)};}).sort((a,b)=>b.v-a.v).slice(0,10);
  D.fast50=t10(f50,1);D.fast100=t10(f100,1);D.bbm=t10(bbm);
  D.part=t10(parts.slice());
  for(let w=1;w<=10;w++)D['p'+w]=t10(parts.filter(p=>p.w===w));
  D.tot=t10(tots);D.low=t10(lows,1);D.winr=t10(winr);D.winw=t10(winw);
  if(R&&R.team&&!R.vs){   // one side: its results against each nation
    const H={};for(const E of S.matches){if(!inM(E))continue;const o=otherOf(E,R.team),T=H[o]=H[o]||{p:0,w:0,l:0,t:0,d:0,nr:0},r=E.result;
      T.p++;if(r.type==='tie')T.t++;else if(r.type==='draw')T.d++;else if(r.type==='nr')T.nr++;else if(r.winner===R.team)T.w++;else T.l++;}
    D.teamwl=Object.entries(H).map(([t,T])=>({team:R.team,vs:+t,v:T.w/Math.max(1,T.p),T})).sort((a,b)=>b.T.p-a.T.p||b.v-a.v);
  }else D.teamwl=Object.entries(TT).map(([t,T])=>({team:+t,vs:R?R.vs:0,v:T.w/Math.max(1,T.p),T})).sort((a,b)=>b.v-a.v);
  REC_CACHE={key,S,data:D};
  return D;
}
const otherOf=(E,t)=>E.teams[0]===t?E.teams[1]:E.teams[0];

// ═══ INTO THE RECORD BOOK — a match's performances that enter the format's top-10 innings records ═══
// Highest individual scores, best bowling (innings; match in Tests), fastest fifties/hundreds, partnerships (any wicket and
// each wicket), team totals (highest and lowest) and biggest wins - per innings, not per player, so "the 3rd-highest ODI
// score on record" is about the innings. Kept as running top-10 lists (REC_TOPS, built once from the archive, then
// updated match by match - cheap enough for quick sims) and logged as milestones (category 'Records'; team records with
// pid 0 and the team), once the format has REC_ENTRY_MIN matches in the career. The fastest fifty/hundred on record is
// already logged live (liveFastest), so the record book only adds the rest of the top ten. Stands for each wicket are
// announced only as a new record for that wicket (their top tens would swamp the list); any-wicket stands get the top ten.
const REC_TOP_N=10,REC_ENTRY_MIN=100;
let REC_TOPS=null;
// the candidates of one match: [kind, value (bigger = better unless REC_ASC), info]
const REC_ASC=new Set(['fast50','fast100','low']);
function recCands(E){
  const out=[],mb={};
  E.inns.forEach((I,k)=>{
    out.push(['tot',I.runs+(I.wkts<10?.1:0),{team:I.bat,vs:I.bowl,k,txt:I.runs+(I.wkts<10?'/'+I.wkts+(I.why==='declared'?' dec':''):' all out')}]);
    if(I.why==='all out')out.push(['low',I.runs,{team:I.bat,vs:I.bowl,k,txt:I.runs+' all out'}]);
    for(const r of I.bt){
      out.push(['hsi',r[1]+(r[5]?0:.5),{pid:r[0],team:I.bat,vs:I.bowl,k,txt:r[1]+(r[5]?'':'*')+(r[2]?` (${r[2]} balls)`:'')}]);
      if(r[8])out.push(['fast50',r[8],{pid:r[0],team:I.bat,vs:I.bowl,k,txt:`a fifty off ${r[8]} balls`}]);
      if(r[9])out.push(['fast100',r[9],{pid:r[0],team:I.bat,vs:I.bowl,k,txt:`a hundred off ${r[9]} balls`}]);
    }
    for(const w of I.bw){
      if(w[4]>0)out.push(['bbi',w[4]*1000-w[3],{pid:w[0],team:I.bowl,vs:I.bat,k,txt:w[4]+'/'+w[3]}]);
      const x=mb[w[0]]=mb[w[0]]||{w:0,r:0,team:I.bowl,vs:I.bat};x.w+=w[4];x.r+=w[3];
    }
    for(const p of I.parts){
      const v=p[2]+(p[5]?0:.5),i={a:p[0],b:p[1],w:p[4],team:I.bat,vs:I.bowl,k,txt:p[2]+(p[5]?'':'*')};
      out.push(['part',v,i]);out.push(['p'+p[4],v,i]);
    }
  });
  if(E.fmt==='TEST')for(const pid in mb)if(mb[pid].w>0)out.push(['bbm',mb[pid].w*1000-mb[pid].r,{pid:+pid,team:mb[pid].team,vs:mb[pid].vs,txt:mb[pid].w+'/'+mb[pid].r+' in the match'}]);
  const r=E.result,W=r.winner,L=W?otherOf(E,W):0;
  if(r.type==='runs')out.push(['winr',r.margin,{team:W,vs:L,txt:'won by '+plural(r.margin,'run')}]);
  if(r.type==='inns')out.push(['winr',r.margin+1000,{team:W,vs:L,txt:'won by an innings and '+plural(r.margin,'run')}]);
  if(r.type==='wkts'){const I=E.inns[E.inns.length-1],left=E.fmt==='TEST'||!I?0:(I.mo||E.maxOv||50)*6-I.lb;   // (a real match known only by its result has no innings)
    out.push(['winw',r.margin*1000+left,{team:W,vs:L,txt:'won by '+plural(r.margin,'wicket')+(left?` with ${plural(left,'ball')} left`:'')}]);}
  return out;
}
const recBetter=(k,a,b)=>REC_ASC.has(k)?a<b:a>b;
function recInsert(T,k,v){const L=T[k]=T[k]||[];let i=L.length;while(i>0&&recBetter(k,v,L[i-1]))i--;L.splice(i,0,v);if(L.length>REC_TOP_N)L.length=REC_TOP_N;}
// the running lists for a format, as they stood before match E (rebuilt from the archive when they don't fit)
function recTops(fmt){
  const n=S.matches.length-1;
  if(!REC_TOPS||REC_TOPS.S!==S||REC_TOPS.n!==n){
    REC_TOPS={S,n,f:{},cnt:{}};
    for(let i=0;i<n;i++){const E=S.matches[i];const T=REC_TOPS.f[E.fmt]=REC_TOPS.f[E.fmt]||{};REC_TOPS.cnt[E.fmt]=(REC_TOPS.cnt[E.fmt]||0)+1;
      for(const[k,v]of recCands(E))recInsert(T,k,v);}
  }
  return REC_TOPS.f[fmt]=REC_TOPS.f[fmt]||{};
}
const REC_WHAT={hsi:['highest','score'],bbi:['best','bowling in an innings'],bbm:['best','bowling in a match'],fast50:['fastest','fifty'],
  fast100:['fastest','hundred'],part:['highest','partnership for any wicket'],tot:['highest','total'],low:['lowest','total'],
  winr:['biggest','win by runs'],winw:['biggest','win by wickets']};
function recWhat(k,fmt){
  const f=FMT_NAME[fmt],m=/^p(\d+)$/.exec(k);
  if(m)return['highest',`${ordinal(+m[1])}-wicket stand in ${f==='Test'?'Tests':f+'s'}`];
  const[a,b]=REC_WHAT[k];return[a,`${f} ${b}`];
}
// "the 3rd-highest ODI score on record", "the joint 2nd-best Test bowling in an innings on record"
function recPhrase(k,fmt,pos,joint){const[a,b]=recWhat(k,fmt);return`the ${joint?'joint ':''}${pos===1?'':ordinal(pos)+'-'}${a} ${b} on record`;}
// After match E (from recordMatch): its entries into the top ten, logged as milestones; returns the new ones.
function recordEntries(E){
  if(S.sandbox)return[];
  const T=recTops(E.fmt),cands=recCands(E),out=[];
  REC_TOPS.cnt[E.fmt]=(REC_TOPS.cnt[E.fmt]||0)+1;
  const live=REC_TOPS.cnt[E.fmt]>=REC_ENTRY_MIN;
  // a partnership already in the any-wicket top ten isn't announced again for its wicket
  const partIn=new Set();
  const ord=['hsi','bbi','bbm','fast50','fast100','part',...Array.from({length:10},(_,i)=>'p'+(i+1)),'tot','low','winr','winw'];
  cands.sort((x,y)=>ord.indexOf(x[0])-ord.indexOf(y[0]));
  for(const[k,v,i]of cands){
    const L=T[k]||[],better=L.filter(x=>recBetter(k,x,v)).length,joint=L.some(x=>x===v);
    const pos=better+1;
    const perWkt=/^p\d/.test(k);
    if(live&&pos<=(perWkt?1:REC_TOP_N)&&!((k==='fast50'||k==='fast100')&&pos===1&&!joint)&&!(perWkt&&partIn.has(i))){
      if(k==='part')partIn.add(i);
      const where=recPhrase(k,E.fmt,pos,joint),vs=i.vs?' v '+teamShort(i.vs):'';
      const id=k+':'+E.id+':'+(i.k??'')+':'+(i.pid||i.a||i.team);
      if(i.a){   // a partnership: one entry for each batter
        for(const[p,q]of[[i.a,i.b],[i.b,i.a]]){const m=logMilestone(E.fmt,p,'Records',id,E,`${i.txt} with ${pName(q)} for the ${ordinal(i.w)} wicket${vs} - ${where}`,{team:i.team});if(m){m.rec={k,pos};out.push(m);}}
      }else if(i.pid){const m=logMilestone(E.fmt,i.pid,'Records',id,E,`${i.txt}${vs} - ${where}`,{team:i.team});if(m){m.rec={k,pos};out.push(m);}}
      else{const m=logMilestone(E.fmt,0,'Records',id,E,`${teamName(i.team)} ${i.txt}${vs} - ${where}`,{team:i.team});if(m){m.rec={k,pos};out.push(m);}}
    }
  }
  for(const[k,v]of cands)recInsert(T,k,v);
  REC_TOPS.n=S.matches.length;
  return out;
}
// who a milestone is about: the player, or the side for a team record
const msWho=m=>m.pid?plink(m.pid):m.team?`${badge(m.team)} <b>${esc(teamName(m.team))}</b>`:'';
// the match's entries, on the result screen and the scorecard
// (a partnership is logged for both batters: shown once)
const recBookHTML=L=>{const seen=new Set();L=L.filter(m=>!seen.has(m.thr)&&seen.add(m.thr));
  return L.length?`<h3 style="margin-top:12px">Into the record books</h3>${L.map(m=>`<div>📖 ${msWho(m)} <span class="sub">${esc(m.text)}</span></div>`).join('')}`:'';};
