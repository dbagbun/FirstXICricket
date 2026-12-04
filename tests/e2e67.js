// e2e67: records against each nation. The Records page takes a team and/or an opponent (recordsData(fmt,{team,vs})):
// only matches between them and only the side(s) facing the opponent count - the same figures the Stats lab gives
// (queryStats with team/opp); Team results for one side list its record against each nation and add up to its whole
// record. The player profile has "Against each side" (playerVsRows) per format, adding up to his career.
const {JSDOM}=require('jsdom'),fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'dist/first-xi.html','utf8');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m);}};
const w=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.confirm=()=>true;w.scrollTo=()=>{};
  w.addEventListener('error',e=>{fail++;console.log('PAGE ERROR',e.message);});}}).window;
const G=k=>w.eval(k),$=s=>w.document.querySelector(s);
$('#sp-go').click();
G(`for(;;){const fx=nextFixture();if(!fx||fx.date>='2006-01-01')break;simFixture(fx);}`);
const id=s=>G(`[...TEAMS.values()].find(t=>t.short===${JSON.stringify(s)}).id`);
const AUS=id('AUS'),ENG=id('ENG'),IND=id('IND');
// unfiltered records are the career tables as before
ok(G(`JSON.stringify(recordsData('ODI').runs.map(r=>[r.pid,r.v]))`)===G(`JSON.stringify(Object.entries(S.stats.ODI).sort((a,b)=>b[1].r-a[1].r).slice(0,10).map(([p,s])=>[+p,s.r]))`),'no filter: most runs = the career table');
// Australia against England: the same as the Stats lab's figures
const q=G(`(()=>{const Q=queryStats({fmt:'ODI',team:${AUS},opp:${ENG}}),D=recordsData('ODI',{team:${AUS},vs:${ENG}});
  return{runs:JSON.stringify(D.runs.map(r=>[r.pid,r.v])),qr:JSON.stringify(Q.bat.slice(0,10).map(x=>[x.pid,x.r])),
    wk:D.wkts[0]&&[D.wkts[0].pid,D.wkts[0].v],qw:Q.bowl[0]&&[Q.bowl[0].pid,Q.bowl[0].bw],
    hs:D.hs[0]&&D.hs[0].v,qhs:Math.max(...Q.bat.map(x=>x.hs+(x.hsNo?.5:0))),
    teams:D.runs.every(r=>S.stats.ODI[r.pid].teams.includes(${AUS})),tots:D.tot.every(r=>r.team==='AUS'&&r.vs==='ENG'),
    wins:D.winr.concat(D.winw).every(r=>r.label===teamName(${AUS})&&r.vs==='ENG'),wl:D.teamwl}; })()`);
ok(q.runs===q.qr,'AUS v ENG most runs = Stats lab ('+q.runs.slice(0,60)+')');
ok(JSON.stringify(q.wk)===JSON.stringify(q.qw),'and most wickets ('+q.wk+')');
ok(q.hs===q.qhs,'and the highest score ('+q.hs+')');
ok(q.teams&&q.tots&&q.wins,'only Australians, Australian totals against England, Australian wins');
const h2h=G(`S.matches.filter(E=>E.fmt==='ODI'&&E.teams.includes(${AUS})&&E.teams.includes(${ENG}))`);
ok(q.wl.length===1&&q.wl[0].T.p===h2h.length&&q.wl[0].T.w===h2h.filter(E=>E.result.winner===AUS).length,'head to head: '+q.wl[0].T.w+' wins in '+h2h.length);
// one side against everyone: Team results by opponent, adding up to its whole record
const one=G(`(()=>{const D=recordsData('ODI',{team:${IND}}),T=S.teams.ODI[${IND}];const s=k=>D.teamwl.reduce((a,x)=>a+x.T[k],0);
  return{rows:D.teamwl.length,vs:D.teamwl.every(x=>x.team===${IND}&&x.vs&&x.vs!==${IND}),p:s('p')===T.p,w:s('w')===T.w,l:s('l')===T.l};})()`);
ok(one.rows>3&&one.vs&&one.p&&one.w&&one.l,'India against each side adds up to India\'s record ('+one.rows+' opponents)');
// everyone against one side
ok(G(`(()=>{const D=recordsData('ODI',{vs:${AUS}});return D.runs.every(r=>!S.stats.ODI[r.pid].teams.every(t=>t===${AUS}))&&D.tot.every(r=>r.vs==='AUS')&&D.teamwl.every(x=>x.team!==${AUS});})()`),'every side against Australia');
ok(G(`recMin('ODI',{vs:${AUS}}).inn<REC_MIN.ODI.inn&&recMin('ODI',{}).inn===REC_MIN.ODI.inn`),'lower qualification against one side');
// the page
G(`REC_F.fmt='ODI';REC_F.grp='Batting';REC_F.team='${AUS}';REC_F.vs='${ENG}';go('records')`);
ok($('#rec-team')&&$('#rec-vs')&&/against England/.test($('#view').textContent),'Records page: the filters and what they show');
G(`REC_F.grp='Team';REC_F.vs='';go('records')`);
ok(/Matches/.test($('#view').textContent)&&$('#view').querySelectorAll('table tr').length>3,'Team results for Australia by opponent');
$('#rec-clr').click();ok(!G('+REC_F.team')&&!$('#rec-clr'),'All matches clears them');
// a player against each side, adding up to his career
const pid=G(`+Object.entries(S.stats.ODI).sort((a,b)=>b[1].r-a[1].r)[0][0]`);
ok(G(`(()=>{const L=playerVsRows(${pid},'ODI'),s=S.stats.ODI[${pid}];const t=k=>L.reduce((a,x)=>a+x[k],0);
  return t('m')===s.m&&t('r')===s.r&&t('bw')===s.bw&&t('c100')===s.c100&&Math.max(...L.map(x=>x.hs))===s.hs;})()`),'"Against each side" adds up to the career');
G(`openPlayer(${pid})`);ok(/Against each side/.test($('#modal-box').textContent),'on the profile');
const tb=G(`FORMATS.filter(f=>S.stats[f][${pid}]).length`);
if(tb>1){$('[data-pvf="TEST"]').click();ok($('#pv-box').open&&$('[data-pvf="TEST"]').classList.contains('on'),'format switch');}
G('closeModal()');
console.log(fail?`e2e67: ${fail} failing`:'e2e67 ok');process.exit(fail?1:0);
