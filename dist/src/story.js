'use strict';
// Story beats owned by the campaign flow. Mote is not given at the start: he is hiding in a wreck pocket
// near the spawn, whistling. Until the player frees him (E), he is not drawn, updated or listed in the HUD.
const moteNook={x:-7.5,y:-2.4,z:4,name:'Mote'};
const moteStory={freeing:0,whistle:0,hinted:false,echoed:false};
function moteNookTarget(){return !moteHere()&&!moteStory.freeing&&chapter<0&&near(moteNook,2.7);}
// Called instead of the companion tick while Mote has not been found. Sola still gathers drops herself.
function moteAbsent(dt){
 for(let i=loot.length-1;i>=0;i--)if(near(loot[i],1.05))moteCollect(loot[i],false);
 if(lostPearls&&near(lostPearls,1.25))moteCollect(lostPearls,false);
 if(health<vitality)for(const d of healthDrops)if(!d.collected&&near(d,1.35))moteCollect(d,false);
 mote.flash=Math.max(0,mote.flash-dt);
 if(typeof tutorialActive!=='undefined'&&tutorialActive)return;
 mote.beat+=dt*4;mote.phase+=dt;
 buddy.x=moteNook.x;buddy.z=moteNook.z;buddy.y=moteNook.y+.15+.05*Math.sin(mote.phase*2);
 if(moteStory.freeing){advanceMoteRescue(dt);return;}
 const d=Math.hypot(moteNook.x-p.x,moteNook.y-p.y,moteNook.z-p.z);
 if(d<44&&(moteStory.whistle-=dt)<=0){
  moteStory.whistle=d<14?3.2:5.5;
  waterSound(moteNook,1280,1790,.24,.11,true);waterSound(moteNook,1790,1420,.2,.08,true,.3);
 }
 if(!moteStory.hinted&&d<16&&chapter<0){
  moteStory.hinted=true;announce(mt('A thin whistle comes from the wreck','Ein dünnes Pfeifen dringt aus dem Wrack'),4);
 }
}
// A short scene: the net is cut, the lanternfish tumbles out, circles Sola once and joins her.
function findMote(){
 if(moteHere()||moteStory.freeing)return;
 moteStory.freeing=.001;
 announce(mt('A tiny lanternfish is tangled in the torn net · Hold still, little light.','Ein winziger Laternenfisch hängt im zerrissenen Netz · Halt still, kleines Licht.'),4);
 sparks(moteNook.x,moteNook.y,moteNook.z,'#8defef',10);
 tone(520,780,.3,.05);
}
function advanceMoteRescue(dt){
 const before=moteStory.freeing;moteStory.freeing+=dt;
 const t=moteStory.freeing;
 // The glow tumbles round Sola during the scene.
 const a=t*3.2,r=1.2+.5*Math.sin(t*1.7);
 buddy.x=moteNook.x+(p.x-moteNook.x)*Math.min(1,t/1.6)+Math.cos(a)*r*Math.min(1,t);
 buddy.z=moteNook.z+(p.z-moteNook.z)*Math.min(1,t/1.6)+Math.sin(a)*r*Math.min(1,t);
 buddy.y=moteNook.y+.3+(p.y-moteNook.y)*Math.min(1,t/1.6)+.3*Math.sin(t*4);
 if(before<.9&&t>=.9){sparks(moteNook.x,moteNook.y,moteNook.z,'#ffe5a2',16);tone(660,990,.25,.05);}
 if(before<1.4&&t>=1.4)tone(880,1320,.3,.05);
 if(t>=2.1)finishMoteRescue();
}
function finishMoteRescue(){
 moteStory.freeing=0;
 setMoteFound(true);
 resetMote();
 mote.flash=2.6;mote.receipt=mt('Mote joins you','Mote schließt sich dir an');
 sparks(p.x,p.y,p.z,'#8defef',22);
 for(const [hz,end,delay] of [[523,659,0],[659,784,.12],[784,1046,.24],[1046,1318,.4]]){
  if(typeof setTimeout==='function')setTimeout(()=>tone(hz,end,.32,.05),delay*1000);else if(!delay)tone(hz,end,.32,.05);
 }
 gainXP(15);
 announce(mt('Mote joins you · G opens his menu. He fetches pearls and hearts you cannot reach.','Mote schließt sich dir an · G öffnet sein Menü. Er holt Perlen und Herzen, die du nicht erreichst.'),7);
 if(route==='mote')route='';
 updateHud();saveCampaign();
}
function drawMoteNook(){
 if(moteHere()||!attends(moteNook.x,moteNook.y,moteNook.z,4,70))return;
 const {x,y,z}=moteNook,t=preferences.motion?0:time;
 const wood=['#6a5340','#4e3b2e','#2d241d'],net='#9bb8a6';
 // Broken skiff: four ribs and a keel plank half sunk in silt.
 branch([x-1.5,y-.55,z-.8],[x+1.6,y-.5,z-.7],.09,.07,wood[1],6,surface.stone);
 for(let i=0;i<5;i++){
  const u=x-1.2+i*.62,lean=(i%2?.18:-.12);
  branch([u,y-.55,z-.75],[u+lean,y+.55+.12*Math.sin(i*2.3),z-.72+lean*.5],.075,.05,wood[i%2],6,surface.stone);
 }
 mesh(x+.2,y-.64,z-.1,2.0,.18,1.1,['#5d5148','#3f362f'],.2,10,surface.sand);
 // Torn net draped over the nook.
 for(let i=0;i<6;i++){
  const a=i*TAU/6+.4,r=.8;
  branch([x+Math.cos(a)*r,y+.55,z+Math.sin(a)*r*.7],[x+Math.cos(a+.9)*r*.5,y-.1+.05*Math.sin(t+i),z+Math.sin(a+.9)*r*.35],.014,.012,net,4,surface.cloth);
 }
 // The trapped light.
 const pulse=.5+.5*Math.sin(t*3.1);
 mesh(x,y,z,.17+.02*pulse,.14,.3,['#bff7f2','#6ad6dc','#2d8d9f'],t*.7,10,surface.skin);
 mesh(x,y+.36,z+.2,.06+.03*pulse,.06+.03*pulse,.06+.03*pulse,['#fffbd8'],0,8,surface.light);
 drawPressureRing(x,y-.5,z,.7+.18*pulse,false,'#8defef66');
}
