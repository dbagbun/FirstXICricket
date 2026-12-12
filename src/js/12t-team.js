// ═══ TEAM PAGE — tap any team name (tlabel): rankings now, record by format, No.1 history, recent results ═══
// The No.1 history is the side's own reigns at the top of the team rankings (07b oneReigns(t,true)) and its players'
// reigns at the top of the batting, bowling and all-rounder lists while they played for it (teamNo1Players).
function teamNo1Players(t){
  const R=R_(),agg=new Map();
  for(const[key,L]of Object.entries(R.one||{})){const[f,kind]=key.split(':');if(kind==='team')continue;
    for(const x of L){const s=S.stats[f]&&S.stats[f][x[0]];if(!s||!(s.teams||[]).includes(+t))continue;
      const k=x[0]+':'+key,a=agg.get(k)||{pid:x[0],fmt:f,kind,weeks:0,n:0,from:x[1],to:x[2]};
      a.weeks+=oneWeeks(x);a.n++;a.to=x[2];agg.set(k,a);}}
  return[...agg.values()].sort((a,b)=>b.weeks-a.weeks);
}
function teamPageHTML(t){
  t=+t;const T=TEAMS.get(t)||{},R=R_();
  const now=FORMATS.map(f=>{const L=teamRanking(f),i=L.findIndex(r=>r.team===t);return i<0?null:`<span class="pill" style="margin:0 4px 4px 0">No.${i+1} ${FMT_NAME[f]||f} · ${L[i].pts}</span>`;}).filter(Boolean);
  const recs=FORMATS.map(f=>[f,S.teams[f]&&S.teams[f][t]]).filter(x=>x[1]&&x[1].p);
  const own=oneReigns(t,true),tot={};for(const x of own){tot[x.fmt]=tot[x.fmt]||[0,0];tot[x.fmt][0]++;tot[x.fmt][1]+=x.weeks;}
  const men=teamNo1Players(t);
  const recent=S.matches.filter(E=>E.teams.includes(t)).slice(-8).reverse();
  return`<h2>${badge(t)} ${esc(teamName(t))}</h2>
    <div class="sub" style="margin:-6px 0 8px">${COMPOSITE.has(t)?'Composite XI':t>=101&&t<=108?'Franchise':T.full?'Full member':'Associate'}</div>
    ${now.length?`<h3>Rankings now</h3><div>${now.join('')}</div>`:''}
    ${recs.length?`<h3>Record</h3><table class="num"><tr><th></th><th class="r">P</th><th class="r">W</th><th class="r">L</th><th class="r">T</th><th class="r">D</th><th class="r">NR</th><th class="r">Win %</th></tr>
      ${recs.map(([f,x])=>`<tr><td>${FMT_NAME[f]||f}</td><td class="r">${x.p}</td><td class="r">${x.w}</td><td class="r">${x.l}</td><td class="r">${x.t}</td><td class="r">${x.d}</td><td class="r">${x.nr}</td><td class="r"><b>${f1(100*x.w/Math.max(1,x.p-x.nr))}</b></td></tr>`).join('')}</table>`:''}
    <h3>No.1 history</h3>
    <div class="team-one">${own.length?own.map(x=>`<div>🥇 No.1 ${esc(oneLine(x))}</div>`).join('')
      +Object.entries(tot).filter(([,v])=>v[0]>1).map(([f,[n,w]])=>`<div class="muted" style="font-size:12px">${FMT_NAME[f]||f}: ${n} spells, ${w} weeks at No.1 in all</div>`).join('')
      :'<div class="muted">Never No.1 in the team rankings in this career.</div>'}</div>
    ${men.length?`<div class="sub" style="margin-top:8px">Their No.1 players</div>${men.map(a=>`<div>🥇 ${rlink(a.pid)} <span class="muted">No.1 ${FMT_NAME[a.fmt]||a.fmt} ${ONE_NAME[a.kind]} · ${a.weeks} week${a.weeks===1?'':'s'}${a.n>1?` in ${a.n} spells`:''}${a.to?'':' · current'}</span></div>`).join('')}`:''}
    ${recent.length?`<h3>Recent matches</h3><div class="stack">${recent.map(matchLine).join('')}</div>`:''}
    ${recs.length&&!COMPOSITE.has(t)?`<div class="row" style="margin-top:10px"><button class="btn sm" id="tp-rec">Records against each nation</button></div>`:''}`;
}
function openTeam(t){
  openModal(teamPageHTML(t));
  const b=$('#tp-rec');if(b)b.onclick=()=>{REC_F.team=String(+t);REC_F.vs='';const g=REC_GROUPS.find(g=>g[1].includes('teamwl'));if(g)REC_F.grp=g[0];
    const f=FORMATS.find(f=>S.teams[f]&&S.teams[f][+t]);if(f&&!(S.teams[REC_F.fmt]||{})[+t])REC_F.fmt=f;closeModal();go('records');};
}
