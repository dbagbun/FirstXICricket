// e2e66: retirements (07r). A real player retires on the day of his last real international (S.hof.retired), the
// career looks back (a 'Retired' milestone with his career line and m.refl) on the result screen, the scorecard, the
// profile and the milestones page; records, leaderboards and the players list mark retired men (grey, †); the future
// doesn't bring them back; older saves are marked quietly once (retireMigrate).
const {JSDOM}=require('jsdom'),fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'dist/first-xi.html','utf8');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m);}};
const w=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.confirm=()=>true;w.scrollTo=()=>{};
  w.addEventListener('error',e=>{fail++;console.log('PAGE ERROR',e.message);});}}).window;
const G=k=>w.eval(k),$=s=>w.document.querySelector(s);
$('#sp-go').click();
const pidOf=n=>G(`(()=>{for(const[p]of realLast())if(pName(p)===${JSON.stringify(n)})return p;return 0;})()`);
const mcg=pidOf('GD McGrath'),lara=pidOf('BC Lara'),pont=pidOf('RT Ponting');
ok(mcg&&G(`realRetDate(${mcg})`)==='2007-04-28','McGrath\'s last international: the 2007 World Cup final ('+G(`realRetDate(${mcg})`)+')');
ok(pont&&G(`realRetDate(${pont})`)==='2012-11-30','Ponting\'s: the Perth Test, starting 30 Nov 2012 ('+G(`realRetDate(${pont})`)+')');
G(`for(;;){const fx=nextFixture();if(!fx||fx.date>='2007-04-25')break;simFixture(fx);}`);
const d=G('careerDate()');
// everyone whose real last day is behind the career is retired, on that day, and nobody else
ok(G(`retList().filter(([rd])=>rd<careerDate()).every(([rd,p])=>S.hof.retired[p]===rd)`),'every real last day before '+d+' is a retirement on that day');
ok(G(`Object.entries(S.hof.retired).every(([p,rd])=>rd<=careerDate()&&(!realLast().has(+p)||realRetDate(+p)===rd))`),'nobody retired early or on a guessed date');
ok(G(`isRetired(${lara})`)&&!G(`isRetired(${mcg})`)&&!G(`isRetired(${pont})`),'Lara (21 Apr 2007) has retired; McGrath and Ponting play on');
// the look back
const L=G(`(()=>{const m=S.ms.find(m=>m.cat==='Retired'&&m.pid===${lara});return m?{text:m.text,refl:m.refl,fmt:m.fmt}:null;})()`);
ok(L&&/^Retires from international cricket - \d+ Tests, [\d,]+ runs at [\d.]+/.test(L.text)&&/ODIs/.test(L.text),'Lara\'s notice: '+(L&&L.text));
ok(L&&L.refl.length>=2&&L.refl.some(r=>/career runs/.test(r))&&L.fmt==='ALL','and the look back ('+(L&&L.refl.join(' | '))+')');
// every form of the game: a row per format he played (here, or for real but not here) and all internationals together
const car=G(`S.ms.find(m=>m.cat==='Retired'&&m.pid===${lara}).car.map(r=>r.f+(r.none?'-':''))`);
ok(car.includes('TEST')&&car.includes('ODI'),'Lara\'s notice keeps both formats ('+car.join(', ')+')');
ok(/all internationals: \d+ matches/.test(L.text),'and the total over all internationals');
ok(G(`S.ms.filter(m=>m.cat==='Retired').every(m=>m.car&&[...realFmts(m.pid)].every(f=>m.car.some(r=>r.f===f)))`),'every notice covers every format the man played for real');
ok(G(`(()=>{const h=retireTable(S.ms.find(m=>m.cat==='Retired'&&m.pid===${lara}));return/Tests/.test(h)&&/ODIs/.test(h)&&h.includes('<b>All</b>');})()`),'the table: Tests, ODIs, All');
ok(G(`S.ms.filter(m=>m.cat==='Retired').every(m=>careerOf(m.pid).m>=RET_NOTICE_CAPS||S.ms.some(x=>x.pid===m.pid&&x.cat==='Records'))`),'notices only for men with '+G('RET_NOTICE_CAPS')+' internationals or a record');
ok(G(`new Set(S.ms.filter(m=>m.cat==='Retired').map(m=>m.pid)).size===S.ms.filter(m=>m.cat==='Retired').length`),'once each');
// the profile, the milestones page, records and the players list
G(`openPlayer(${lara})`);ok(/Retired/.test($('#modal-box').textContent)&&/Looking back|career runs/.test($('#modal-box').textContent),'the profile says so');G('closeModal()');
G(`MS_F.cat='Retired';go('miles')`);ok(/Retires from international cricket/.test($('#view').textContent)&&/Intl/.test($('#view').textContent),'on the milestones page');G(`MS_F.cat='';`);
G(`PL_F.fmt='TEST';PL_F.sort='r';go('players')`);
ok($('#view').querySelector(`.plink.retd[data-pid="${lara}"]`)&&$('#view').querySelector('.ret-mark'),'the players list marks retired men');
ok(!$('#view').querySelector(`.plink.retd[data-pid="${pont}"]`),'and not the ones still playing');
G(`REC_F.fmt='TEST';REC_F.grp='Batting';go('records')`);ok(/retired \(names in grey\)/.test($('#view').textContent),'records explain the mark');
ok(G(`rlink(${lara})`).includes('retd')&&!G(`rlink(${pont})`).includes('retd'),'rlink: grey and † for the retired only');
// the rankings are for current players: retired men drop out at once
ok(G(`['ODI','TEST','T20'].every(f=>['bat','bowl','ar'].every(k=>playerRanking(f,k,200).every(r=>!isRetired(r.pid))))`),'no retired man in the international rankings');
ok(G(`(()=>{const R=R_();return Object.keys(R.bowl.TEST).some(p=>isRetired(+p)&&R.bowl.TEST[p].n>=5&&daysBetween(R.bowl.TEST[p].d,careerDate())<=RANK_ACTIVE_DAYS);})()`),'(some would still qualify on recent matches)');
// player of the series: scored as Man of the Match is, awards and the series result count
const pos=G(`(()=>{let n=0,win=0,arg=0;for(const[sid,x]of Object.entries(R_().pos)){const M=S.matches.filter(E=>E.sid===sid);const w=seriesWinner(M);
  const best=Object.entries(posScores(M)).sort((a,b)=>b[1].s-a[1].s)[0];if(+best[0]===x.pid)arg++;if(w){n++;if(x.team===w)win++;}}return[n,win,arg,Object.keys(R_().pos).length];})()`);
ok(pos[2]===pos[3],'each player of the series tops posScores ('+pos[2]+'/'+pos[3]+')');
ok(pos[1]/pos[0]>.8,'and comes from the side that won the series '+(100*pos[1]/pos[0]).toFixed(0)+'% of the time ('+pos[0]+' decided series)');
ok(G(`(()=>{const L=Object.values(R_().pos).filter(x=>x.matches>=3);return L.filter(x=>S.matches.some(E=>E.motm===x.pid&&E.series===x.title)).length/L.length;})()`)>.8,'and usually won a Man of the Match in it');
ok(G(`(()=>{const R=R_(),keep=JSON.stringify(R.pos);for(const x of Object.values(R.pos))x.pid=1;delete S.posV;posRedo();posRedo();return JSON.stringify(R.pos)===keep&&S.posV===1;})()`),'older saves: every player of the series chosen again the same way, once');
// the year's awards: scored the same way (internationals only, Man of the Match and player-of-the-series awards count)
ok(G(`Object.entries(S.rk.awards).every(([y,A])=>{const sc=yearScores(S.matches.filter(E=>E.date.startsWith(y)&&E.fmt!=='LEAGUE'),y);
  return Object.entries(sc).every(([p,x])=>x.s<=sc[A.coty.pid].s);})`),'each Cricketer of the Year tops yearScores ('+G('Object.keys(S.rk.awards).join(", ")')+')');
ok(G(`Object.values(S.rk.awards).filter(A=>A.matches>=60).every(A=>S.matches.some(E=>E.motm===A.coty.pid&&E.date.startsWith(A.year)))`),'and won a Man of the Match that year');
ok(G(`(()=>{const R=R_(),y=Object.keys(R.awards)[0];R.awards[y].hof=[1];const keep=JSON.stringify(R.awards);for(const A of Object.values(R.awards))A.coty.pid=1;R.awards[y].hof=[1];
  delete S.awV;awRedo();awRedo();const ok=JSON.stringify(R.awards)===keep&&S.awV===1;delete R.awards[y].hof;return ok;})()`),'older saves: the awards given again the same way, once, the Hall of Fame class kept');
// McGrath's last match, played: the result screen and the scorecard look back
(async()=>{
let shown=false;
for(let i=0;i<12&&!shown;i++){
  const r=G(`(()=>{const fx=nextFixture();const M=buildMatch(fx);doToss(M);simMatch(M);const E=S.matches.at(-1);return{id:E.id,n:S.ms.filter(m=>m.mid===E.id&&m.cat==='Retired'&&m.pid===${mcg}).length};})()`);
  await new Promise(res=>setTimeout(res,150));
  if(r.n){const t=$('#modal-box')?.textContent||'';ok(/Retirements/.test(t)&&/GD McGrath/.test(t)&&/Looking back/.test(t),'the result screen: McGrath retires, looking back');
    ok(/Tests/.test(t)&&/ODIs/.test(t)&&/T20Is/.test(t)&&/All/.test(t),'with his Tests, ODIs and T20Is and all of them together');G('closeModal()');
    G(`openScorecard(${JSON.stringify(r.id)})`);ok(/Retirements/.test($('#modal-box').textContent),'and the scorecard');G('closeModal()');shown=true;}
  else G('closeModal()');
}
ok(shown,'McGrath\'s retirement shown after the 2007 World Cup final');
ok(G(`S.hof.retired[${mcg}]`)==='2007-04-28','on the day of the final');
// an older save: marked quietly, the same men on the same days, no notices
const before=G(`JSON.stringify(Object.entries(S.hof.retired).filter(([p,rd])=>rd<careerDate()).sort())`),n0=G(`S.ms.length`);
G(`delete S.rtTo;S.hof.retired={};S.hof.retired[${pont}]='2006-12-31';retireMigrate();retireMigrate();`);
ok(G(`JSON.stringify(Object.entries(S.hof.retired).filter(([p,rd])=>rd<careerDate()).sort())`)===before,'older saves: the same retirements, on the real days');
ok(!G(`isRetired(${pont})`),'an old "two years without a game" guess is put right (Ponting)');
ok(G(`S.ms.length`)===n0,'no notices logged late');
// the future leaves men who really retired out of its pool
G(`initFuture()`);
ok(G(`Object.entries(S.gen.players).filter(([p,g])=>g.real).every(([p])=>!realRetDate(p))`),'the future pool has nobody who really retired');
console.log(fail?`e2e66: ${fail} failing`:'e2e66 ok');process.exit(fail?1:0);
})();
