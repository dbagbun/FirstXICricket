// e2e69: ODI slog overs. In the last ten overs (scaled for a shortened innings) a side no more than 6 down draws its
// card from the designed T20 ladder (03-engine slogOn/slogShift/overCard); not Tests or T20s, not associate v associate,
// not with Settings -> ODI death overs 'Workbook only'. Test nations' big totals come back (300+ first innings).
const {JSDOM}=require('jsdom'),fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'dist/first-xi.html','utf8');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m);}};
const w=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.confirm=()=>true;w.scrollTo=()=>{};
  w.addEventListener('error',e=>{fail++;console.log('PAGE ERROR',e.message);});}}).window;
const G=k=>w.eval(k),$=s=>w.document.querySelector(s);
$('#sp-go').click();w.onMatchDone=()=>{};
ok(G(`S.settings.odiSlog`)==='on','on by default');
// the rules, on a made-up innings
const T=G(`(()=>{const full=WORLD.teams.filter(t=>t.full).map(t=>t.id),as=WORLD.teams.filter(t=>!t.full).map(t=>t.id);
  const M={fmt:'ODI'},I={bat:full[0],bowl:full[1],wkts:3,maxOv:50,no:1,runs:200,target:0};const r={};
  r.d40=slogOn(M,I,40);r.d41=slogOn(M,I,41);r.d50=slogOn(M,I,50);
  I.wkts=6;r.w6=slogOn(M,I,45);I.wkts=7;r.w7=slogOn(M,I,45);I.wkts=3;
  I.maxOv=20;r.s16=slogOn(M,I,16);r.s17=slogOn(M,I,17);I.maxOv=50;
  r.test=slogOn({fmt:'TEST'},I,45);r.t20=slogOn({fmt:'T20'},I,18);r.off=slogOn({fmt:'ODI',odiSlog:false},I,45);
  r.ava=slogOn(M,{...I,bat:as[0],bowl:as[1]},45);r.fva=slogOn(M,{...I,bat:as[0],bowl:full[0]},45);
  r.sh0=slogShift(M,{...I,wkts:1},41);r.sh1=slogShift(M,{...I,wkts:4},41);r.sh2=slogShift(M,{...I,wkts:6},41);r.sh3=slogShift(M,{...I,wkts:6},47);
  r.ch=slogShift(M,{...I,no:2,runs:200,target:300,wkts:5},45);r.ch2=slogShift(M,{...I,no:2,runs:280,target:300,wkts:5},45);
  return r;})()`);
ok(!T.d40&&T.d41&&T.d50,'the last ten overs');
ok(T.w6&&!T.w7,'six down at most');
ok(!T.s16&&T.s17,'a 20-over innings: the last four');
ok(!T.test&&!T.t20&&!T.off,'not Tests, T20s or with the setting off');
ok(!T.ava&&T.fva,'not associate v associate; associate v Test nation yes');
ok(T.sh0===1&&T.sh1===1&&T.sh2===0&&T.sh3===1,'shift by wickets down and the last five overs ('+[T.sh0,T.sh1,T.sh2,T.sh3]+')');
ok(T.ch===2&&T.ch2===-1,'chasing: by the rate needed ('+T.ch+','+T.ch2+')');
// real fixtures between Test nations: T-cards only in the death overs, six down at most at the start of the over
const sim=off=>G(`(()=>{S.settings.odiSlog='${off?'off':'on'}';const full=new Set(WORLD.teams.filter(t=>t.full).map(t=>t.id));
  let n=0,t300=0,tc=0,bad=0,inn=0;const fx=allFixtures().filter(f=>f.fmt==='ODI'&&f.f&&full.has(f.a)&&full.has(f.b)&&f.date<'2012');
  for(let i=0;i<fx.length&&n<160;i+=3){const M=buildMatch(fx[i]);M.sim=true;doToss(M);simMatch(M);n++;
    for(const I of M.inns){inn++;let wk=0;for(const o of I.overs){const t=/^T[0-9]/.test(o.card);if(t){tc++;if(o.over<=I.maxOv-10*I.maxOv/50||wk>6)bad++;}wk+=o.w;}}
    const I=M.inns[0];if(I&&I.maxOv===50&&I.runs>=300)t300++;}
  return {n,t300,tc,bad};})()`);
const on=sim(false),of=sim(true);
ok(on.tc>0&&on.bad===0,'slog cards only in the death overs with six down at most ('+on.tc+' overs, '+on.bad+' wrong, '+on.n+' matches)');
ok(of.tc===0,'Workbook only: no T-cards');
ok(on.t300>of.t300&&on.t300>=8,'Test nations reach 300 more often ('+of.t300+' -> '+on.t300+' of 160)');
G(`S.settings.odiSlog='on'`);
// a Test has none
ok(G(`(()=>{const fx=allFixtures().find(f=>f.fmt==='TEST'&&f.f);const M=buildMatch(fx);M.sim=true;doToss(M);simMatch(M);return M.inns.every(I=>I.overs.every(o=>!/^T[0-9]/.test(o.card)));})()`),'Tests: no slog cards');
// the setting reaches the match and a live one
ok(G(`(()=>{S.settings.odiSlog='off';const fx=allFixtures().find(f=>f.fmt==='ODI'&&f.f);const M=buildMatch(fx);const a=M.odiSlog;S.settings.odiSlog='on';return a===false&&buildMatch(fx).odiSlog===true;})()`),'buildMatch reads the setting');
G(`go('settings')`);ok([...w.document.querySelectorAll('#view .spread')].some(e=>/ODI death overs/.test(e.textContent)),'Settings row');
console.log(fail?fail+' failures':'e2e69 ok');process.exit(fail?1:0);
