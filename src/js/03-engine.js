// ═══ MATCH ENGINE — run-rate cards, one roll per over, wicket colours (the First XI rules) ═══
// Each over: pick a run-rate card (weights from the bowler's rating, shifted by the match situation),
// roll 1-100 once, and read balls 1-6 off that row. A wide or no-ball is re-bowled off a fresh roll
// (column 1 of the new row). A wicket only counts if its colour can get that batter out: a BLUE batter
// falls only to BLUE, GREEN to BLUE/GREEN, RED to anything; otherwise the ball is a dot.
// Batting colours (batColour): the classic rule is by position (1-6 BLUE, 7-9 GREEN, 10-11 RED). With player
// colours, a colour you set (workbook BatGroup or the player card) applies exactly; a derived colour is lifted
// at most one step by his position (a promoted all-rounder keeps the top-order BLUE; a No.11 sent in to open is
// GREEN, not BLUE), except an associate's second letter against a Test nation ('BG', 'GR').
const RR_CODES=['3','4A','4B','5','6','7'];
// T20 has its own ladder of six designed cards, RR_T6 (6 an over) to RR_T12 (12 an over, the death card with
// the most BLUE wickets), made by tools/design_t20_cards.py in the workbook's token language and calibrated to
// real T20 ball mixes. The old PROVISIONAL ladder (ODI cards plus RR_8 from RR_6 and RR_9 from RR_7, a fixed
// pattern of dots/1s/2s/4s upgraded) stays as a setting and as the fallback if the data has no T cards.
const T20_DESIGN=['T6','T7','T8','T9','T10','T12'],T20_OLD=['4B','5','6','8','9','7'];
const HAS_T20_DESIGN=T20_DESIGN.every(c=>WORLD.cards[c]);
const t20Designed=M=>HAS_T20_DESIGN&&M.t20cards!=='provisional';
function deriveCard(base,R){
  return base.map((row,i)=>row.map((t,j)=>{
    if(!/^\d+$/.test(t))return t;
    const n=+t,h=((i+1)*31+(j+1)*17)%100,h2=((i+1)*7+(j+1)*53)%100;
    if(n===0&&h<R.dot)return h2<R.dot4?'4':'1';
    if(n===1&&h<R.one)return h2<R.one6?'4':'2';
    if(n===2&&h<R.two)return'4';
    if(n===4&&h<R.four)return'6';
    return t;
  }));
}
if(!WORLD.cards['8'])WORLD.cards['8']=deriveCard(WORLD.cards['6'],{dot:30,dot4:15,one:35,one6:20,two:30,four:30});
if(!WORLD.cards['9'])WORLD.cards['9']=deriveCard(WORLD.cards['7'],{dot:40,dot4:25,one:45,one6:30,two:45,four:40});
const cardCodes=M=>M.fmt!=='T20'?RR_CODES:t20Designed(M)?T20_DESIGN:T20_OLD;
const weightKey=M=>M.fmt==='T20'&&t20Designed(M)?'T20D':M.fmt;
const CARD_WEIGHTS={
  ODI:{1:[35,30,20,10,4,1],2:[15,30,30,15,8,2],3:[5,15,30,30,15,5],4:[2,8,15,30,30,15],5:[1,4,10,20,35,30]},
  // Tests: RR_3 carries most overs and RR_7 is the wicket card: ~3.4 an over, ~34 a wicket (tests/engine-stats.js).
  TEST:{1:[84,5,4,2,0,5],2:[80,7,6,3,0,4],3:[76,9,8,3,1,3],4:[70,12,10,4,2,2],5:[62,15,13,6,2,2]},
  // T20D over the designed ladder (RR_T6 ... RR_T12); T20 over the provisional one (RR_4B, 5, 6, 8, 9, 7). Tuned with tests/engine-stats.js
  T20D:{1:[40,30,18,8,3,1],2:[30,30,22,12,5,1],3:[22,28,26,15,7,2],4:[14,22,28,22,10,4],5:[8,16,26,28,15,7]},
  T20:{1:[10,20,25,20,20,5],2:[5,15,25,25,25,5],3:[2,8,20,30,32,8],4:[1,4,15,30,38,12],5:[0,2,8,25,45,20]},
};
// Test pitches wear: from day 4, points move from RR_3 to RR_7 (double for spinners).
const TEST_WEAR={4:2,5:4};
// ...and the last innings carries scoreboard pressure: extra points onto RR_7 by innings number.
const TEST_INN_PRESSURE={3:1,4:4};
// Pitch (Tests): points moved between RR_3 and RR_7 for everyone / pace / spin, and a wear multiplier.
const PITCHES={
  flat:{name:'Flat deck',all:-3,P:0,S:0,wear:1,desc:'A road. Bat first and bat big.'},
  normal:{name:'Good pitch',all:0,P:0,S:0,wear:1,desc:'Something for everyone.'},
  green:{name:'Green top',all:0,P:3,S:-1,wear:.5,desc:'Grass on it - the seamers will be licking their lips.'},
  turner:{name:'Turner',all:0,P:-1,S:3,wear:1.5,desc:'Dry and cracked. It will spin, and more as it wears.'},
};
const PITCH_ODDS={asia:{flat:.4,normal:.3,turner:.25,green:.05},eng:{green:.35,normal:.45,flat:.2},
  aus:{normal:.5,flat:.25,green:.25},wi:{flat:.35,normal:.45,green:.1,turner:.1}};
const PITCH_REGION={3:'asia',6:'asia',7:'asia',11:'asia',4:'eng',9:'eng',1:'aus',5:'aus',8:'wi',10:'wi'};
function rollPitch(home){
  const o=PITCH_ODDS[PITCH_REGION[home]]||PITCH_ODDS.wi;let r=rnd();
  for(const k in o){r-=o[k];if(r<0)return k;}
  return'normal';
}
const TEST_OVERS=450,TEST_CHANGEOVER=2,FOLLOW_ON=200,NEW_BALL=80;
const LIMITED=M=>M.fmt!=='TEST';
const perBowler=M=>Math.max(1,Math.round(M.maxOv/5));   // 10 overs a bowler in an ODI, 4 in a T20

// ---------- rain & the Duckworth-Lewis method (limited overs) ----------
// Resources (% of a full 50-over innings) with u overs left and w wickets down: R = F(w)(1 - e^(-b u / F(w))),
// b fitted to the published D/L table (10/20/30/40 overs, no wicket down: 32.1/56.6/75.1/89.3%) and F(w) solved so
// the 50-over row matches the table. Revised target = S x R2/R1 (or S + G50 x (R2-R1) when the side batting second has more).
const DL_B=.028,DL_G50=245,DL_ROW50=[100,93.4,85.1,74.9,62.7,49,34.9,22,11.9,4.7];
function dlR0(u,F){return 100*F*(1-Math.exp(-DL_B*u/F))/(1-Math.exp(-DL_B*50));}
const DL_F=DL_ROW50.map(t=>{let lo=.001,hi=1;for(let i=0;i<60;i++){const m=(lo+hi)/2;if(dlR0(50,m)<t)lo=m;else hi=m;}return(lo+hi)/2;});
function dlRes(u,w){return w>=10||u<=0?0:dlR0(Math.min(50,u),DL_F[w]);}
function dlTarget(M,S){
  const R1=M.dl.r1,R2=M.dl.r2,G=DL_G50*M.maxOv/50;
  return Math.floor(R2<R1?S*R2/R1:S+G*(R2-R1)/100)+1;
}
const RAIN_P={eng:.2,asia:.1,aus:.08,wi:.12};
function rollRain(M){
  if(!LIMITED(M)||M.noWeather)return;
  if(rnd()>=(RAIN_P[PITCH_REGION[M.home]]??.1))return;
  const mx=M.maxOv;
  M.rainAt={inn:rnd()<.5?1:2,over:rndInt(Math.round(mx*.2),Math.round(mx*.9)),lost:rndInt(Math.max(1,Math.round(mx*.08)),Math.round(mx*.65))};
}
// Rain arrives at the end of an over: overs are cut, D/L sets (or resets) the target, or the match is abandoned.
function applyRain(M,I){
  M.rainDone=true;
  const done=I.lb/6,L=M.rainAt.lost,newMax=Math.max(Math.ceil(done),I.maxOv-L),minOv=M.maxOv>=50?20:5;
  M.dl=M.dl||{r1:dlRes(M.maxOv,0),r2:null,max2:null};
  const lostRes=dlRes(I.maxOv-done,I.wkts)-dlRes(newMax-done,I.wkts);
  fire(M,null,{t:'rainlo',lost:I.maxOv-newMax,inn:I.no,overs:newMax});
  if(I.no===1){
    M.dl.r1-=lostRes;M.dl.max2=newMax;I.maxOv=newMax;
    if(newMax<minOv){M.abandoned=true;closeInnings(M,I,'rain');return;}
    if(I.lb>=newMax*6)closeInnings(M,I,'rain');
  }else{
    if(M.dl.r2==null)M.dl.r2=dlRes(I.maxOv,0);
    M.dl.r2-=lostRes;I.maxOv=newMax;
    if(newMax<minOv){M.abandoned=true;closeInnings(M,I,'rain');return;}
    I.target=dlTarget(M,M.inns[0].runs);M.dl.target=I.target;
    fire(M,null,{t:'dl',target:I.target,overs:newMax});
    const end=checkInningsEnd(M,I);if(end)closeInnings(M,I,end);else if(I.lb>=newMax*6)closeInnings(M,I,'rain');
  }
}

// ---------- super over (a knockout tie): one over each, two wickets, then boundary count after three ----------
function superOver(M){
  const rounds=[];let winner=0;
  const order=[M.inns[1].bat,M.inns[0].bat];
  for(let k=0;k<3&&!winner;k++){
    const r=order.map(bat=>soInnings(M,bat));rounds.push(r);
    if(r[0].runs!==r[1].runs)winner=r[0].runs>r[1].runs?order[0]:order[1];
  }
  let byBoundaries=false;
  if(!winner){
    const bnd=t=>sum(M.inns.filter(I=>I.bat===t).flatMap(I=>Object.values(I.bt)).map(b=>b.f4+b.f6));
    const[a,b]=order.map(bnd);winner=a>=b?order[0]:order[1];byBoundaries=true;
  }
  M.superOver={rounds,winner,byBoundaries};
  return winner;
}
function soInnings(M,bat){
  const bowl=otherTeam(M,bat),x=M.xi[bat];
  const I0=M.inns.find(i=>i.bat===bat);
  const batters=Object.entries(I0.bt).sort((a,b)=>b[1].r-a[1].r).map(e=>+e[0]).slice(0,3);
  const Ib=M.inns.find(i=>i.bowl===bowl),bw=Ib.eng.B.slice().sort((a,b)=>a.rating-b.rating)[0];
  const card=pickCard(applyShift(baseWeights(weightKey(M),bw.rating),2),cardCodes(M));
  let roll=roll100(),col=1,legal=0,runs=0,wk=0,st=0,ns=1;const balls=[];
  while(legal<6&&wk<2){
    const r=col<=6?roll:roll100(),c=col<=6?col:1;col++;
    const t=parseToken(WORLD.cards[card][r-1][c-1]);
    const pid=batters[st],pos=x.bat.indexOf(pid)+1;
    if(t.w&&!wicketCounts(batColour(M,pid,pos,bowl),t.color))Object.assign(t,{w:false,bat:0,ex:0,exType:''});
    runs+=t.bat+t.ex;balls.push(t.w?'W':t.exType?t.exType:String(t.bat));
    if(t.exType==='wd'||t.exType==='nb'){roll=roll100();col=1;continue;}
    legal++;
    if(t.w){wk++;st=2;}else if((t.bat+t.ex)%2)[st,ns]=[ns,st];
  }
  return{bat,runs,wkts:wk,balls,bowler:bw.pid,card};
}

function baseWeights(fmt,rating){return CARD_WEIGHTS[fmt][clamp(rating|0||3,1,5)].slice();}
// Port of ApplyShift: slide the weights right (faster cards) or left; what falls off is lost and the
// remainder is topped up at the end that gained.
function applyShift(W,shift){
  if(!shift)return W;
  const t=W.map((_,i)=>{const s=i-shift;return s>=0&&s<6?W[s]:0;});
  const tot=sum(t);
  if(tot===0)return[16,16,16,16,16,20];
  if(tot!==100){if(shift>0)t[5]+=100-tot;else t[0]+=100-tot;}
  return t;
}
// Test tactics: a new ball helps the seamers (NEWBALL_PTS for its first NEWBALL_OVERS overs), an old one (60+ overs)
// the spinners, and bowlers are fresh at the start of a day (DAYSTART_PTS for the first overs) - which is why a
// side sends in a nightwatchman late in the day.
const NEWBALL_PTS=2,NEWBALL_OVERS=10,OLDBALL_PTS=1,DAYSTART_PTS=2,DAYSTART_OVERS=3;
function tacticPts(M,b){
  const I=curInn(M),over=Math.floor(I.lb/6)+1,age=over-(I.eng?I.eng.newBallAt:1),clk=testClock(M)%90;
  let w=0;
  if(b.style!=='S'&&age<NEWBALL_OVERS)w+=NEWBALL_PTS;
  if(b.style==='S'&&age>=60)w+=OLDBALL_PTS;
  if(testClock(M)>1&&clk<DAYSTART_OVERS)w+=DAYSTART_PTS;
  return w;
}
// ODI tempo, as points moved onto RR_5 / RR_6 (the cards where set batters score freely - RR_7 is the wicket card):
// the powerplay (fielding restrictions), wickets in hand in the back half, and the era (two new balls from 2011,
// bigger hitting from 2015). Points come off the slowest cards first.
const ODI_PP=[10,20],ODI_ACCEL=[[3,20,26],[5,10,20]],ODI_ERA=[['2000-01-01',8],['2011-01-01',14],['2015-01-01',20]];
function movePts(W,to,n){for(let i=0;i<to&&n>0;i++){const m=Math.min(W[i],n);W[i]-=m;W[to]+=m;n-=m;}return W;}
function odiTempo(M,W){
  if(M.fmt!=='ODI')return W;
  const I=curInn(M),over=Math.floor(I.lb/6)+1,k=I.maxOv/50,left=I.maxOv-over+1;
  if(over<=ODI_PP[0]*k)movePts(W,4,ODI_PP[1]);
  for(const[w,o,n]of ODI_ACCEL)if(I.wkts<=w&&left<=o*k){movePts(W,4,n>>1);movePts(W,3,n-(n>>1));break;}
  let era=0;for(const[d,n]of ODI_ERA)if(M.date>=d)era=n;
  if(era)movePts(W,4,era);
  return W;
}
// Slog overs (ODIs): the workbook's ODI cards top out at ~6.25 an over (RR_7), but a real side with wickets in hand
// scores ~8.5 an over in the last ten (ODIs 2002-26 between Test nations: 94 in the last 10 with 0-2 down at 40, 84
// with 3-4, 72 with 5-6; on the ODI cards alone the game made ~62/59/51 and only 3% of first innings reached 300 v a
// real 17-26%). So in the last SLOG.ov overs (scaled for a shortened innings) a side no more than 6 down draws its card
// from the designed T20 ladder (T6-T12) on the bowler's T20D weights, shifted by wickets down (SLOG.wk), the last
// SLOG.last overs (+1) and, chasing, the rate needed. Measured: last ten 92/82/62, first-innings 300+ 23% (real 26%).
// Associate v associate games keep the ODI cards: their first 40 overs already run ~25 runs hot (real 300+ 9.9%, the
// game 10% without the slog, 16% with it). CARD_WEIGHTS and the ODI cards are untouched. Settings -> ODI death overs
// 'Workbook only' (M.odiSlog false) turns it off.
const SLOG={ov:10,wk:[[2,1],[4,1],[6,0]],last:5};
const isAvA=(M,I)=>M.fmt==='ODI'&&!TEAMS.get(+I.bowl)?.full&&!TEAMS.get(+I.bat)?.full;
function slogOn(M,I,over){
  if(M.fmt!=='ODI'||M.odiSlog===false||!HAS_T20_DESIGN||I.wkts>SLOG.wk[SLOG.wk.length-1][0]||isAvA(M,I))return false;
  return I.maxOv-over+1<=SLOG.ov*I.maxOv/50;
}
function slogShift(M,I,over){
  const left=I.maxOv-over+1;let s=SLOG.wk.find(([w])=>I.wkts<=w)[1];
  if(left<=SLOG.last*I.maxOv/50)s+=1;
  if(I.no===2&&I.target>0){const need=I.target-I.runs,rrr=need/Math.max(1,left);s+=rrr>12?2:rrr>9.5?1:rrr<6?-1:0;}
  return s;
}
// The card for a new over: the format's own ladder, or the slog ladder in an ODI's death overs.
function overCard(M,I,over,b){
  const me=typeof meShift==='function'?meShift(M,I,b.pid):0;
  if(slogOn(M,I,over))return pickCard(applyShift(baseWeights('T20D',b.rating),clamp(slogShift(M,I,over)+me,-2,3)),T20_DESIGN);
  return pickCard(applyShift(wearWeights(M,b,baseWeights(weightKey(M),b.rating)),clamp(situationShift(M,I,over)+me,-2,3)),cardCodes(M));
}
function wearWeights(M,b,W){
  if(M.fmt==='ODI')return odiTempo(M,W);
  if(M.fmt!=='TEST')return W;
  const P=PITCHES[M.pitch]||PITCHES.normal;
  const w=Math.round((TEST_WEAR[testDay(M)]||0)*(b.style==='S'?2:1)*P.wear)+P.all+(P[b.style]||0)+(TEST_INN_PRESSURE[curInn(M).no]||0)+tacticPts(M,b);
  const m=w>=0?Math.min(w,W[0]):-Math.min(-w,W[5]);
  W[0]-=m;W[5]+=m;return W;
}
function pickCard(W,codes=RR_CODES){
  const r=roll100();let c=0;
  for(let i=0;i<6;i++){c+=W[i];if(r<=c)return codes[i];}
  return codes[0];
}
function parseToken(tok){
  let t=String(tok||'0').toUpperCase().trim();
  if(t===''||t==='.')t='0';
  const o={bat:0,ex:0,exType:'',w:false,color:'',how:''};
  if(/^\d+$/.test(t)){o.bat=+t;return o;}
  if(t==='WD'||t==='WIDE'){o.ex=1;o.exType='wd';return o;}
  if(t==='NB'||t==='NOBALL'||t==='NO_BALL'){o.ex=1;o.exType='nb';return o;}
  let m=/^LB(\d+)$/.exec(t);if(m){o.ex=+m[1];o.exType='lb';return o;}
  m=/^B(\d+)$/.exec(t);if(m){o.ex=+m[1];o.exType='b';return o;}
  if(t.startsWith('W_')){
    const parts=t.slice(2).split('_');
    o.w=true;o.color=parts[0];
    const d=parts.slice(1).join('_');
    o.how=/WK/.test(d)?'ctwk':/OFIELD/.test(d)?'ctof':/CAUGHT|CATCH/.test(d)?'ct':/LBW/.test(d)?'lbw':/RUN/.test(d)?'ro':/STUMP/.test(d)?'st':'b';
    return o;
  }
  return o;
}
const wicketCounts=(group,color)=>group==='B'?color==='BLUE':group==='G'?(color==='BLUE'||color==='GREEN'):color!=='';
const COL_RANK={B:0,G:1,R:2};
// Bowler quality and wickets. The workbook's weights give a part-timer the fast cards and those carry the BLUE
// wickets (RR_7: 52), so left alone a part-timer gets top-order batters out far more often than an elite bowler,
// who almost never draws RR_7 - the reverse of real cricket. So for a wicket token only, the batter's colour moves a
// step with the bowler: against BOWL_EDGE[format][rating] = [shift, chance] a BLUE batter can play GREEN (elite bowlers) or a
// GREEN one BLUE (part-timers; a BLUE one gets a let-off). The cards, the dice and the weights are untouched; the ball's hash decides it (as
// stumpOf does), so no dice are used. Tuned so wickets by rating track real ODI figures (tests/e2e52.js).
// Settings -> Bowler quality and wickets 'off' (M.bowlEdge false) gives the workbook's own rule.
const BOWL_EDGE={ODI:{1:[1,.28],2:[1,.15],3:[-1,.05],4:[-1,.42],5:[-1,.62],6:[-1,.72]},
  TEST:{1:[1,.3],2:[1,.15],3:[0,0],4:[-1,.2],5:[-1,.35],6:[-1,.45]},
  T20:{1:[1,.2],2:[1,.1],3:[0,0],4:[-1,.08],5:[-1,.2],6:[-1,.3]},
  // an ODI innings with no real plan: the AI gives its best bowlers more of the overs than real captains did, so their
  // edge is smaller (keeps custom series, cups and the future at ~245 for ~7.5, tests/e2e41.js)
  ODI_AI:{1:[1,.12],2:[1,.05],3:[-1,.05],4:[-1,.42],5:[-1,.62],6:[-1,.72]}};
// Associates' bowling ratings are measured against full members (and docked a step), so in an ODI between two
// associates a whole attack read as part-timers and their BLUE batters got the let-offs all innings: 243 an innings and
// 35 hundreds per 100 innings v a real 207 and 18. Associate v associate ODIs read each bowler AVA_EDGE_STEP better here
// (215, 17 per 100). T20Is between associates already match (fifties 58 v 56 per 100) and stay as they are.
const AVA_EDGE_STEP=1;
function bowlEdgeCol(M,I,C,bcol,roll,col){
  if(M.bowlEdge===false||!I.eng)return bcol;
  const b=I.eng.B[C.bi];if(!b)return bcol;
  const tab=M.fmt==='ODI'&&!I.eng.plan?BOWL_EDGE.ODI_AI:(BOWL_EDGE[M.fmt]||BOWL_EDGE.ODI);
  const ava=M.fmt==='ODI'&&!TEAMS.get(+I.bowl)?.full&&!TEAMS.get(+I.bat)?.full;
  const[sh,p]=tab[clamp((b.rating|0)-(ava?AVA_EDGE_STEP:0),1,6)]||[0,0];if(!sh)return bcol;
  // an associate's top rating is mostly earned against associates: no edge for it against a Test nation's batters
  if(sh>0&&!TEAMS.get(+I.bowl)?.full&&TEAMS.get(+I.bat)?.full)return bcol;
  const h=(((C.over*37+C.n*13+roll*11+col*5+I.no*7+3)*2246822519>>>0)%1000)/1000;
  if(h>=p)return bcol;
  return sh<0&&bcol==='B'?'':'BGR'[clamp(COL_RANK[bcol]+sh,0,2)];   // '' = a let-off: a BLUE batter edges a part-timer short
}
// The weakest associates, by era: their batters play a colour lower against Test nations (BLUE plays GREEN,
// GREEN plays RED), so a Namibia or a USA beats a full member a few times in a hundred, not one in five.
// Kenya until 2007 and Ireland from 2007 (and the Netherlands and Scotland throughout) keep their colours.
const WEAK_ASSOC={12:['2008-01-01','9999'],13:['0','2006-12-31'],16:['0','9999'],17:['0','9999'],18:['0','9999'],19:['0','9999'],
  20:['0','9999'],21:['0','9999'],22:['0','9999'],23:['0','9999'],24:['0','9999'],25:['0','9999']};
const weakAssoc=(t,date)=>{const w=WEAK_ASSOC[+t];return!!w&&!!date&&date>=w[0]&&date<=w[1];};
// ODI colour blend: three colours give three averages (in the game BLUE ~40, GREEN ~14, RED ~10), while real
// averages run from 7 to 50 - a 25-average No.3 played BLUE (40), a 24-average No.7 GREEN (14). With M.odiBlend (Settings,
// on unless switched off) a batter whose real ODI average for the era (WORLD.oavg, tools/odi_averages.py) sits between
// his colour's level and the next plays some innings a colour up or down, in proportion, so over time he averages what
// he really did (the position lift is a stand-in for exactly this, so it's not added); weaker v Test nations, the
// associate tiers and form still apply on top. Colours set in the editor and players with no real ODI record (fewer
// than 10 innings, generated players) keep the colour rules. The cards are untouched.
const ODI_LEVEL={B:40.1,G:13.7,R:10.1};
// Tests the same way (TEST_LEVEL = what each colour averages on the Test cards - BLUE ~42, set at 38 so men averaging
// 38+ always play BLUE: the cards make fewer hundreds than real Tests, and blending the high-30s men down cost too many
// (exact: 1.48 a Test, 38: ~1.6, colours only 1.75, real 1.94); WORLD.tavg, era averages pulled towards the career
// average so a tail-ender's good season doesn't make him a batsman). Real top six 37.6: colours only 40-41, now ~38.5;
// innings ~280 (real 282).
const TEST_LEVEL={B:38,G:18.5,R:10.7};
function eraAvgAt(tab,pid,date){const L=tab&&tab[pid];if(!L)return null;const y=+String(date).slice(0,4);let v=null;for(const e of L){if(e[0]<=y)v=e[1];else break;}return v;}
const odiAvgAt=(pid,date)=>eraAvgAt(WORLD.oavg,pid,date),testAvgAt=(pid,date)=>eraAvgAt(WORLD.tavg,pid,date);
const blendLevel=(a,L)=>a>=L.G?1+Math.min(1,(a-L.G)/(L.B-L.G)):Math.max(0,(a-L.R)/(L.G-L.R));
const odiLevel=a=>blendLevel(a,ODI_LEVEL);
// one draw per batter per innings, the same all innings long (kept on the match, M.bl, so a saved live match keeps
// it); from the game's random numbers, so a seeded run repeats exactly
function blendDraw(M,pid){const k=(M.inns||[]).length+':'+pid;M.bl=M.bl||{};if(M.bl[k]==null)M.bl[k]=rnd();return M.bl[k];}
function batColour(M,pid,pos,bowlTeam){
  const pc=posColour(pos);
  if(M.batMode==='position')return pc;
  const a=pAttr(pid,M.date,M.fmt),c=a.bat||pc;
  const vsFull=!!TEAMS.get(+bowlTeam)?.full;
  const own=c.length===2?c[vsFull?1:0]:c;
  const batTeam=M.teams?M.teams.find(t=>t!==+bowlTeam):0;
  const tier=vsFull&&batTeam&&weakAssoc(batTeam,M.date)&&M.assocTiers!==false;   // weakest associates: a colour lower
  const f=M.mods&&M.mods.bat[pid];   // form: hot +1 (GREEN plays BLUE), cold -1 (BLUE plays GREEN)
  // ODI blend: from his real average for the era instead of the colour and the position lift (see ODI_LEVEL), then
  // weaker v Test nations if his colours say so, the associate tier and form - one draw per innings between the
  // two colours either side
  const bl=M.odiBlend!==false&&a.bat&&a.batSrc!=='e',av=!bl?null:M.fmt==='ODI'?odiAvgAt(pid,M.date):M.fmt==='TEST'?testAvgAt(pid,M.date):null;
  if(av!=null){
    let lv=blendLevel(av,M.fmt==='TEST'?TEST_LEVEL:ODI_LEVEL)-(c.length===2&&vsFull?COL_RANK[c[1]]-COL_RANK[c[0]]:0)-(tier?1:0)+(f||0);
    lv=clamp(lv,0,2);const lo=Math.floor(lv);
    return'RGB'[Math.min(2,blendDraw(M,pid)<lv-lo?lo+1:lo)];
  }
  // the position lift (a derived colour batting higher plays a step up) - in a Test only for a man whose place in the
  // XI is in the top six: a genuine tail-ender at 8 or 9 stays RED (real Tests: No.9 averages 16, No.11 under 9), and
  // so does a nightwatchman or a tail-ender you send in at 3 (McGrath was making 145 at 3 against the World XI)
  const slot=M.fmt==='TEST'&&M.xi&&M.xi[batTeam]?M.xi[batTeam].bat.indexOf(pid)+1:0;
  const lift=COL_RANK[pc]<COL_RANK[own]&&(M.fmt!=='TEST'||posColour(slot>0?slot:pos)==='B');
  let col=!a.bat||a.batSrc==='h'||a.batSrc==='e'||(c.length===2&&vsFull)?own:lift?'BGR'[COL_RANK[own]-1]:own;
  if(tier)col='BGR'[Math.min(2,COL_RANK[col]+1)];
  if(f)col='BGR'[clamp(COL_RANK[col]-f,0,2)];
  return col;
}
// (hw, rto, obs, to: hit wicket, retired out, obstructing / handled, timed out - only in real scorecards, 07q)
const BOWLER_CREDIT={b:1,lbw:1,ct:1,ctof:1,ctwk:1,st:1,hw:1,ro:0,rto:0,obs:0,to:0};
// The workbook's ODI and Test cards have no stumpings: a keeper's wicket off a spinner is a stumping STUMP_SPIN
// of the time (picked by a hash of the ball, so the dice and every other draw are untouched). Only the mode changes.
const STUMP_SPIN=.28;   // ~3% of ODI dismissals, as in real ODIs
const stumpOf=(C,roll,col,inn)=>(((C.over*31+C.n*17+roll*7+col*3+inn*11)*2654435761>>>0)%1000)/1000<STUMP_SPIN;

// ---------- match setup ----------
let MATCH_SEQ=0;
function newMatch(o){
  const M={
    id:o.id||('m'+Date.now().toString(36)+(MATCH_SEQ++)),fmt:o.fmt||'ODI',fid:o.fid||null,cid:o.cid||null,sid:o.sid||null,
    series:o.series||'',stage:o.stage||'',date:o.date,venue:o.venue||'',city:o.city||'',teams:[+o.a,+o.b],
    xi:{[o.a]:o.xiA,[o.b]:o.xiB},plans:{},toss:null,inns:[],state:'pre',result:null,
    maxOv:o.maxOv||(o.fmt==='T20'?20:50),events:[],pending:null,followOn:false,cur:null,home:o.home||0,batMode:o.batMode||'player',
  };
  if(M.fmt==='TEST')M.pitch=o.pitch||rollPitch(M.home);
  // Historical bowling plans (ODIs, from the workbook): the real bowler of each over, by player id.
  if(M.fmt==='ODI'&&o.cid&&!o.noPlans)for(const t of M.teams){
    const map=fixturePlan(o.cid,t),orig=fixtureXI(o.cid,t);
    if(map&&orig)M.plans[t]=[...map].map(ch=>ch==='.'?0:orig.bat['abcdefghijk'.indexOf(ch)]);
  }
  // Real Tests and T20Is (tools/cricsheet_plans.py): one plan per innings the side bowled, in order (M.tplans);
  // M.plans[t] holds the first, so anything that drops a side's plan (a changed XI) drops them all.
  if(M.fmt!=='ODI'&&o.realCid&&!o.noPlans&&WORLD.tplans&&WORLD.tplans[o.realCid])for(const t of M.teams){
    const maps=WORLD.tplans[o.realCid][t],orig=realXIRow(o.realCid,t);
    if(!maps||!orig)continue;
    M.tplans=M.tplans||{};M.tplans[t]=maps.map(map=>[...map].map(ch=>ch==='.'?0:orig['abcdefghijk'.indexOf(ch)]));
    M.plans[t]=M.tplans[t][0];
  }
  return M;
}
function doToss(M,winner,choice){
  winner=winner??pick(M.teams);
  if(!choice)choice=rnd()<(M.fmt==='TEST'?.7:.55)?'bat':'bowl';
  const other=M.teams[0]===winner?M.teams[1]:M.teams[0];
  M.toss={w:winner,choice,bat:choice==='bat'?winner:other};
  M.state='live';
  rollRain(M);
  startInnings(M,M.toss.bat);
  testWeather(M);
}
const otherTeam=(M,t)=>M.teams[0]===+t?M.teams[1]:M.teams[0];
const curInn=M=>M.inns[M.inns.length-1];

function startInnings(M,bat){
  const bowl=otherTeam(M,bat),x=M.xi[bat];
  const I={no:M.inns.length+1,bat,bowl,runs:0,wkts:0,lb:0,ex:{b:0,lb:0,wd:0,nb:0},order:x.bat.slice(),
    st:x.bat[0],ns:x.bat[1],bt:{},bw:{},bwOrder:[],fow:[],parts:[],part:null,closed:false,why:'',target:0,
    overs:[],balls:[],hat:{},eng:null,ms:{},maxOv:M.maxOv};
  I.bt[I.st]=newBat(0);I.bt[I.ns]=newBat(1);
  I.part={a:I.st,b:I.ns,r:0,bl:0,ra:0,rb:0,w:1};
  if(LIMITED(M)&&I.no===2){
    if(M.dl){I.maxOv=M.dl.max2??M.maxOv;M.dl.r2=dlRes(I.maxOv,0);I.target=dlTarget(M,M.inns[0].runs);M.dl.target=I.target;}
    else I.target=M.inns[0].runs+1;
  }
  if(M.fmt==='TEST'&&I.no===4)I.target=testTotals(M,bowl)-testTotals(M,bat)+1;
  I.eng=bowlEngInit(M,I);
  M.inns.push(I);M.cur=null;
  return I;
}
const newBat=idx=>({r:0,b:0,f4:0,f6:0,out:null,idx,fifty:0,hundred:0});
function testTotals(M,t){return sum(M.inns.filter(i=>i.bat===+t).map(i=>i.runs));}

// ---------- bowling engine (port of modBowlingEngine) ----------
const SPELLS={
  ODI:{P:[3,5,3,4],S:[4,8,2,3],M:[2,4,3,4]},
  T20:{P:[1,3,1,3],S:[2,4,1,2],M:[1,2,1,2]},
  TEST:{P:[4,7,5,9],S:[6,14,3,6],M:[3,6,5,8]},
};
// Test part-timers: from what a man really bowled in Tests (his share of his side's overs in the real Test plans,
// WORLD.tplans) - not his ODI allowance. Without a real plan (added and generated Tests) a part-time spinner with a
// fair Test rating would otherwise bowl like a stock bowler (Gayle 40 overs a Test).
const TEST_PT_SHARE=.10,TEST_PT_MIN=270;
let TEST_WORK=null;
function testWork(){
  if(TEST_WORK)return TEST_WORK;
  const o=new Map(),t=new Map();
  for(const r of WORLD.tests||[]){
    const T=WORLD.tplans&&WORLD.tplans[r[7]];if(!T)continue;
    for(const tid in T){const x=WORLD.txi&&WORLD.txi[r[7]]&&WORLD.txi[r[7]][tid];if(!x)continue;
      for(const m of T[tid]){let n=0;const c={};for(const ch of m){const i='abcdefghijk'.indexOf(ch);if(i<0)continue;n++;c[x[i]]=(c[x[i]]||0)+1;}
        for(const p of x.slice(0,11)){t.set(p,(t.get(p)||0)+n);if(c[p])o.set(p,(o.get(p)||0)+c[p]);}}}
  }
  TEST_WORK={o,t};return TEST_WORK;
}
// true / false from his real Test workload; null when he hasn't enough real Tests to say
const testShare=pid=>{const W=testWork(),t=W.t.get(pid)||0;return t>=TEST_PT_MIN?(W.o.get(pid)||0)/t:null;};
function testPartTimer(pid){const s=testShare(pid);return s==null?null:s<TEST_PT_SHARE;}
// a part-timer's overs in a Test innings with no real plan: about what he'd bowl in a long one (Gayle 11, Sarwan 4)
const testPtCap=pid=>Math.max(4,Math.round(testShare(pid)*160));
// ODIs the same way, from the real ODI plans (WORLD.plans, not the averaged ones of added ODIs): with no plan (the
// game's own fixtures, your own XI, custom cups) a man who really bowled under ODI_PT_SHARE of his side's overs is
// capped near what he really bowled (~1.6x his share of 50 overs) - else part-timers bowl twice their real share.
const ODI_PT_SHARE=.08,ODI_PT_MIN=150;
let ODI_WORK=null;
function odiShare(pid){
  if(!ODI_WORK){
    const o=new Map(),t=new Map(),ex=new Set(WORLD.extra||[]);
    for(const r of WORLD.fixtures){const P=WORLD.plans[r[7]];if(!P||ex.has(r[0]))continue;
      for(const tid in P){if(P[tid].avg)continue;const x=WORLD.xi[r[7]]&&WORLD.xi[r[7]][tid];if(!x)continue;
        let n=0;const c={};for(const ch of P[tid].map){const i='abcdefghijk'.indexOf(ch);if(i<0)continue;n++;c[x[i]]=(c[x[i]]||0)+1;}
        for(const p of x.slice(0,11)){t.set(p,(t.get(p)||0)+n);if(c[p])o.set(p,(o.get(p)||0)+c[p]);}}}
    ODI_WORK={o,t};
  }
  const t=ODI_WORK.t.get(pid)||0;return t>=ODI_PT_MIN?(ODI_WORK.o.get(pid)||0)/t:null;
}
function bowlEngInit(M,I){
  const x=M.xi[I.bowl],B=[];let total=0;
  const mod=pid=>(M.mods&&M.mods.bowl[pid])||0;   // form and fatigue move a bowler's rating a step
  // pt: a part-timer (bowls at most PART_TIME_MAX of his 10 overs in an ODI) - in a Test he's a change, not a stock bowler
  const add=(pid,style,rating,max,pt=false)=>{B.push({pid,style,rating:clamp(rating+mod(pid),1,6),max,pt,used:0,last:0,spell:0,spellMax:0,rest:0,active:false});total+=max;};
  x.bat.forEach((pid,i)=>{
    const a=pAttr(pid,M.date,M.fmt);
    if(pid===x.wk)return;   // the keeper keeps
    const tp=M.fmt==='TEST'?testPartTimer(pid):null,pt=tp??(a.max<=PART_TIME_MAX);
    let mx=M.fmt==='TEST'?(tp?testPtCap(pid):999):Math.max(1,Math.round(a.max*perBowler(M)/10));
    if(M.fmt==='ODI'&&!M.plans[I.bowl]){const sh=odiShare(pid);if(sh!=null&&sh<ODI_PT_SHARE)mx=Math.min(mx,Math.max(2,Math.round(sh*50*1.6)));}
    if(a.style!=='N'&&a.rating<=6&&a.max>0)add(pid,a.style,a.rating,mx,pt);
  });
  // Safety net: not enough overs (or bowlers) -> top-order part-timers, weak.
  const need=M.fmt==='TEST'?5:M.maxOv;
  const enough=()=>M.fmt==='TEST'?B.length>=need:total>=need;
  for(let pass=0;pass<2&&!enough();pass++)for(let i=0;i<11&&!enough();i++){
    const pid=x.bat[pass?10-i:i];
    if(B.some(b=>b.pid===pid)||pid===x.wk)continue;
    add(pid,'M',6,M.fmt==='TEST'?999:Math.max(1,Math.round(perBowler(M)*.3)),true);
  }
  // still short of the overs (an XI with few rated bowlers - new players): allowances rise towards the full 10 (4 in a
  // T20), the better-rated men first, so nobody ever has to bowl more than that
  if(M.fmt!=='TEST')for(const b of[...B].sort((p,q)=>p.rating-q.rating)){if(enough())break;const up=Math.min(perBowler(M)-b.max,need-total);if(up>0){b.max+=up;total+=up;}}
  // Bowlers from the real plan who aren't in the list yet bowl what they really bowled.
  let plan=M.plans[I.bowl];
  if(plan&&M.tplans&&M.tplans[I.bowl])plan=M.tplans[I.bowl][M.inns.filter(J=>J.bowl===I.bowl).length]||null;   // this side's 1st or 2nd innings in the field
  if(plan){
    const cnt={};plan.forEach(p=>{if(p)cnt[p]=(cnt[p]||0)+1;});
    for(const p in cnt){
      const pid=+p;if(!x.bat.includes(pid))continue;
      const b=B.find(b=>b.pid===pid);
      if(b)b.max=Math.max(b.max,cnt[p]);
      else{const a=pAttr(pid,M.date,M.fmt);add(pid,a.style==='N'?'M':a.style,a.style==='N'?4:a.rating,M.fmt==='TEST'?999:Math.max(cnt[p],a.max||0),true);}
    }
  }
  return{B,lastIdx:-1,plan:plan||null,newBallAt:1};
}
function phaseBonus(M,I,style,over){
  if(LIMITED(M)){
    over=Math.ceil(over*50/I.maxOv);   // a T20 over in 50-over terms
    if(style==='P')return over<=10?15:over<=15?8:over<=35?-5:over<=44?5:15;
    if(style==='S')return over<=10?-5:over<=15?5:over<=35?15:over<=44?5:-5;
    if(style==='M')return over<=10?0:over<=35?5:-3;
    return 0;
  }
  const age=over-I.eng.newBallAt,day=testDay(M);
  if(style==='P')return age<=12?15:age<=35?-5:age<=60?0:3;
  if(style==='S')return(age<=10?-8:age<=25?6:15)+(day>=4?5:0);
  if(style==='M')return age<=10?0:4;
  return 0;
}
// Tests: a rating step is worth more, and part-timers come on as changes (tuned so the top four bowlers bowl ~88-91% of a Test innings, as in 2,701 real ones since 2002; part-timers - testPartTimer, testPtCap - ~7% of the overs where there is no real plan, as in the real ones)
const PART_TIME_MAX=7,TEST_RATING_W=7,TEST_PT_PEN=11;
function chooseBowler(M,I,over){
  const E=I.eng,B=E.B;
  if(M.fmt==='TEST'&&over>1&&(over-E.newBallAt)>=NEW_BALL&&!M.manualCaptain?.[I.bowl])E.newBallAt=over;
  if(E.plan&&E.plan[over-1]){
    const i=B.findIndex(b=>b.pid===E.plan[over-1]);
    if(i>=0&&i!==E.lastIdx&&(!LIMITED(M)||B[i].used<perBowler(M))){
      if(!B[i].active){B[i].active=true;B[i].spell=0;B[i].spellMax=99;}
      return i;
    }
  }
  let best=-1,bs=-1e9;
  B.forEach((b,i)=>{
    if(b.used>=b.max||i===E.lastIdx||over<b.rest)return;
    let s=0;
    if(b.active&&b.spell<b.spellMax)s+=30;
    s+=LIMITED(M)?(b.max-b.used)*2*10/perBowler(M):-b.used*0.4;
    s+=phaseBonus(M,I,b.style,over);
    s+=(6-Math.min(b.rating,5))*(LIMITED(M)?3:TEST_RATING_W);
    if(!LIMITED(M)&&b.pt)s-=TEST_PT_PEN;
    s+=rnd()*15;
    if(s>bs){bs=s;best=i;}
  });
  if(best<0)best=B.findIndex((b,i)=>b.used<b.max&&i!==E.lastIdx);
  if(best<0)best=B.findIndex(b=>b.used<b.max);
  if(best<0&&LIMITED(M))best=B.findIndex((b,i)=>i!==E.lastIdx&&b.used<perBowler(M));   // never past 10 overs (4 in a T20)
  if(best<0)best=B.findIndex((b,i)=>i!==E.lastIdx);
  const b=B[best];
  if(!b.active){b.active=true;b.spell=0;const sp=SPELLS[M.fmt][b.style]||[2,4,2,3];b.spellMax=rndInt(sp[0],sp[1]);}
  return best;
}
function bowlEngEndOver(M,I,idx,over){
  const b=I.eng.B[idx];
  b.used++;b.last=over;b.spell++;
  if(b.spell>=b.spellMax){
    b.active=false;b.spell=0;
    const sp=SPELLS[M.fmt][b.style]||[2,4,2,3];
    b.rest=over+rndInt(sp[2],sp[3])+1;
  }
  if(b.used>=b.max)b.active=false;
  I.eng.lastIdx=idx;
}

// ---------- your captaincy: bowler for the next over, next batter in ----------
// Bowlers you can call on: anyone in the XI but the keeper, not the last over's bowler, max 10 overs in an ODI (4 in a T20).
function bowlerOptions(M){
  const I=curInn(M),x=M.xi[I.bowl],E=I.eng,last=E.lastIdx>=0?E.B[E.lastIdx].pid:0,over=Math.floor(I.lb/6)+1;
  const real=E.plan&&E.plan[over-1]||0;
  return x.bat.filter(p=>p!==x.wk).map(pid=>{
    const b=E.B.find(b=>b.pid===pid),W=I.bw[pid]||{b:0,r:0,w:0,md:0},a=pAttr(pid,M.date,M.fmt);
    const used=b?b.used:0,why=pid===last?'bowled the last over':LIMITED(M)&&used>=perBowler(M)?'bowled out':'';
    return{pid,used,W,style:b?b.style:a.style==='N'?'M':a.style,rating:b?b.rating:a.style==='N'?6:a.rating,ok:!why,why,real:pid===real,regular:!!b};
  });
}
function captainBowler(M,I,over){
  const pid=M.nextBowler;M.nextBowler=null;
  if(!pid||!M.manualCaptain?.[I.bowl])return null;
  const opt=bowlerOptions(M).find(o=>o.pid===pid);
  if(!opt||!opt.ok)return null;
  const E=I.eng;let i=E.B.findIndex(b=>b.pid===pid);
  if(i<0){E.B.push({pid,style:opt.style,rating:opt.rating,max:M.fmt==='TEST'?999:perBowler(M),used:0,last:0,spell:0,spellMax:0,rest:0,active:false});i=E.B.length-1;}
  const b=E.B[i];
  if(!b.active){b.active=true;b.spell=0;const sp=SPELLS[M.fmt][b.style]||[2,4,2,3];b.spellMax=rndInt(sp[0],sp[1]);}
  return i;
}
// Send in a different batter next: he moves to the front of those still to bat.
// Late in a day (and not the last), with a top-six batter next: send the best-batting tail-ender instead.
function nightwatch(M,I){
  const clk=testClock(M)%90,k=I.wkts+1;
  if(testDay(M)>=5||clk<84||I.wkts>=7||k>5||I.target&&I.target-I.runs<60)return false;
  // a lower-order bowler (the No.9 or 10), as real nightwatchmen are - not the No.8 all-rounder or keeper
  const cand=[8,9].map(i=>I.order[i]).filter(p=>p!=null&&!I.bt[p]&&pAttr(p,M.date,M.fmt).style!=='N')
    .sort((a,b)=>(COL_RANK[pAttr(a,M.date,M.fmt).bat?.[0]]??2)-(COL_RANK[pAttr(b,M.date,M.fmt).bat?.[0]]??2))[0];
  if(cand==null)return false;
  const j=I.order.indexOf(cand);I.order.splice(j,1);I.order.splice(k,0,cand);
  fire(M,null,{t:'nw',pid:cand,bat:I.bat});return true;
}
function takeNewBall(M){const I=curInn(M);if(M.fmt!=='TEST'||M.cur||!I.eng)return false;I.eng.newBallAt=Math.floor(I.lb/6)+1;fire(M,null,{t:'newball',bowl:I.bowl});return true;}
const newBallAge=(M,I)=>Math.floor(I.lb/6)+1-(I.eng?I.eng.newBallAt:1);
function setNextBatter(M,pid){
  const I=curInn(M),k=I.wkts+2,j=I.order.indexOf(pid);
  if(j<k||I.bt[pid])return false;
  I.order.splice(j,1);I.order.splice(k,0,pid);return true;
}

// ---------- situation shift (port of CalcSituationShift, plus Test match situations) ----------
function situationShift(M,I,over){
  let s=0;
  if(M.fmt==='T20'&&t20Designed(M)){
    // T20 phases on the designed ladder: powerplay as dealt, middle overs a card slower, death from the 16th
    const mx=I.maxOv,k=mx/20;
    if(over>mx-2*k)s+=2;else if(over>mx-5*k)s+=1;else if(over>6*k)s-=1;
    if(I.no===2&&I.target>0){
      const left=mx-over+1,need=I.target-I.runs;
      if(left>0&&need>0){const rrr=need/left;s+=rrr>13?2:rrr>10?1:0;}
    }
  }else if(LIMITED(M)){
    const mx=I.maxOv,k=M.maxOv/50;
    if(over>mx-5*k)s+=2;else if(over>mx-15*k)s+=1;
    if(I.no===2&&I.target>0){
      const left=mx-over+1,need=I.target-I.runs;
      if(left>0&&need>0){const rrr=need/left,q=M.fmt==='T20'?1.35:1;s+=rrr>10*q?3:rrr>8*q?2:rrr>6.5*q?1:0;}
    }
  }else{
    const left=testOversLeft(M);
    if(I.no===4&&I.target>0){
      const need=I.target-I.runs,rrr=need/Math.max(1,left);
      if(rrr>4.2||(I.wkts>=5&&rrr>3))s-=1;
      else if(rrr>3.8)s+=1;
    }else if(I.no>=2){
      const lead=testTotals(M,I.bat)-testTotals(M,I.bowl);
      if(lead>=150&&left<=160)s+=lead>=250?2:1;
    }
  }
  if(I.wkts>=8)s-=1;
  // captains' attitude (you, when you captain a side): attack +1, defend -1, for the batting and the fielding side
  if(M.att)s+=(M.att[I.bat]||0)+(M.att['f'+I.bowl]||0);
  return clamp(s,-1,3);
}

// ---------- Test clock ----------
// Time is counted in overs: bowled + changeovers between innings + overs lost to the weather + slow over rates.
// Each new day rolls the weather (WEATHER_P chance of losing 8-60 overs, up to the whole day) and the over rate
// (SLOW_OVERS short of 90, as real days rarely get all 90 in) - together they bring draws to about a fifth.
const WEATHER_P=.3,SLOW_OVERS=[3,8];
function testBallsBowled(M){return sum(M.inns.map(i=>i.lb));}
function testClock(M){return testBallsBowled(M)/6+TEST_CHANGEOVER*M.inns.filter(i=>i.closed).length+(M.lost||0)+(M.slow||0);}
function testOversLeft(M){return Math.max(0,TEST_OVERS-testClock(M));}
function testDay(M){return Math.min(5,Math.floor(testClock(M)/90)+1);}
function testSession(M){const o=testClock(M)%90;return o<30?1:o<60?2:3;}
function testWeather(M){
  if(M.fmt!=='TEST'||M.noWeather)return;
  const d=testDay(M);
  while((M.wxDay||0)<d){
    M.wxDay=(M.wxDay||0)+1;
    if(M.wxDay>1)M.slow=(M.slow||0)+rndInt(...SLOW_OVERS);   // the day just finished
    if(rnd()<WEATHER_P){
      const dayLeft=M.wxDay*90-testClock(M),lost=Math.min(Math.max(0,Math.floor(dayLeft)),rndInt(8,60));
      if(lost>0){M.lost=(M.lost||0)+lost;(M.wx=M.wx||{})[M.wxDay]=lost;fire(M,null,{t:'rain',day:M.wxDay,lost});}
    }
  }
}

// ---------- one delivery ----------
// Returns {need:'base'|'comp'} when manual dice are on and a roll is due; otherwise bowls and returns the ball.
function bowlBall(M,manualRoll){
  if(M.state!=='live'||M.pending)return null;
  const I=curInn(M);
  if(M.cur&&M.cur.rev)return reviewStep(M,I,manualRoll);
  if(!M.cur){
    const over=Math.floor(I.lb/6)+1,bi=captainBowler(M,I,over)??chooseBowler(M,I,over),b=I.eng.B[bi];
    const card=overCard(M,I,over,b);
    M.cur={over,bi,bowler:b.pid,card,roll:0,col:1,comp:false,legal:0,n:0,runs:0};
    if(!I.bw[b.pid]){I.bw[b.pid]={b:0,r:0,w:0,md:0,wd:0,nb:0};I.bwOrder.push(b.pid);}
  }
  const C=M.cur;
  let roll,col;
  if(C.comp){
    if(M.manual&&manualRoll==null)return{need:'comp'};
    roll=manualRoll??roll100();col=1;C.comp=false;
  }else if(C.col<=6){
    if(!C.roll){if(M.manual&&manualRoll==null)return{need:'base'};C.roll=manualRoll??roll100();}
    roll=C.roll;col=C.col++;
  }else{
    if(M.manual&&manualRoll==null)return{need:'comp'};
    roll=manualRoll??roll100();col=1;
  }
  const tok=WORLD.cards[C.card][roll-1][col-1];
  const t=parseToken(tok);
  const striker=I.st,pos=I.order.indexOf(striker)+1;
  let voided=false;const bcol=batColour(M,striker,pos,I.bowl),how0=t.how;
  const gcol=t.w?bowlEdgeCol(M,I,C,bcol,roll,col):bcol;
  if(t.w&&(gcol===''||!wicketCounts(gcol,t.color))){voided=true;Object.assign(t,{w:false,color:'',how:'',bat:0,ex:0,exType:''});}
  const D={roll,col,tok,t,voided,bcol,gcol};
  if(M.drs){const R=umpireCheck(M,I,t,how0,voided);if(R){C.rev={...R,D};return reviewStep(M,I,null);}}
  return applyBall(M,I,D);
}
// The rest of a delivery, once its outcome (and any umpire's decision) is settled.
function applyBall(M,I,D){
  const C=M.cur,{roll,col,tok,t,voided,bcol,gcol}=D,striker=I.st;
  const illegal=t.exType==='wd'||t.exType==='nb';
  const runs=t.bat+t.ex,B=I.bt[striker],W=I.bw[C.bowler];
  C.n++;
  I.runs+=runs;
  if(t.exType)I.ex[t.exType]+=t.ex;
  if(t.exType!=='wd')B.b++;
  B.r+=t.bat;if(t.bat===4)B.f4++;if(t.bat===6)B.f6++;
  const toBowler=t.bat+(illegal?t.ex:0);
  W.r+=toBowler;C.runs+=toBowler;
  if(t.exType==='wd')W.wd+=t.ex;
  if(t.exType==='nb')W.nb+=t.ex;
  const P=I.part;P.r+=runs;if(t.exType!=='wd')P.bl++;
  if(striker===P.a)P.ra+=t.bat;else P.rb+=t.bat;
  const ball={inn:I.no,over:C.over,n:C.n,legal:0,card:C.card,roll,col,tok,st:striker,ns:I.ns,bowler:C.bowler,
    bat:t.bat,ex:t.ex,exType:t.exType,w:0,how:'',fielder:0,out:0,runs:I.runs,wkts:I.wkts,voided,bcol,ev:[]};
  if(gcol!==undefined&&gcol!==bcol)ball.gcol=gcol;   // the colour the bowler's quality made it (bowlEdgeCol), '' = a let-off
  if(D.ump){ball.ump=D.ump;fire(M,ball,{t:'drs',...D.ump,pid:striker,bowler:C.bowler});}
  if(illegal){
    C.comp=true;
  }else{
    C.legal++;I.lb++;W.b++;ball.legal=C.legal;
    if(t.w){
      const spin=I.eng&&I.eng.B[C.bi]&&I.eng.B[C.bi].style==='S';
      if(t.how==='ctwk'&&spin&&stumpOf(C,roll,col,I.no))t.how='st';
      else if(t.how==='st'&&M.fmt==='ODI'&&!spin)t.how='ctwk';   // the slog overs' T20 cards carry stumpings: off pace, caught behind
      const credit=BOWLER_CREDIT[t.how];
      ball.w=1;ball.how=t.how;ball.out=striker;ball.fielder=pickFielder(M,I,t.how,C.bowler);
      B.out={how:t.how,bowler:credit?C.bowler:0,fielder:ball.fielder};
      I.wkts++;if(credit)W.w++;
      I.fow.push({w:I.wkts,r:I.runs,pid:striker,ov:oversTxt(I.lb)});
      closePartnership(I,true);
      fire(M,ball,{t:'w',pid:striker,how:t.how,bowler:C.bowler,fielder:ball.fielder});
      trackHat(M,I,C.bowler,credit,ball);
      if(I.wkts<10){
        if(M.fmt==='TEST'&&!M.manualCaptain?.[I.bat])nightwatch(M,I);
        const nb=I.order[I.wkts+1];I.st=nb;I.bt[nb]=newBat(I.wkts+1);
        I.part={a:nb,b:I.ns,r:0,bl:0,ra:0,rb:0,w:I.wkts+1};
      }
    }else{
      trackHat(M,I,C.bowler,0,null);
      if(runs%2===1)[I.st,I.ns]=[I.ns,I.st];
    }
    if(C.legal===6)[I.st,I.ns]=[I.ns,I.st];
  }
  ball.runs=I.runs;ball.wkts=I.wkts;
  checkBatMilestones(M,I,striker,ball);
  if(W.w>=5&&!I.ms['5w'+C.bowler]){I.ms['5w'+C.bowler]=1;fire(M,ball,{t:'5w',pid:C.bowler,w:W.w,r:W.r});}
  I.balls.push(ball);
  // end of over / innings
  const inningsOver=checkInningsEnd(M,I);
  if(C.legal===6||inningsOver){
    if(C.legal===6&&C.runs===0)W.md++;
    endOverRecord(M,I);
  }
  if(!inningsOver&&!M.cur&&M.rainAt&&!M.rainDone&&I.no===M.rainAt.inn&&I.lb/6>=M.rainAt.over){applyRain(M,I);return ball;}
  if(!inningsOver&&!M.cur)testWeather(M);
  if(inningsOver)closeInnings(M,I,inningsOver);
  else if(!M.cur&&M.fmt==='TEST'&&!M.manualCaptain?.[I.bat]&&aiShouldDeclare(M,I))closeInnings(M,I,'declared');
  else if(!M.cur&&M.fmt==='TEST'&&testOversLeft(M)<=0)closeInnings(M,I,'time');
  return ball;
}
function endOverRecord(M,I){
  const C=M.cur;
  I.overs.push({over:C.over,bowler:C.bowler,runs:C.runs,w:I.balls.filter(b=>b.over===C.over&&b.w).length,card:C.card,roll:C.roll});
  bowlEngEndOver(M,I,C.bi,C.over);
  M.cur=null;
}
function pickFielder(M,I,how,bowler){
  if(how==='b'||how==='lbw'||how==='hw')return 0;   // no fielder (one was drawn here before, and the records counted it)
  const x=M.xi[I.bowl];
  if(how==='ctwk'||how==='st')return x.wk;
  if(how==='ct'&&rnd()<.15)return bowler;
  const pool=x.bat.filter(p=>p!==bowler&&(how==='ro'||p!==x.wk));
  return pick(pool);
}
function closePartnership(I,broken){
  const P=I.part;if(!P)return;
  I.parts.push({...P,broken});
  I.part=null;
}
function trackHat(M,I,bowler,wicket,ball){
  const h=I.hat[bowler]=I.hat[bowler]||0;
  if(!wicket){I.hat[bowler]=0;return;}
  I.hat[bowler]=h+1;
  if(I.hat[bowler]===3)fire(M,ball,{t:'hat',pid:bowler});
}
function fire(M,ball,e){e.inn=curInn(M).no;e.over=ball?oversTxt(curInn(M).lb):'';M.events.push(e);if(ball)ball.ev.push(e);if(typeof onMatchEvent==='function')onMatchEvent(M,e);}
function checkBatMilestones(M,I,pid,ball){
  const B=I.bt[pid];
  if(B.r>=50&&!B.fifty){B.fifty=B.b;fire(M,ball,{t:'50',pid,balls:B.b});}
  if(B.r>=100&&!B.hundred){B.hundred=B.b;fire(M,ball,{t:'100',pid,balls:B.b});}
  if(B.r>=200&&!B.double){B.double=B.b;fire(M,ball,{t:'200',pid,balls:B.b});}
}
function checkInningsEnd(M,I){
  if(I.wkts>=10)return'all out';
  if(I.target&&I.runs>=I.target)return'target';
  if(LIMITED(M)&&I.lb>=I.maxOv*6)return'overs';
  if(M.fmt==='TEST'&&testOversLeft(M)<=0)return'time';
  return'';
}

// ---------- innings & match flow ----------
function closeInnings(M,I,why){
  if(I.closed)return;
  if(M.cur)endOverRecord(M,I);
  I.closed=true;I.why=why;
  if(I.part)closePartnership(I,false);
  fire(M,null,{t:'innsEnd',no:I.no,bat:I.bat,runs:I.runs,wkts:I.wkts,why});
  nextPhase(M);
}
function nextPhase(M){
  const n=M.inns.length,I=curInn(M);
  if(LIMITED(M)){
    if(n===1&&!M.abandoned)return startInnings(M,I.bowl);
    return finishMatch(M);
  }
  if(I.why==='time')return finishMatch(M);
  const noTime=testOversLeft(M)<=0;
  if(n===1)return noTime?finishMatch(M):startInnings(M,I.bowl);
  if(n===2){
    const A=M.inns[0].bat,lead=M.inns[0].runs-M.inns[1].runs;
    if(lead>=FOLLOW_ON){
      if(M.manualCaptain?.[A]){M.pending={type:'followon',team:A,lead};return;}
      return decideFollowOn(M,aiFollowOn(M,lead));
    }
    return noTime?finishMatch(M):startInnings(M,A);
  }
  if(n===3){
    const X=I.bat,Y=I.bowl;
    if(testTotals(M,X)<testTotals(M,Y)||noTime)return finishMatch(M);
    return startInnings(M,Y);
  }
  return finishMatch(M);
}
function aiFollowOn(M,lead){return lead>=250||testOversLeft(M)<270||rnd()<.5;}
function decideFollowOn(M,enforce){
  M.pending=null;
  const A=M.inns[0].bat,B=M.inns[1].bat;
  M.followOn=!!enforce;
  if(enforce)fire(M,null,{t:'followon',team:A});
  if(testOversLeft(M)<=0)return finishMatch(M);
  startInnings(M,enforce?B:A);
}
// AI declarations: first innings on a huge score; third innings once the lead is big enough for the time left.
function aiShouldDeclare(M,I){
  const left=testOversLeft(M),lead=testTotals(M,I.bat)-testTotals(M,I.bowl);
  if(I.no===1)return I.runs>=600||(I.runs>=520&&I.wkts>=6);
  if(I.no===2)return lead>=250&&left<260;
  if(I.no===3&&!M.followOn){
    if(left<35)return false;
    return lead>=450||(lead>=320&&left<=150)||(lead>=250&&left<=110)||(lead>=190&&left<=70);
  }
  return false;
}
function declare(M){
  const I=curInn(M);
  if(M.fmt!=='TEST'||M.state!=='live'||I.no===4||I.closed)return false;
  closeInnings(M,I,'declared');return true;
}
function finishMatch(M){
  M.state='done';M.cur=null;
  const r={winner:0,type:'',margin:0,text:''};
  const nm=t=>teamName(t);
  if(LIMITED(M)){
    const [i1,i2]=M.inns,dl=M.dl&&i2&&M.dl.target?' (D/L method)':'';
    if(!i2||M.abandoned){r.type='nr';r.text=M.abandoned?'No result (rain)':'No result';}
    else if(i2.runs>=i2.target){r.winner=i2.bat;r.type='wkts';r.margin=10-i2.wkts;
      const left=i2.maxOv*6-i2.lb;r.text=`${nm(i2.bat)} won by ${plural(r.margin,'wicket')}`+(left>0?` (${plural(left,'ball')} left)`:'')+dl;}
    else if(i2.runs===i2.target-1){r.type='tie';r.text='Match tied'+dl;}
    else{r.winner=i1.bat;r.type='runs';r.margin=i2.target-1-i2.runs;r.text=`${nm(i1.bat)} won by ${plural(r.margin,'run')}`+dl;}
    if(r.type==='tie'&&(M.superOverOn||/final|semi|quarter|play-off/i.test(M.stage||''))){
      const w=superOver(M);r.type='so';r.winner=w;r.text=`Match tied - ${nm(w)} won the super over${M.superOver.byBoundaries?' (on boundaries)':''}`;
    }
  }else{
    const n=M.inns.length,I=curInn(M);
    if(n===3&&I.closed&&I.why!=='time'&&testTotals(M,I.bat)<testTotals(M,I.bowl)){
      r.winner=I.bowl;r.type='inns';r.margin=testTotals(M,I.bowl)-testTotals(M,I.bat);
      r.text=`${nm(I.bowl)} won by an innings and ${plural(r.margin,'run')}`;
    }else if(n===4&&I.target&&I.runs>=I.target){
      r.winner=I.bat;r.type='wkts';r.margin=10-I.wkts;r.text=`${nm(I.bat)} won by ${plural(r.margin,'wicket')}`;
    }else if(n===4&&I.why==='all out'){
      const diff=testTotals(M,I.bowl)-testTotals(M,I.bat);
      if(diff===0){r.type='tie';r.text='Match tied';}
      else{r.winner=I.bowl;r.type='runs';r.margin=diff;r.text=`${nm(I.bowl)} won by ${plural(diff,'run')}`;}
    }else{r.type='draw';r.text='Match drawn';}
  }
  M.result=r;
  fire(M,null,{t:'result',text:r.text});
  if(typeof onMatchDone==='function')onMatchDone(M);
}
// Fast-forward helpers (auto dice only)
function bowlOver(M){if(!M.cur&&M.state==='live'){bowlBall(M);}while(M.cur&&M.state==='live'&&!M.pending){const r=bowlBall(M);if(!r||r.need)return r;}return true;}
function simInnings(M){const n=M.inns.length;let g=0;while(M.state==='live'&&!M.pending&&M.inns.length===n&&g++<20000){const r=bowlBall(M);if(!r||r.need)return r;}return true;}
function simMatch(M){let g=0;while(M.state==='live'&&g++<40000){if(M.pending){if(M.pending.type==='followon')decideFollowOn(M,aiFollowOn(M,M.pending.lead));else if(M.pending.type==='review')decideReview(M,aiReview(M,curInn(M),M.cur.rev));continue;}const r=bowlBall(M);if(!r||r.need)return r;}return true;}
