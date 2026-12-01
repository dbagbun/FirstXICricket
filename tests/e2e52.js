// e2e52: realism of the real matches.
//  - bowler quality and wickets (03-engine BOWL_EDGE): over real ODIs with the real plans, the best-rated bowlers take
//    their wickets cheapest and the part-timers dearest, as in the real figures - the workbook's own rule (Settings
//    'Workbook only') has it the other way round;
//  - batting order: a Test nightwatchman or injured opener goes back to his usual slot (battingOrder); in an ODI the
//    men who didn't bat for real (rain) go by their usual places (odiOrder);
//  - the real XIs and bowling plans are used as they were.
const {JSDOM}=require('jsdom'),fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'dist/first-xi.html','utf8');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m);}};
const w=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.confirm=()=>true;w.scrollTo=()=>{};
  w.addEventListener('error',e=>{fail++;console.log('PAGE ERROR',e.message);});}}).window;
const G=k=>w.eval(k);
w.document.querySelector('#sp-go').click();
// bowling by rating over the same real ODIs, with and without the rule
const byRating=edge=>G(`(()=>{S.settings.bowlEdge='${edge}';const by={},n={W:0,N:0};
  for(const fx of ODI_FX.filter((x,i)=>x.playable&&x.date<'2006'&&i%2===0)){const M=buildMatch(fx);doToss(M);simMatch(M);n.N++;n.W+=M.inns[0].wkts;
    for(const I of M.inns)for(const p in I.bw){const r=Math.min(5,pAttr(+p,M.date).rating),b=by[r]=by[r]||[0,0,0];b[0]+=I.bw[p].b;b[1]+=I.bw[p].r;b[2]+=I.bw[p].w;}}
  const avg=r=>by[r]?by[r][1]/Math.max(1,by[r][2]):0;return{a1:avg(1),a2:avg(2),a3:avg(3),a4:avg(4),a5:avg(5),w:n.W/n.N};})()`);
const on=byRating('on'),off=byRating('off');
ok(on.a1<on.a3&&on.a3<on.a5,'real-life: averages rise from elite to part-timer ('+[on.a1,on.a3,on.a5].map(x=>x.toFixed(1)).join(' / ')+')');
ok(on.a5>on.a1*1.4,'part-timers pay ~twice as much per wicket as the best ('+on.a5.toFixed(1)+' v '+on.a1.toFixed(1)+')');
ok(off.a1>off.a5,'workbook only: the old way round ('+off.a1.toFixed(1)+' v '+off.a5.toFixed(1)+')');
ok(on.w>6.5&&on.w<8.5,'wickets in a first innings still '+on.w.toFixed(2));
G(`S.settings.bowlEdge='on'`);
ok(G(`buildMatch(ODI_FX.find(x=>x.playable)).bowlEdge`)===true,'matches carry the setting');
// batting order: Drakes was a nightwatchman at 4 in Antigua 2003; Gayle came in at 9 at Johannesburg 2003
const ord=d=>G(`(()=>{const fx=REAL_TEST_FX.find(x=>x.date==='${d}'&&[x.a,x.b].some(t=>teamShort(t)==='WI'));const t=[fx.a,fx.b].find(t=>teamShort(t)==='WI');return buildMatch(fx).xi[t].bat.map(pName);})()`);
const a=ord('2003-05-09'),b=ord('2003-12-12');
ok(a.indexOf('VC Drakes')>=6,'Drakes no longer bats 4 (now '+(a.indexOf('VC Drakes')+1)+')');
ok(b.indexOf('CH Gayle')<=1,'Gayle opens again (now '+(b.indexOf('CH Gayle')+1)+')');
ok(G(`(()=>{const fx=REAL_T20_FX[5];return JSON.stringify(buildMatch(fx).xi[fx.a].bat)===JSON.stringify(testXI(fx.f.cid,fx.a,fx.date).bat);})()`),'a T20I keeps its real order');
// the real XIs and bowling plans
const r=G(`(()=>{let x=0,n=0,o=0,on=0;for(const fx of ODI_FX.filter((f,i)=>f.playable&&i%40===0)){const M=buildMatch(fx);for(const t of M.teams){n++;const R=WORLD.real[fx.f.cid],inn=R&&R.inn.find(i=>i[0]===t),k=inn?Math.min(11,inn[2]+2):0,X=fixtureXI(fx.f.cid,t).bat,Y=M.xi[t].bat;
    if(JSON.stringify(Y.slice(0,k))===JSON.stringify(X.slice(0,k))&&JSON.stringify([...Y].sort())===JSON.stringify([...X].sort()))x++;}
  doToss(M);simMatch(M);for(const I of M.inns){const P=M.plans[I.bowl]||[];for(const v of I.overs){const p=P[v.over-1];if(p){on++;if(v.bowler===p)o++;}}}}return[x,n,o,on];})()`);
ok(r[0]===r[1],'ODI XIs as they were, the men who batted in the real order ('+r[0]+'/'+r[1]+')');
// a side rain kept from batting: by where each usually bats (England, Port of Spain 2004, on the sheet as Anderson, Gough ...)
const eng=G(`(()=>{const fx=ODI_FX.find(x=>x.f.cid==='64889');if(!fx)return null;const M=buildMatch(fx),t=[...TEAMS.values()].find(x=>x.short==='ENG').id;return M.xi[t].bat.map(pName);})()`);
ok(!eng||(eng.indexOf('ME Trescothick')<=1&&eng.indexOf('JM Anderson')>=8),'England 2004: Trescothick opens, Anderson bats low ('+(eng||[]).slice(0,3).join(', ')+')');
ok(r[2]/r[3]>.99,'the real bowler bowls the over ('+r[2]+'/'+r[3]+')');
// associate v associate ODIs: each bowler reads a step better for the edge (AVA_EDGE_STEP), so a whole attack of
// associates isn't treated as part-timers - innings and hundreds near the real ones (207, 18 per 100 innings)
const ava=G(`(()=>{let n=0,t=0,h=0;const L=ODI_FX.filter(x=>x.playable&&!TEAMS.get(+x.a)?.full&&!TEAMS.get(+x.b)?.full);
  L.forEach((fx,i)=>{if(i%5)return;let M;try{M=buildMatch(fx);}catch(e){return;}doToss(M);simMatch(M);
    for(const I of M.inns){if(I.maxOv&&I.maxOv<40)continue;n++;t+=I.runs;for(const b of Object.values(I.bt))if(b.r>=100)h++;}});return[n,t/n,100*h/n];})()`);
ok(ava[0]>90&&ava[1]>190&&ava[1]<235,'associate v associate ODI innings '+ava[1].toFixed(0)+' (real 207; '+ava[0]+' innings)');
ok(ava[2]<26,'and '+ava[2].toFixed(1)+' hundreds per 100 innings (real 18; it was 35)');
ok(G(`(()=>{const bat=[...TEAMS.values()].find(t=>!t.full).id,bowl=[...TEAMS.values()].filter(t=>!t.full)[1].id,full=[...TEAMS.values()].find(t=>t.full).id;
  const run=(fmt,bt,bw)=>{let k=0;for(let roll=1;roll<=100;roll++){const M={fmt},I={bat:bt,bowl:bw,no:0,eng:{plan:1,B:[{rating:5}]}},C={over:3,n:2,bi:0};if(bowlEdgeCol(M,I,C,'B',roll,1)==='')k++;}return k;};
  return run('ODI',bat,bowl)<run('ODI',full,bowl)&&run('T20',bat,bowl)===run('T20',full,bowl);})()`),'the step only for associate v associate ODIs');
console.log(fail?`e2e52: ${fail} failing`:'e2e52 ok');process.exit(fail?1:0);
