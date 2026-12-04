// ═══ PROFILES & RECORDS FOR THE NEWER SYSTEMS — shot maps on player cards, review records, the Hall of Fame card ═══
// A player's balls from the kept ball logs (S.logs, the last LOG_KEEP matches): {bat:[balls faced], bowl:[balls bowled]}.
function playerBalls(pid){
  const out={bat:[],bowl:[],n:0};
  for(const E of S.matches){
    if(!S.logs[E.id]||!E.teams.some(t=>E.xi[t].slice(0,11).includes(pid)))continue;out.n++;
    E.inns.forEach((I,k)=>{const B=inningsBalls(E,null,k)||[];for(const b of B){if(b.st===pid)out.bat.push(b);if(b.bowler===pid)out.bowl.push(b);}});
  }
  return out;
}
function playerShotsHTML(pid){
  const P=playerBalls(pid);if(!P.bat.some(b=>b.bat>0)&&P.bowl.length<12)return'';
  const date=careerDate();
  return`<details style="margin-top:10px"><summary class="muted" style="cursor:pointer">Shots &amp; pitch map (his last ${plural(P.n,'match','matches')} with a ball log)</summary>
    <div class="grid g2" style="align-items:start;margin-top:8px">${P.bat.some(b=>b.bat>0)?`<div><h3>Where he scores</h3>${wagonHTML(P.bat,null,date)}</div>`:''}
    ${P.bowl.length>=12?`<div><h3>Where he lands it</h3>${pitchMapHTML(P.bowl,date)}</div>`:''}</div></details>`;
}
// ---------- reviews & umpires, from the archived E.drs: [inn, side, batter, how, code, out] ----------
function drsRecords(fmt){
  const T={},bat={};
  for(const E of S.matches){if(!E.drs||(fmt&&E.fmt!==fmt))continue;
    for(const[,side,pid,,code]of E.drs){
      if(code==='M'){const b=E.inns.find(I=>I.bt.some(r=>r[0]===pid));const t=b?b.bat:0;if(t){(T[t]=T[t]||{t,rev:0,won:0,uc:0,err:0}).err++;}continue;}
      const r=T[side]=T[side]||{t:side,rev:0,won:0,uc:0,err:0};r.rev++;if(code==='O')r.won++;if(code==='U')r.uc++;
      if(code==='O'){const x=bat[pid]=bat[pid]||{pid,n:0};x.n++;}
    }}
  return{teams:Object.values(T).filter(r=>r.rev>=3).sort((a,b)=>b.won/b.rev-a.won/a.rev),bat:Object.values(bat).sort((a,b)=>b.n-a.n).slice(0,5)};
}
function drsRecordsHTML(fmt){
  const R=drsRecords(fmt);if(!R.teams.length)return'';
  return`<div class="card" style="margin-top:14px"><h3>Reviews</h3><div class="tbl-wrap"><table class="num"><tr><th>Team</th><th class="r">Reviews</th><th class="r">Overturned</th><th class="r">%</th><th class="r hide-sm">Umpire's call</th><th class="r hide-sm">Errors that stood</th></tr>
    ${R.teams.map(r=>`<tr><td>${tlabel(r.t)}</td><td class="r">${r.rev}</td><td class="r">${r.won}</td><td class="r"><b>${Math.round(100*r.won/r.rev)}</b></td><td class="r hide-sm">${r.uc}</td><td class="r hide-sm">${r.err}</td></tr>`).join('')}</table></div>
    ${R.bat.length?`<div class="muted" style="font-size:12px;margin-top:6px">Most often saved (or sent off) by a review: ${R.bat.map(x=>`${esc(pName(x.pid))} ${x.n}`).join(', ')}</div>`:''}</div>`;
}
// ---------- the Hall of Fame on the dashboard ----------
function hofCardHTML(){
  if(!S.hof)return'';
  const ind=Object.entries(S.hof.inducted).sort((a,b)=>b[1].year-a[1].year||b[1].pct-a[1].pct);if(!ind.length)return'';
  const y=ind[0][1].year,cls=ind.filter(([,x])=>x.year===y);
  return`<div class="card"><h3>Hall of Fame</h3><div class="sub" style="margin-bottom:6px">The class of ${y}</div>${cls.map(([p,x])=>`<div>🏛️ ${plink(+p)} <span class="muted">${x.pct}%</span></div>`).join('')}
    <div class="muted" style="font-size:12px;margin-top:6px">${plural(ind.length,'member')} in all.</div><button class="btn sm" style="margin-top:6px" id="hof-go">Legends</button></div>`;
}

// ---------- a player against each side (profile) ----------
// Per opponent in one format: his side's results, his batting and bowling, from the archive.
function playerVsRows(pid,fmt){
  const O=new Map();
  for(const E of S.matches){
    if(E.fmt!==fmt)continue;
    // (a few composite XIs carry a man on both sides; the career tables count both, so do we)
    for(const t of E.teams.filter(t=>E.xi[t].slice(0,11).includes(pid))){
    const o=otherOf(E,t),x=O.get(o)||{vs:o,m:0,w:0,l:0,inn:0,no:0,r:0,hs:0,hsNo:0,c100:0,c50:0,bw:0,br:0,best:[0,0],w5:0};
    x.m++;if(E.result.winner===t)x.w++;else if(E.result.winner)x.l++;
    for(const I of E.inns){
      if(I.bat===t)for(const r of I.bt)if(r[0]===pid){x.inn++;x.r+=r[1];if(!r[5])x.no++;if(r[1]>x.hs||(r[1]===x.hs&&!r[5])){x.hs=r[1];x.hsNo=r[5]?0:1;}if(r[1]>=100)x.c100++;else if(r[1]>=50)x.c50++;}
      if(I.bowl===t)for(const w of I.bw)if(w[0]===pid){x.bw+=w[4];x.br+=w[3];if(w[4]>=5)x.w5++;if(w[4]>x.best[0]||(w[4]===x.best[0]&&w[3]<x.best[1]))x.best=[w[4],w[3]];}
    }
    O.set(o,x);
  }}
  return[...O.values()].sort((a,b)=>b.m-a.m||b.r-a.r);
}
const VS_FMT={};   // the format chosen on each profile's "Against each side" table
function playerVsHTML(pid){
  const fs=FORMATS.filter(f=>S.stats[f][pid]);if(!fs.length)return'';
  const f=fs.includes(VS_FMT[pid])?VS_FMT[pid]:fs[0],L=playerVsRows(pid,f),bowls=L.some(x=>x.bw||x.br);
  return`<details id="pv-box" style="margin-top:10px"${VS_FMT[pid]?' open':''}><summary class="muted" style="cursor:pointer">Against each side</summary>
    ${fs.length>1?`<div class="seg" style="margin:6px 0">${fs.map(x=>`<button data-pvf="${x}" class="${x===f?'on':''}">${FMT_PLURAL[x]}</button>`).join('')}</div>`:''}
    <div class="tbl-wrap"><table class="num"><tr><th>v</th><th class="r">M</th><th class="r hide-sm" title="his side's wins and losses">W-L</th><th class="r">Runs</th><th class="r">HS</th><th class="r">Avg</th><th class="r hide-sm">100</th><th class="r hide-sm">50</th>${bowls?'<th class="r">Wkts</th><th class="r">BB</th><th class="r">Avg</th>':''}</tr>
    ${L.map(x=>`<tr><td>${badge(x.vs)}</td><td class="r">${x.m}</td><td class="r hide-sm">${x.w}-${x.l}</td><td class="r">${x.r}</td><td class="r">${x.inn?x.hs+(x.hsNo?'*':''):'-'}</td><td class="r">${x.inn-x.no?f2(x.r/(x.inn-x.no)):'-'}</td><td class="r hide-sm">${x.c100}</td><td class="r hide-sm">${x.c50}</td>${bowls?`<td class="r">${x.bw}</td><td class="r">${x.bw?x.best[0]+'/'+x.best[1]:'-'}</td><td class="r">${x.bw?f2(x.br/x.bw):'-'}</td>`:''}</tr>`).join('')}</table></div></details>`;
}
function playerVsWire(pid){
  $$('[data-pvf]').forEach(b=>b.onclick=()=>{VS_FMT[pid]=b.dataset.pvf;const box=$('#pv-box');if(box)box.outerHTML=playerVsHTML(pid);playerVsWire(pid);});
}
