'use strict';
let choir=null,renderScale=1,period=0,samples=0;
let economy=false,headroom=0;
let lateStreak=0,missedBudget=0,pressureSeconds=0,pressureFrames=0,pressureSamples=0,lastPreset='';
function resetWindow(){period=samples=missedBudget=pressureSeconds=pressureFrames=pressureSamples=0}
// Adaptive quality. Balanced and High (sharp) are patient: nothing adapts while the game warms up (page load, Start, resume),
// an isolated hitch is ignored, and High never enters economy mode (that removes the baked textures, the full Sola model, shadows
// and most detail). Performance (fast) keeps the old quick reactions. Before 2026-12-27 a single 0.25 s frame sent every preset
// into economy mode, which is exactly what world generation and the first draws after a refresh produce.
const warmupSeconds=8,sharpFloor=.85,stallWindow=10;
let warm=0,adaptClock=0,overloadStreak=0,calmStreak=0,stallTimes=[];
function adaptQuality(dt){
 const preset=preferences.quality,patient=preset!=='fast';
 if(lastPreset!==preset){
  lastPreset=preset;lateStreak=0;resetWindow();headroom=0;economy=false;
  warm=0;overloadStreak=calmStreak=0;stallTimes.length=0;
  if(renderScale!==1){renderScale=1;resize()}
 }
 if(preset==='sharp'&&economy)economy=false;
 if(!(dt>0)){lateStreak=0;resetWindow();headroom=0;warm=0;overloadStreak=calmStreak=0;stallTimes.length=0;return}
 adaptClock+=Math.min(dt,1);
 const rich=!!renderer&&preset!=='fast';
 // One step down. High only lowers the render scale a little; Balanced goes to economy mode first, then scales.
 const degrade=(step)=>{
  const old=renderScale;
  if(preset==='sharp'&&renderer)renderScale=Math.max(sharpFloor,Math.round((renderScale-.05)*100)/100);
  else if(rich&&!economy)economy=true;
  else renderScale=Math.max(renderer?.65:.5,Math.round((renderScale-step)*100)/100);
  if(old!==renderScale)resize();
 };
 if(patient){
  // Warm-up: shader compiles, texture uploads and world generation make long frames that say nothing about the GPU.
  if(warm<warmupSeconds){warm+=Math.min(dt,.1);lateStreak=0;resetWindow();return}
 }
 // Hidden/menu gaps are reset by frame(). A long *visible* frame is a stall, not a reason to ignore adaptation.
 if(dt>.25){
  lateStreak=0;headroom=0;resetWindow();
  if(!patient){degrade(.15);return}
  stallTimes.push(adaptClock);while(stallTimes.length&&adaptClock-stallTimes[0]>stallWindow)stallTimes.shift();
  if(stallTimes.length>=3){stallTimes.length=0;degrade(.15)}   // repeated stalls, not a single hitch
  return;
 }
 period+=dt;samples++;
 if(dt>.0345){missedBudget++;pressureFrames++;lateStreak++}else lateStreak=0;
 pressureSeconds+=dt;pressureSamples++;
 let urgent=false;
 if(pressureSeconds>=.46){
  urgent=pressureFrames>=3&&pressureFrames*2>=pressureSamples;
  pressureFrames=pressureSeconds=pressureSamples=0;
 }
 urgent=urgent||lateStreak>=10;
 if(!urgent&&period<1.6)return;
 const fps=samples/period;
 const overloaded=urgent||(fps<29.4&&missedBudget>=2)||(missedBudget>=3&&missedBudget>samples*.08);
 resetWindow();
 if(overloaded){
  lateStreak=headroom=calmStreak=0;
  // Patient presets need three overloaded windows in a row (about 5 s) before anything is taken away.
  if(!patient||++overloadStreak>=3){if(patient)overloadStreak=2;degrade(.1)}
 }else{
  overloadStreak=0;
  // A display capped at 30 Hz never reaches 55 FPS, so a steady, un-overloaded stretch also counts as headroom.
  const fine=fps>=(rich?55:39),steady=patient&&++calmStreak>=4&&fps>=27;
  if(fine||steady){
   if(++headroom>=3){
    headroom=0;
    const old=renderScale;
    if(renderScale<1)renderScale=Math.min(1,Math.round((renderScale+.1)*100)/100);
    else economy=false;
    if(old!==renderScale)resize();
   }
  }else headroom=0;
 }
}
function drawShafts(){
 const t=preferences.motion?0:time;
 ctx.save();
 ctx.globalCompositeOperation='screen';
 ctx.transform(1,0,-.28+.08*Math.sin(viewYaw),1,width*.15,0);
 for(let i=0;i<8;i++){
  const x=(random(i+82)+Math.sin(t*.2+i)*.035)*width,r=width*(.012+random(i+7)*.08);
  const beam=ctx.createLinearGradient(x-r,0,x+r,0);
  beam.addColorStop(0,'#47ceff00');beam.addColorStop(.5,'#68eaff12');beam.addColorStop(1,'#47ceff00');
  ctx.fillStyle=beam;ctx.fillRect(x-r,0,r*2,height);
 }
 ctx.restore();
 const glow=ctx.createRadialGradient(width*.58,0,0,width*.58,0,height*.72);
 glow.addColorStop(0,'#48e9ff42');glow.addColorStop(1,'#0784c100');
 ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
 for(let i=0;i<65;i++){
  const f=random(i+109),x=(random(i)*width+Math.cos(t*.22+i)*17-cam.x*f+width*200)%width;
  const y=((random(i+190)-t*.012*f+cam.y*.002+100)%1)*height;
  ctx.fillStyle=i%6?'#b6f5ff66':'#efffffaa';ctx.fillRect(x,y,1+f,1+f);
 }
}
function drawCompass(){
 if(!objective||objective.freeSwim)return;
 const [x,y,z]=toView(objective.x,objective.y,objective.z);
 const off=z<1||Math.abs(x*focal/z)>width*.43||Math.abs(y*focal/z)>height*.29;
 if(!off&&!choir)return;
 let u=x*focal/Math.max(1,z),v=-y*focal/Math.max(1,z);
 if(objective.z<p.z-1){u=(objective.x-p.x)*focal;v=height*3}
 const k=Math.max(1,Math.abs(u)/(width*.42),Math.abs(v)/(height*.28));
 ctx.save();ctx.translate(width*.5+u/k,height*.49+v/k);
 ctx.strokeStyle='#ffdf97';ctx.shadowColor='#001423';ctx.shadowBlur=4;ctx.lineWidth=2;
 ctx.rotate(Math.PI/4);const r=off?8:5;ctx.strokeRect(-r,-r,2*r,2*r);ctx.restore();
 if(choir&&!off&&z>16){
  const d=(objective.y-p.y)*5;
  ctx.save();ctx.font='600 13px "Cormorant Garamond",Georgia,serif';ctx.textAlign='center';ctx.fillStyle='#ffedc4';ctx.shadowColor='#00111d';ctx.shadowBlur=4;
  ctx.fillText(Math.abs(d)>8?(d>0?'Rise ':'Dive ')+Math.round(Math.abs(d))+' m':'',width*.5+u,height*.49+v+24);ctx.restore();
 }
 if(off||objective.z<p.z-1){
  ctx.save();ctx.fillStyle='#fff3c4';ctx.font='bold 14px "Cormorant Garamond",Georgia,serif';ctx.textAlign='center';ctx.shadowColor='black';ctx.shadowBlur=4;
  ctx.fillText(objective.z<p.z-1?'S · Back':Math.abs(objective.y-p.y)>3?(objective.y>p.y?'Rise':'Dive'):bearing(objective.x-p.x,objective.z-p.z),width*.5+u/k,height*.49+v/k+29);
  ctx.restore();
 }
}
for(let i=0;i<35;i++){
 const b=document.createElement('i'),size=2+random(i+10)*8;
 b.style.cssText='left:'+random(i)*100+'%;width:'+size+'px;height:'+size+'px;animation-duration:'+(13+random(i+91)*23)+'s;animation-delay:-'+random(70+i)*36+'s';
 byId('plankton').append(b);
}
const book=byId('guideBook');
function page(tag,name,content,actions,required=false){
 keys.clear();cancelFire();releaseHelm();
 book.innerHTML=(required?'':'<button id="dismiss" class="icon-btn" aria-label="Close">×</button>')+'<small>'+tag+'</small><h2>'+name+'</h2>'+content+'<section></section>';
 delete book.dataset.view;book.onkeydown=null;
 localizeTree(book);
 if(!required)byId('dismiss').onclick=()=>book.close();
 book.oncancel=e=>{if(required)e.preventDefault()};
 actions.forEach(([label,action],i)=>{
  const b=document.createElement('button');b.type='button';if(!i)b.className='primary';b.textContent=localize(label);b.onclick=()=>{book.close();action?.()};book.querySelector('section').append(b);
 });
 if(!book.open)book.showModal();
}
byId('controls').onclick=byId('guideBtn').onclick=()=>page('FIELD GUIDE','How to play',
 '<p>Follow the gold diamond. H turns toward your objective. Send an echo with P to identify enemies and earn XP. Open the Pack for gear and skills, and the Journal for the enemy atlas. Reach the surface to refill your air.</p>'+
 [['Swim','W A S D'],['Rise / dive','Space / C'],['Interact / sonar','E / P'],['Tide shot · hold to charge','F or left click'],['Lock a visible target (200 m) / cycle','L'],['Turn toward target','Tab / middle click'],['Tail whip','T'],['Sprint (no fight) / dodge (in a fight)','Shift'],['Swim boost','R'],['Change rig','Q'],['Look around','Mouse (click to capture) / Z X / right drag · V to centre'],['Mote · companion training','G'],['Pack / journal / map','I / N / M'],['Pause / mute','Esc / B']].map(([a,b])=>'<article>'+a+'<b>'+b+'</b></article>').join(''),[['Close']]);
byId('home').onclick=()=>{
 if(choir)saveChoir();else saveCampaign(true);
 choir=null;reset();overlay('menu');
};
byId('logBtn').onclick=()=>{if(mode==='pause')overlay('play');openJournal()};
function confirmNew(){
 page('LOWMARKET','Start over?','<p>A new voyage replaces your Lowmarket checkpoint. The Lost Choir has a separate save.</p>',[['Continue campaign',loadCampaign],['Start over',()=>{newVoyage();overlay('play')}]]);
}
const songs=[
 ['The first whistle','GSHGMHG','A calf is tapping the underside of a ferry bell. Three notes, over and over. You remember the fourth.','She has your mother’s laugh. She says the ferries left twelve families behind.'],
 ['Glass orchard','SHWGMHS','Glass sponges keep the last sounds they hear. Find the gardeners who planted them.','A gardener presses a seed into your scarf. It hums in your father’s voice.'],
 ['The red passage','WRGFSHM','A courier carried the names of the missing through this canyon. Follow his red lanterns.','The courier did not run away. He went back for the names no one had written down.'],
 ['Salt nursery','HMSWHFG','The nursery drifts without a keeper. Guide the small ones past the stinging bells.','All six calves know the same lullaby. None remembers who sang it.'],
 ['Midnight relay','SGFRMSW','The old telephone lines still carry a pulse at midnight. Answer before the current bends.','A voice says “Sola” and waits. The cable has been cut for years.'],
 ['The bone arches','WGHFSRM','A great rib cage catches the tide like an organ. Find the missing bass line.','Your father made an instrument of the bones. He tuned it to the sound of home.'],
 ['The drifting court','RFMSHWR','The court called every lost family a deserter. Swim the route they claimed was safe.','The first gate points the wrong way. Someone moved it after the last ferry.'],
 ['Blue fire','FWSGHMF','A vent burns cold beneath an empty station. Its keeper still tends the lamps.','She lights a lamp for every boat that never came. Tonight she puts one out.'],
 ['The mirror school','MHWRGSM','Two pods sing the same phrase in reverse. Find where the two songs meet.','The second pod is an echo. The first is swimming beside you.'],
 ['Silent weather','WSRFMHW','The storm drowned the high notes. Lead the stragglers by the low ones.','Above the storm, a dozen small voices try out the last note together.'],
 ['The far crossing','HRFWMSR','Your mother marked a channel with threads of red wool. Most have faded. Follow what remains.','At the end of the thread is a knot tied exactly like the one at your throat.'],
 ['Home in twelve parts','SMWFHRFM','There is no ferry coming. Carry each voice across the final reach and give the water a new song.','The calves answer first. Then the gardeners, the keeper, the courier. In the gap where your parents once sang, you hear your own voice.']
];
const names={G:'Lantern slalom',S:'Echo soundings',H:'Ferry the calves',M:'Song of glass',W:'Stinging tide',R:'Courier run',F:'Break the blockade'};
const rules={G:'Swim into each golden hoop. Use Space and C to match its height.',S:'Send an echo (P) within 40 m of each pearl and listen for its reply.',H:'Meet each calf, then take it to a green sanctuary. Slow down if it falls behind.',M:'Reach the chime and press E. Repeat the phrase on the three shells.',W:'Slip past the red bells. Dodge through a sting with Shift.',R:'Race through the hoops and boost with R. Beat the par time for extra pearls.',F:'Approach each patrol. Lock with L, hold F and release. Shift dodges a lunge.'};
const keyChoir='beluga-choir-1';
function savedChoir(){try{const a=JSON.parse(localStorage.getItem(keyChoir));if(!(songs[a?.song]||a?.song===12))return null;return typeof cleanChoir==='function'?cleanChoir(a):a}catch{return null}}
function saveChoir(){
 if(!choir)return;
 const {song,leg,gift,seconds,medals}=choir;
 const data={savedAt:Date.now(),mote:moteSave(),song,leg,gift,seconds,medals,xp,ranks,inventory,pearls,vitality};
 try{localStorage.setItem(keyChoir,JSON.stringify(data));return data;}catch{announce('Save unavailable on this device');return null;}
}
function scoreLine(n){return '<div class="songs">'+songs.map((s,i)=>'<i class="'+(i<n?'sung':'')+'"></i>').join('')+'</div>'}
function intro(a){
 const n=a?.song||0;
 if(n===12){page('12 VOICES RECOVERED','The Lost Choir',scoreLine(12)+'<p>'+songs[11][3]+'</p><p>'+Math.floor(a.seconds/60)+' minutes at sea · '+a.medals+' courier medals</p>',[['Return to title'],['Replay from start',()=>startChoir(null)]]);return}
 const [title,order,story]=songs[n];
 page('THE LOST CHOIR　 /　 '+(n+1)+' OF 12',title,scoreLine(n)+'<p>'+story+'</p><p><b>'+names[order[a?.leg||0]]+'</b> · '+rules[order[a?.leg||0]]+'</p><p>WASD to swim · Space to rise · C to dive · N for the chart. Each stage saves separately from the Lowmarket.</p>',[[a?'Resume expedition':'Begin expedition',()=>startChoir(a)]]);
}
byId('choir').onclick=()=>intro(savedChoir());
function startChoir(a){
 if(!audio&&window.AudioContext)audio=new AudioContext();
 audio?.resume().then(startAmbience).catch(()=>{});
 choir=null;reset();
 if(a){xp=a.xp;ranks=a.ranks;inventory=a.inventory;pearls=a.pearls;vitality=a.vitality}
 else{inventory.salve=2;inventory.air=1}
 choir={song:0,leg:0,gift:-1,seconds:0,medals:0,...a};
 restoreMote(a?.mote);overlay('play');buildLeg();saveChoir();
}
function buildLeg(){
 const c=choir,n=c.song;
 c.order=songs[n][1];c.kind=c.order[c.leg];c.index=0;c.age=0;c.sweep=0;c.shock=null;c.calf=null;c.nodes=[];c.done=false;
 c.seed=71*n+19*c.leg+138;c.base=1000+4000*n+c.leg*510;
 const count={G:12,S:8,H:10,M:4,W:12,R:14,F:5}[c.kind];
 const depth=[36,67,26,54,79,31,61,22,71,52,34,58][n];
 for(let i=0;i<count;i++){
  const t=i*1.48+c.seed,k=c.kind;
  c.nodes.push({x:1000+Math.sin(t)*(k==='M'?7:12+n*.7),y:depth+(random(t)-.5)*(k==='M'?10:24),z:c.base+(i+1)*({G:35,S:44,H:38,M:56,W:32,R:33,F:53}[k])});
 }
 c.par=58;resetSwim();
 if(!preferences.motion&&canvas.animate)byId('hud').animate([{opacity:.2},{opacity:1}],{duration:580});
 announce(names[c.kind]+' · '+rules[c.kind],6);
}
function resetSwim(){
 const c=choir,a=c.nodes[c.index-1]||{x:1000,y:c.nodes[0].y,z:c.base};
 Object.assign(p,spawn,{x:a.x,y:a.y,z:a.z});
 Object.assign(cam,{x:p.x,y:p.y+4,z:p.z-11.8});Object.assign(buddy,{x:p.x+1,y:p.y,z:p.z});
 enemies=[];lock=null;shots=[];cutterRounds=[];inkClouds=[];healthDrops=[];clearSurf();swimWake=[];airBubbles=[];splashes=[];particles=[];
 manualPitch=manualYaw=viewYaw=0;viewPitch=.34;airborne=false;boost=dodge=0;breath=1;health=vitality;stamina=100;pingWait=0;hurt=0;cancelFire();
 resetMote();spawnPatrol();updateHud();
}
function restartLeg(){
 if(choir.kind==='H'&&choir.index%2)choir.index--;
 choir.calf=null;resetSwim();announce('Regrouped at the last lantern',2);
}
function spawnPatrol(){
 const c=choir;
 if(c.kind!=='F')return;
 const a=c.nodes[c.index],count=c.index===4?1:c.song>5?2:1;
 for(let i=0;i<count;i++){
  const kind=c.index===4?(c.song>6?'monsterfish':'orca'):['shark','barracuda','diver','octopus','piranha'][(c.index+i+c.song)%5];
  const hp=c.index===4?10+c.song:3+Math.floor(c.song/4);
  const x=a.x+i*3;
  enemies.push({...a,x,kind,hp,maxHp:hp,sentinel:true,homeX:x,homeY:a.y,homeZ:a.z,angle:Math.PI,flash:0,cool:.7,wind:0,lunge:0,ax:0,ay:0,az:0});
 }
}
function showScore(){
 const c=choir;
 if(!c||c.done)return;
 page('THE LOST CHOIR　 /　 '+(c.song+1)+' OF 12',songs[c.song][0],scoreLine(c.song)+'<p>'+rules[c.kind]+'</p>'+[...c.order].map((v,i)=>'<article>'+names[v]+'<b>'+(i<c.leg?'Complete':i===c.leg?'In progress':'')+'</b></article>').join('')+'<p>Gift · '+(['Shell','Current','Voice'][c.gift]||'None')+'　 A healing salve costs 3 pearls.</p>',[['Resume'],['Buy salve',()=>{if(pearls>=3){pearls-=3;inventory.salve++;saveChoir();updateHud();announce('Salve added to your pack')}else announce('Need 3 pearls')}],['Restart stage',buildLeg]]);
}
function choirGoal(){
 const c=choir,a=c.nodes[c.index]||p;
 let label={S:'Echo pearl · P',H:c.calf?'Lead the calf home':'Find the calf',M:'Listen at the chime · E',F:'Clear the patrol · L / F',G:'Follow the lanterns',W:'Avoid red bells',R:'Courier · '+Math.max(0,Math.ceil(c.par-c.age))+' s'}[c.kind];
 const foe=enemies.find(e=>e.hp);
 return {...(foe||a),label:label+'　'+Math.min(c.index+1,c.nodes.length)+' / '+c.nodes.length};
}
function answerCall(){
 const c=choir;
 if(c.kind!=='M'||!near(c.nodes[c.index],6)){announce(rules[c.kind],3);return}
 const notes=Array.from({length:3+c.index+Math.floor(c.song/5)},(_,i)=>Math.floor(random(c.seed+c.index*37+i)*3));
 let step=0,token=0;
 const sound=i=>tone([294,370,440][i],[294,370,440][i],.5,.14);
 const titles=['Low','Middle','High'];
 function melody(){
  page('SONG OF GLASS','Answer the call','<p id="listen">Listen</p><p>Repeat the notes in order. Replay as often as needed.</p><p id="heard"></p>',[...titles.map((s,i)=>[s,()=>{}]),['Replay',()=>{}]]);
  const buttons=[...book.querySelectorAll('section button')];
  function play(){
   step=0;const ticket=++token;
   byId('heard').textContent='';buttons.forEach(b=>b.disabled=true);
   notes.forEach((v,j)=>setTimeout(()=>{if(ticket!==token||!book.open||!byId('listen'))return;
    byId('listen').textContent=(j+1)+' / '+notes.length+'　'+titles[v];sound(v)},j*720));
   setTimeout(()=>{if(ticket!==token||!book.open||!byId('listen'))return;byId('listen').textContent='Your turn';buttons.forEach(b=>b.disabled=false)},notes.length*720);
  }
  buttons[3].onclick=play;
  buttons.slice(0,3).forEach((b,i)=>b.onclick=()=>{
   sound(i);
   if(notes[step]!==i){step=0;byId('heard').textContent='Try again from the first note.';return}
   step++;byId('heard').textContent='◆ '.repeat(step);
   if(step===notes.length){book.close();nextNode()}
  });
  book.onclose=()=>{token++;book.onclose=null};play();
 }
 melody();
}
function nextNode(){
 const c=choir;
 if(c.done)return;
 const a=c.nodes[c.index];sparks(a.x,a.y,a.z,'#ffe197',18);tone(330+c.index*24,660,.33);
 if(c.kind==='H')c.calf=c.index%2?null:{...a};
 stamina=100;
 if(++c.index<c.nodes.length){enemies=[];spawnPatrol();updateObjective();return}
 c.done=true;
 const medal=c.kind==='R'&&c.age<=c.par;
 pearls+=medal?6:2;if(medal)c.medals++;
 gainXP(8);if(c.leg%3===2)inventory.salve++;
 if(++c.leg<c.order.length){
  saveChoir();buildLeg();announce((medal?'Courier medal · +6 pearls':'Stage saved · +2 pearls')+'　'+rules[c.kind],6);return;
 }
 const n=c.song++;c.leg=0;saveChoir();
 if(c.song===12){choir=null;reset();overlay('menu');intro(c);return}
 const choose=i=>{c.gift=i;saveChoir();buildLeg()};
 page('VOICE RECOVERED　 /　 '+c.song+' OF 12',songs[n][0],scoreLine(c.song)+'<p>'+songs[n][3]+'</p><p><b>Next · '+songs[c.song][0]+'</b></p><p>'+songs[c.song][2]+'</p><p>Choose an active gift for the next expedition. Shell extends protection after a hit. Current adds 12% speed. Voice adds 35% damage.</p>',[['Shell',()=>choose(0)],['Current',()=>choose(1)],['Voice',()=>choose(2)]],true);
}
function bell(a,i){
 const angle=time*(.85+choir.song*.045)+i*2.09;
 return {x:a.x+Math.cos(angle)*3.7,y:a.y+Math.sin(angle)*3.7,z:a.z-2.5};
}
function advanceChoir(dt){
 const c=choir;if(c.done)return;
 c.seconds+=dt;c.age+=dt;
 const a=c.nodes[c.index];
 if(c.kind==='G'||c.kind==='R'){
  for(let i=c.index;i<Math.min(c.index+4,c.nodes.length);i++){
   const q=c.nodes[i];q.anchor??=q.x;
   q.x=q.anchor+(c.song+1)*.47*Math.sin(c.age*(.54+c.song*.052)+i);
  }
 }
 if(c.kind==='W')for(let i=0;i<3;i++)if(near(bell(a,i),2.25)&&!hurt&&!dodge){damage();return}
 if(c.kind==='F'){
  const boss=enemies.find(e=>e.hp&&e.maxHp>=10);
  if(boss&&near(boss,18)){
   boss.charge=(boss.charge||0)+dt;
   if(boss.charge>5.3){
    boss.charge=0;c.shock={x:boss.x,y:boss.y,z:boss.z,r:0};
    tone(140,54,.73);announce('Shockwave · Dodge or rise',1.6);
   }
  }
  if(c.shock){
   const w=c.shock;w.r+=dt*6;
   if(!w.hit&&Math.abs(p.y-w.y)<2.5&&Math.abs(Math.hypot(p.x-w.x,p.z-w.z)-w.r)<.8){w.hit=true;damage()}
   if(w.r>24)c.shock=null;
  }
  if(!enemies.some(e=>e.hp)){
   if(loot.length){
    if(!c.sweep)c.sweep=2.4;
    c.sweep-=dt;
    if(c.sweep>0)return;
    for(const d of [...loot])moteCollect(d,true);
   }
   c.sweep=0;nextNode();
  }return
 }
 if(c.kind==='S'){
  if(pulse&&pulse!==c.lastPulse&&Math.hypot(pulse.x-a.x,pulse.y-a.y,pulse.z-a.z)<8){
   c.lastPulse=pulse;pingWait=0;nextNode();
  }return;
 }
 if(c.kind==="M")return;
 if(c.calf){
  const b=c.calf,d=Math.hypot(b.x-p.x,b.y-p.y,b.z-p.z);
  if(d>1.8)for(const k of ['x','y','z'])b[k]+=(p[k]-b[k])*Math.min(1,dt*(d>10?12:7)/d);
  if(d>6){if(near(a,5)&&toastTimer<=0)announce('Wait for the calf',1);return}
 }
 if(near(a,c.kind==='W'?2.8:3.6))nextNode();
}
function drawCalf(a){
 const {x,y,z}=a,beat=Math.sin(time*4+z);
 const skin=['#f0fbff','#a3cddb','#679bb0'];
 mesh(x,y,z,.46,.46,1.05,skin,0,14);
 mesh(x,y+.13,z+.69,.41,.41,.48,skin,0,12);
 mesh(x,y+beat*.14,z-.85,.25,.23,.7,skin,0,10);
 for(const s of [-1,1]){
  mesh(x+s*.34,y+beat*.27,z-1.4,.48,.07,.25,skin,.3*s,9);
  mesh(x+s*.49,y-.16,z,.32,.075,.15,skin,.52*s,9);
  mesh(x+s*.38,y+.12,z+.74,.06,.06,.06,['#021626'],0,7);
 }
}
function drawChoir(){
 const c=choir;
 const palette=[['#236573','#17495c','#306e7c'],['#585179','#383e68','#676084'],['#34645c','#184b56','#4b8174'],['#79485d','#493c56','#805c6b']][c.song%4];
 const tint=['#80f7dc','#eeacf5','#b9ff93','#ffba82'][c.song%4];
 const bed=c.nodes[0].y-21;
 for(let j=Math.floor((cam.z-c.base)/16);j<(cam.z-c.base)/16+10;j++){
  const z=c.base+j*16;
  for(const side of [-1,1]){
   const seed=j*57+side+c.seed,x=1000+side*(27+random(seed)*12),h=bed+random(seed+7)*36;
   if(!attends(x,h/2,z,h/2+10,180))continue;
   if(c.song%3===0){
    tower(x,0,z,5,h,palette,7,1.4);
    tower(x,h,z,5.7,.6,palette,8);
    for(let k=0;k<4;k++)mesh(x-side*5,h-k*4-1,z,.2,.7,.41,[tint],0,6,surface.light);
   }else if(c.song%3===1){
    solid(x,bed-6,z,8,9,13,palette,8);
    for(let k=0;k<5;k++){
     const q=x+k*1.6-4,r=h+Math.sin(k+j)*5;
     branch([q,bed-4,z],[q-side*3,r,z+2],1.5,.12,palette[2],6);
     mesh(q-side*3,r,z+2,.38,.61,.38,[tint],0,7,surface.light);
    }
   }else{
    for(let k=0;k<6;k++){
     const q=k*.192,next=q+.192,pt=t=>[x-side*23*(1-Math.cos(t)),bed-11+Math.sin(t)*39,z];
     branch(pt(q),pt(next),2-k*.26,1.74-k*.26,palette[2],7);
    }
   }
   if(Math.abs(z-p.z)<46)for(let k=0;k<7;k++){
    const f=time*.48+seed,u=x-side*(13+6*Math.sin(f)+k*.73),v=bed+14+Math.sin(f+k)*1.9;
    mesh(u,v,z+k*.6,.43,.14,.1,[tint,palette[2]],0,6);
    mesh(u+.44,v,z+k*.6+.09*Math.sin(time*10+k),.17,.19,.04,[palette[2]],0,5);
   }
  }
 }
 if(c.shock)drawPressureRing(c.shock.x,c.shock.y,c.shock.z,c.shock.r,true,'#ff746acc');
 if(c.calf)drawCalf(c.calf);
 for(let j=c.index;j<Math.min(c.index+4,c.nodes.length);j++){
  const a=c.nodes[j],{x,y,z}=a,active=j===c.index;
  if(!attends(x,y,z,8,150))continue;
  const color=active?(c.calf?'#7cffbd':'#ffdb88'):'#5ac2d6';
  const r=c.kind==='W'?2.8:3.6;
  for(let i=0;i<36;i++){
   const point=(u,d)=>[x+Math.sin(u)*d,y+Math.cos(u)*d,z];
   const u=TAU*i/36,v=u+.16;
   polygon([point(u,r),point(v,r),point(v,r+.19),point(u,r+.19)],color,null,null,surface.light);
   if(active&&i%6===0)mesh(...point(u+time*.6,r+.44),.14,.14,.14,['#fff8d6'],0,6,surface.light);
  }
  if(c.kind==='H'&&j%2===0)drawCalf(a);
  if(c.kind==='S'||c.kind==='M'){
   const bob=Math.sin(time*2)*.35;
   mesh(x,y+bob,z,.8,.8,.8,['#fffde2',tint],0,14,surface.light);
   drawPressureRing(x,y+bob,z,1.2+Math.sin(time)*.3,false,'#90ffeca1');
  }
  if(c.kind==='W')for(let i=0;i<3;i++){
   const b=bell(a,i);
   mesh(b.x,b.y,b.z,1.42,.88,1.42,['#ff935f','#fa4d61','#c2316c'],0,11,surface.light);
   for(let k=-2;k<=2;k++)branch([b.x+k*.45,b.y,b.z],[b.x+k*.45+Math.sin(k+time*3)*.4,b.y-2,b.z],.08,.03,'#ff7487',4);
  }
 }
 if(pulse&&pulse.age<1.6)drawPressureRing(pulse.x,pulse.y,pulse.z,pulse.age*30,false,'#91fff6a8');
}
// Project the infinite sea plane in screen space on canvas-only devices.
// Tileable multi-frequency slope field. Sample in world space so turning the
// camera doesn't drag the wave pattern along with the player.
const wind=new Float32Array(512*512);
for(let y=0;y<512;y++)for(let x=0;x<512;x++){
 const a=x*TAU/512,b=y*TAU/512;
 wind[y*512+x]=.41*Math.sin(3*a+5*b+1.8*Math.sin(4*a-b))+.27*Math.cos(8*b-5*a+2*Math.cos(2*b+6*a))+.16*Math.sin(17*b+9*a+3*Math.sin(6*a-5*b))+.11*Math.cos(29*b-17*a+2*Math.sin(11*a+7*b))+.07*Math.sin(41*a+53*b+4*Math.cos(18*a-b));
}
function windAt(x,y){
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=(j&511)<<9,b=((j+1)&511)<<9,l=i&511,r=(i+1)&511;
 return (wind[a+l]*(1-u)+wind[a+r]*u)*(1-v)+(wind[b+l]*(1-u)+wind[b+r]*u)*v;
}
let waveCanvas,waveImage;
function paintSea(){
 const h=height*.49-focal*pitchSin/Math.max(.1,pitchCos),top=cam.y>=seaLevel;
 const t=preferences.motion?0:time,day=daylight(),alt=Math.max(.35,Math.abs(cam.y-seaLevel));
 const start=top?Math.max(0,Math.floor(h)):0,end=top?height:Math.min(height,Math.ceil(h));
 if(end<=start||(!top&&alt>55)||typeof ImageData==='undefined')return;
 const w=Math.min(width,preferences.quality==='fast'?384:preferences.quality==='sharp'?1100:576),rows=Math.ceil((end-start)*w/width);
 if(!waveCanvas)waveCanvas=document.createElement('canvas');
 if(waveCanvas.width!==w||waveCanvas.height!==rows||!waveImage){
  waveCanvas.width=w;waveCanvas.height=rows;waveImage=new ImageData(w,rows);
 }
 const pixels=waveImage.data,light=.5+.34*Math.cos((dayPhase()-.25)*TAU)-.1*Math.sin(viewYaw);
 for(let y=0;y<rows;y++){
  const dy=Math.max(.5,Math.abs(start+(y+.5)*(end-start)/rows-h)),d=alt*focal/(dy*pitchCos);
  const ahead=d/pitchCos+(top?-1:1)*alt*pitchSin/pitchCos;
  const step=d*width/w/focal,fade=Math.min(1,dy/(height*.085)),f=Math.min(1,dy/height);
  let u=(cam.x+ahead*yawSin-step*w*.5*yawCos)*36,v=(cam.z+ahead*yawCos+step*w*.5*yawSin)*36;
  for(let x=0;x<w;x++,u+=step*yawCos*36,v-=step*yawSin*36){
   const n=windAt(u+t*13,v+t*23)+.55*windAt(v*1.72-t*18,u*1.72+t*11);
   const rip=windAt(u*4-t*36,v*4+t*19);
   const s=(n+.32*rip)*fade;
   const q=(x/w-light+.055*s)/(.034+f*.23);
   const shine=1/(1+q*q),spec=Math.max(0,s+.12);
   const lum=(1-f)*(.46+.54*day),l=lum*(.74+.59*s)+.14*s;
   const sun=shine*(36+spec**4*660)*(1-.66*f);
   const i=(y*w+x)*4;
   if(top){
    pixels[i]=4+42*l+sun;pixels[i+1]=29+106*l+sun*.98;pixels[i+2]=46+139*l+sun*.92;pixels[i+3]=255;
   }else{
    pixels[i]=62+110*s+sun;pixels[i+1]=171+85*s+sun;pixels[i+2]=199+69*s+sun;pixels[i+3]=Math.min(230,fade*(165+98*s)*Math.exp(-alt*.047));
   }
  }
 }
 waveCanvas.getContext('2d').putImageData(waveImage,0,0);
 ctx.drawImage(waveCanvas,0,start,width,end-start);
}
function sleepySea(){
 document.body.classList.toggle('still',preferences.motion);
}
sleepySea();byId('settings').addEventListener('input',sleepySea);
