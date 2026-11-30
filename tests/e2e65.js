// e2e65: into the record book (07-records recordEntries): a match's innings, bowling, stands, team totals and wins that
// enter the format's top-ten records are logged as milestones (category 'Records') - "189* - the 3rd-highest ODI score on
// record" - shown on the result screen and the scorecard ("Into the record books"), the milestones page and profiles.
// Only once a format has REC_ENTRY_MIN matches; stands for each wicket only as a new record for that wicket.
const {JSDOM}=require('jsdom'),fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'dist/first-xi.html','utf8');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m);}};
const w=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.confirm=()=>true;w.scrollTo=()=>{};
  w.addEventListener('error',e=>{fail++;console.log('PAGE ERROR',e.message);});}}).window;
const G=k=>w.eval(k),$=s=>w.document.querySelector(s);
$('#sp-go').click();
G(`for(let i=0;i<900;i++)simFixture(nextFixture())`);
const R=G(`S.ms.filter(m=>m.cat==='Records').map(m=>({fmt:m.fmt,k:m.rec.k,pos:m.rec.pos,mid:m.mid,pid:m.pid,team:m.team,text:m.text}))`);
ok(R.length>=20,'record-book entries logged ('+R.length+')');
// not before the format has REC_ENTRY_MIN matches
ok(G(`(()=>{const R=S.ms.filter(m=>m.cat==='Records');return R.every(m=>{const i=S.matches.findIndex(E=>E.id===m.mid);return S.matches.slice(0,i+1).filter(E=>E.fmt===m.fmt).length>=REC_ENTRY_MIN;});})()`),'only once a format has '+G('REC_ENTRY_MIN')+' matches');
ok(R.every(m=>!/^p\d/.test(m.k)||m.pos===1),'stands for each wicket only as a new record for that wicket');
ok(R.every(m=>m.pos>=1&&m.pos<=10&&/on record$/.test(m.text)),'places 1-10, worded "... on record"');
// the places are right: highest individual scores against the archive as it stood
const chk=G(`(()=>{const L=S.ms.filter(m=>m.cat==='Records'&&m.rec.k==='hsi').slice(0,25);let bad=0;
  for(const m of L){const i=S.matches.findIndex(E=>E.id===m.mid),E=S.matches[i];const mine=E.inns.flatMap(I=>I.bt.filter(r=>r[0]===m.pid).map(r=>r[1]+(r[5]?0:.5)));
    const v=Math.max(...mine);let better=0;for(const F of S.matches.slice(0,i))if(F.fmt===E.fmt)for(const I of F.inns)for(const r of I.bt)if(r[1]+(r[5]?0:.5)>v)better++;
    if(better+1!==m.rec.pos&&!/joint/.test(m.text))bad++;}return[L.length,bad];})()`);
ok(chk[0]>=5&&chk[1]===0,'highest-score places match the archive ('+chk[0]+' checked, '+chk[1]+' off)');
// the running lists equal lists rebuilt from scratch
ok(G(`(()=>{const canon=f=>JSON.stringify(Object.keys(f).filter(fm=>Object.keys(f[fm]).length).sort().map(fm=>[fm,Object.keys(f[fm]).sort().map(k=>[k,f[fm][k]])]));
  const a=canon(REC_TOPS.f);REC_TOPS=null;S.matches.push({fmt:'ODI',inns:[],result:{type:'nr'},teams:[1,3],id:'x'});for(const fm of FORMATS)recTops(fm);S.matches.pop();
  const b=canon(REC_TOPS.f);REC_TOPS=null;return a===b;})()`),'running top-ten lists = lists rebuilt from the archive');
// team records: shown with the side's name
const tm=R.find(m=>!m.pid&&m.team);
ok(tm&&G(`msWho(S.ms.find(m=>m.cat==='Records'&&!m.pid))`).includes(G(`teamName(${tm&&tm.team})`)),'team records show the side ('+(tm&&tm.text)+')');
G(`go('miles')`);ok(/on record/.test($('#view').textContent),'on the milestones page');
// a match you play: the result screen and the scorecard
(async()=>{
let shown=false;
for(let i=0;i<60&&!shown;i++){
  const r=G(`(()=>{const fx=nextFixture();const M=buildMatch(fx);doToss(M);simMatch(M);const E=S.matches.at(-1);return{id:E.id,n:S.ms.filter(m=>m.mid===E.id&&m.cat==='Records').length};})()`);
  if(r.n){await new Promise(res=>setTimeout(res,150));ok(/Into the record books/.test($('#modal-box')?.textContent||''),'the result screen lists them');G('closeModal()');
    G(`openScorecard(${JSON.stringify(r.id)})`);ok(/Into the record books/.test($('#modal-box').textContent),'and the scorecard');G('closeModal()');shown=true;}
  else G('closeModal()');
}
if(!shown)console.log('(no record entry in 60 played matches - result-screen check skipped)');
console.log(fail?`e2e65: ${fail} failing`:'e2e65 ok');process.exit(fail?1:0);
})();
