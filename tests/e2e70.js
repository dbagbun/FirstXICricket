// e2e70: No.1 reigns. At each weekly rankings release (07b rankRelease -> oneTick) the No.1 team, batter, bowler and
// all-rounder of each format is kept as reigns [id, from, to] (R.one); player cards list every reign with its start
// and finish (oneProfileHTML), the Rankings page has a No.1s tab (oneHTML), and older saves replay theirs (oneMigrate).
const {JSDOM}=require('jsdom'),fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'dist/first-xi.html','utf8');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m);}};
const w=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.confirm=()=>true;w.scrollTo=()=>{};
  w.addEventListener('error',e=>{fail++;console.log('PAGE ERROR',e.message);});}}).window;
const G=k=>w.eval(k),$=s=>w.document.querySelector(s);
$('#sp-go').click();
ok(G(`JSON.stringify(S.rk.one)`)==='{}','a new career starts with none');
G(`for(;;){const fx=nextFixture();if(!fx||fx.date>='2006-07-01')break;simFixture(fx);}`);
const keys=G(`Object.keys(S.rk.one).sort().join()`);
ok(/ODI:bat/.test(keys)&&/ODI:team/.test(keys)&&/TEST:bowl/.test(keys)&&/ODI:ar/.test(keys),'lists for each format and kind ('+keys+')');
// each reign ends when the next starts; only the last is open; it is the No.1 at the latest release
ok(G(`Object.values(S.rk.one).every(L=>L.every((x,i)=>i===L.length-1?x[2]===null:x[2]===L[i+1][1]&&x[0]!==L[i+1][0]&&x[1]<x[2]))`),'reigns chain: each ends the week the next begins');
ok(G(`(()=>{const P=S.rk.wk.prev;return Object.entries(S.rk.one).every(([k,L])=>{const[f,kind]=k.split(':');return !P[f]||!P[f][kind]||!P[f][kind].length||L.at(-1)[0]===P[f][kind][0];});})()`),'the open reign is the No.1 at the last release');
ok(G(`S.rk.one['ODI:bat'].length>1`),'the ODI No.1 batter changed hands ('+G(`S.rk.one['ODI:bat'].length`)+' reigns)');
// the player card
const pid=G(`(()=>{const L=S.rk.one['ODI:bat'];return L[0][0];})()`);
G(`openPlayer(${pid})`);
const card=$('#modal-box')&&$('#modal-box').textContent||'';
const first=G(`oneReigns(${pid}).find(x=>x.fmt==='ODI'&&x.kind==='bat')`);
ok(/No\.1 ODI batter: /.test(card),'the player card lists his No.1 reigns');
ok(card.includes(G(`fmtDate('${first.from}')`))&&(first.to?card.includes(G(`fmtDate('${first.to}')`)):/– now/.test(card)),'with the start and finish');
ok(G(`oneLine({fmt:'ODI',kind:'bat',from:'2004-01-07',to:'2004-03-03',weeks:8})`)==='ODI batter: 7 Jan 2004 – 3 Mar 2004 (8 weeks)','the wording');
G(`closeModal()`);
// a team's reigns
ok(G(`oneReigns(S.rk.one['ODI:team'][0][0],true).length>0&&oneReigns(S.rk.one['ODI:team'][0][0]).every(x=>x.kind!=='team')`),'team reigns kept apart from players');
// Rankings -> No.1s
G(`RK_F.tab='one';RK_F.fmt='ODI';go('rank')`);
ok($('[data-rkt="one"]')&&$('.one-list')&&/Most weeks at No\.1/.test($('#view').textContent),'Rankings page: No.1s tab');
ok(w.document.querySelectorAll('.one-list').length===4,'teams, batting, bowling and all-rounders');
G(`RK_F.tab='teams'`);
// an older save: rebuilt from its matches, the same as kept live
const live=G(`JSON.stringify(S.rk.one)`);
G(`delete S.rk.one;oneMigrate()`);
ok(G(`JSON.stringify(S.rk.one)`)===live,'an older save replays the same reigns');
G(`S.rk.one={'ODI:bat':[[1,'2004-01-07',null]]};oneMigrate()`);ok(G(`S.rk.one['ODI:bat'].length`)===1,'only once');
console.log(fail?fail+' failures':'e2e70 ok');process.exit(fail?1:0);
