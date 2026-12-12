// e2e71: team page (12t openTeam): any team name (tlabel, .tlink[data-team]) opens it - rankings now, record by
// format, the side's No.1 reigns with start and finish (07b oneReigns(t,true)), its players' No.1 reigns
// (teamNo1Players), recent results and a jump to its records against each nation.
const {JSDOM}=require('jsdom'),fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'dist/first-xi.html','utf8');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m);}};
const w=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){w.confirm=()=>true;w.scrollTo=()=>{};
  w.addEventListener('error',e=>{fail++;console.log('PAGE ERROR',e.message);});}}).window;
const G=k=>w.eval(k),$=s=>w.document.querySelector(s);
$('#sp-go').click();
G(`for(;;){const fx=nextFixture();if(!fx||fx.date>='2006-07-01')break;simFixture(fx);}`);
// the side that has been No.1 in ODIs longest
const t=G(`(()=>{const m=new Map();for(const x of S.rk.one['ODI:team'])m.set(x[0],(m.get(x[0])||0)+oneWeeks(x));return[...m].sort((a,b)=>b[1]-a[1])[0][0];})()`);
// open it from the Rankings table
G(`RK_F.tab='teams';RK_F.fmt='ODI';go('rank')`);
const lab=$(`#view .tlink[data-team="${t}"]`);ok(lab,'team names are links on the Rankings page');
lab&&lab.click();
const box=$('#modal-box'),txt=box?box.textContent:'';
ok(txt.includes(G(`teamName(${t})`))&&/Rankings now/.test(txt)&&/Record/.test(txt),'the team page opens with its rankings and record');
const reigns=G(`oneReigns(${t},true)`);
ok(reigns.length>0&&/No\.1 ODI team: /.test(txt),'its No.1 reigns');
ok(reigns.every(x=>txt.includes(G(`fmtDate('${x.from}')`))&&(x.to?txt.includes(G(`fmtDate('${x.to}')`)):true)),'each with its start and finish');
const P=G(`teamNo1Players(${t})`);
ok(P.every(a=>G(`(S.stats['${a.fmt}'][${a.pid}]||{teams:[]}).teams.includes(${t})`)),'its No.1 players all played for it in that format');
ok(!P.length||/Their No\.1 players/.test(txt),'shown when there are some ('+P.length+')');
ok(box.querySelectorAll('[data-mid]').length>0,'recent results');
// the record row adds up
ok(G(`(()=>{const x=S.teams.ODI[${t}];return x.p===x.w+x.l+x.t+x.d+x.nr;})()`),'record adds up');
// to the records against each nation
$('#tp-rec').click();
ok(G(`VIEW`)==='records'&&G(`+REC_F.team`)===t&&/ v /.test($('#view').textContent),'records against each nation');
G(`REC_F.team='';REC_F.vs=''`);
// a side never No.1, by keyboard from another screen
const never=G(`[...TEAMS.keys()].find(id=>S.teams.ODI[id]&&!oneReigns(id,true).length)`);
G(`openTeam(${never})`);ok(/Never No\.1/.test($('#modal-box').textContent),'a side never at No.1 says so');
G(`closeModal();RK_F.tab='one';go('rank')`);const l2=$('#view .one-list .tlink');ok(l2,'No.1s tab: team names link too');
l2&&l2.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));ok(!$('#modal').classList.contains('hidden'),'Enter opens it');
console.log(fail?fail+' failures':'e2e71 ok');process.exit(fail?1:0);
