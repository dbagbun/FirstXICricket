// e2e68: more milestones. Per format: double centuries, fifties, sixes, captaincy, wins as captain, Man of the Match
// awards, the double's multiples (2,000 runs and 100 wickets ...), hundreds every 5 (to 50), caps to 450, catches to 250;
// across all internationals (fmt 'ALL', 'Intl'): runs, hundreds, wickets, matches - only for men with 2+ formats.
// Older saves (S.msV < 4) pass the new ones quietly (msNthFew).
const {JSDOM}=require('jsdom'),fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'dist/first-xi.html','utf8');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m);}};
const w=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.confirm=()=>true;w.scrollTo=()=>{};
  w.addEventListener('error',e=>{fail++;console.log('PAGE ERROR',e.message);});}}).window;
const G=k=>w.eval(k),$=s=>w.document.querySelector(s);
$('#sp-go').click();
ok(G(`MS_DEFS.find(d=>d.cat==='Centuries').thr.join()`)==='1,5,10,15,20,25,30,35,40,45,50','hundreds: the first, then every 5th to 50');
ok(G(`MS_DEFS.find(d=>d.cat==='Caps').thr.at(-1)`)===450&&G(`MS_DEFS.find(d=>d.cat==='Career Catches').thr.at(-1)`)===250,'caps to 450, catches to 250');
ok(G(`MS_DEFS.find(d=>d.cat==='All-rounder').txt(3)`)==='The double: 3,000 runs and 150 wickets','the double\'s multiples');
ok(G(`MS_DEFS.find(d=>d.cat==='All-rounder').key({r:5400,bw:180})`)===3,'(the lesser of runs/1,000 and wickets/50)');
G(`for(;;){const fx=nextFixture();if(!fx||fx.date>='2009-01-01')break;simFixture(fx);}`);
const c=G(`(()=>{const c={};for(const m of S.ms)c[m.cat]=(c[m.cat]||0)+1;return c;})()`);
for(const k of['Double centuries','Fifties','Captaincy','Wins as captain','Man of the Match','International wickets','International runs'])ok(c[k]>0,k+' logged ('+(c[k]||0)+')');
ok(G(`S.ms.some(m=>m.cat==='All-rounder'&&m.thr===2)`),'2,000 runs and 100 wickets logged');
// every per-format milestone is true of the player's figures now; every international one too, and only for 2+ formats
ok(G(`S.ms.filter(m=>MS_DEFS.some(d=>d.cat===m.cat)).every(m=>{const s=S.stats[m.fmt][m.pid];return s&&MS_DEFS.find(d=>d.cat===m.cat).key(s)>=m.thr;})`),'per-format milestones match the figures');
ok(G(`S.ms.filter(m=>MS_INTL.some(d=>d.cat===m.cat)).every(m=>{const x=intlStats(m.pid);return m.fmt==='ALL'&&x.n>=2&&MS_INTL.find(d=>d.cat===m.cat).key(x)>=m.thr;})`),'international milestones: all formats together, men with 2+ formats');
ok(G(`(()=>{for(const[p,s]of Object.entries(S.stats.ODI)){const x=intlStats(+p);if(x.n>=2&&x.bw>=300&&!S.msKeys['ALL:'+p+':International wickets:300'])return false;}return true;})()`),'nobody past 300 international wickets missed');
ok(G(`S.ms.filter(m=>m.cat==='International runs'&&m.thr===10000).every(m=>m.text==='10,000 international runs'+(m.nth<=10?' - the '+ordinal(m.nth)+' player to get there':''))`),'"10,000 international runs - the 1st player to get there"');
ok(G(`new Set(S.ms.map(m=>m.fmt+m.pid+m.cat+m.thr)).size===S.ms.length`),'none twice');
// the milestones page: Intl and T20I tabs
G(`MS_F.fmt='ALL';MS_F.cat='';go('miles')`);ok($('[data-mf="ALL"]')&&/international/.test($('#view').textContent),'milestones page: Intl tab');G(`MS_F.fmt=''`);
// an older save: the new milestones already passed are marked, not logged late; the order counts them
ok(G(`(()=>{const nk=k=>/:(Double centuries|Fifties|Sixes|Captaincy|Wins as captain|Man of the Match|International [a-z]+):/.test(k);
  const ms=S.ms.length;S.ms=S.ms.filter(m=>!nk(':'+m.cat+':'));const n0=S.ms.length;for(const k of Object.keys(S.msKeys))if(nk(k))delete S.msKeys[k];
  S.msN=null;delete S.msV;msNthFew();msNthFew();
  const okK=Object.keys(S.msKeys).filter(nk).length>0,okN=S.ms.length===n0&&S.msV===4;
  const s=+Object.entries(S.stats.ODI).sort((a,b)=>b[1].c50-a[1].c50)[0][0];return okK&&okN&&ms>n0&&S.msKeys['ODI:'+s+':Fifties:25'];})()`),'older saves: marked quietly, once');
G(`for(let i=0;i<30;i++){const fx=nextFixture();if(!fx)break;simFixture(fx);}`);
ok(G(`new Set(S.ms.map(m=>m.fmt+m.pid+m.cat+m.thr)).size===S.ms.length`),'and nothing logged late after it');
console.log(fail?`e2e68: ${fail} failing`:'e2e68 ok');process.exit(fail?1:0);
