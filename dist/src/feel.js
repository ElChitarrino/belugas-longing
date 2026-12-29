'use strict';
// Game-feel overlays (v113): damage numbers over struck foes and the level-up banner.
// combat.js hit() calls popDamage(); feelTick() in presentation.js calls showLevelBanner() on a level change;
// render() draws both through drawFeelOverlay() in CSS-pixel UI space.
const damagePops=[],damagePopLimit=12,damagePopLife=.9;
// Enemy hp is counted in hearts (0.4 to 60); the pop shows tenths so light and heavy hits read apart.
function damageLabel(damage){return String(Math.max(1,Math.round(damage*10)));}
function popDamage(enemy,damage,edge=1){
 if(!(damage>0)||!enemy||preferences.damageNumbers!==true)return;
 const kind=!enemy.hp?'kill':edge>=1.25?'edge':levelGap(enemy)>=5?'resist':'hit';
 damagePops.push({x:enemy.x,y:enemy.y+.9,z:enemy.z,text:damageLabel(damage),kind,age:0,drift:(Math.random()-.5)*14});
 if(damagePops.length>damagePopLimit)damagePops.shift();
}
const damagePopInk={hit:'#f4fbf8',edge:'#ffd36b',kill:'#ffb07a',resist:'#9aa8b0'};
function drawDamagePops(){
 if(!damagePops.length)return;
 const base=Math.round(Math.max(13,Math.min(26,height*.022)));
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
 for(const pop of damagePops){
  const mark=onScreen(pop.x,pop.y,pop.z);
  if(!mark)continue;
  const t=pop.age/damagePopLife,calm=!!preferences.motion;
  const swell=calm?1:1+.35*Math.max(0,1-pop.age/.12);
  const size=Math.round(base*(pop.kind==='kill'?1.3:pop.kind==='edge'?1.15:pop.kind==='resist'?.85:1)*swell);
  const rise=calm?0:base*2.1*(1-(1-t)*(1-t));
  ctx.globalAlpha=Math.min(1,(1-t)/.35);
  ctx.font='700 '+size+'px "Cormorant Garamond",Georgia,serif';
  ctx.lineWidth=Math.max(2,size*.2);ctx.strokeStyle='#04161ee6';
  const x=mark[0]+(calm?0:pop.drift*t),y=mark[1]-rise;
  ctx.strokeText(pop.text,x,y);ctx.fillStyle=damagePopInk[pop.kind];ctx.fillText(pop.text,x,y);
 }
 ctx.restore();
}
// ---------- level-up banner ----------
const levelBanner={on:false,age:0,level:1,health:0,points:0,life:3.4};
function showLevelBanner(lv,gained){
 Object.assign(levelBanner,{on:true,age:0,level:lv,health:gained,points:typeof skillPoints==='function'?skillPoints():0});
}
function drawLevelBanner(){
 const b=levelBanner;if(!b.on)return;
 const calm=!!preferences.motion,t=b.age;
 const fadeIn=Math.min(1,t/.35),fadeOut=Math.min(1,(b.life-t)/.6),alpha=Math.max(0,Math.min(fadeIn,fadeOut));
 const cx=width*.5,cy=height*.25,size=Math.round(Math.max(30,Math.min(64,height*.06)));
 const spread=calm?1:1-Math.pow(1-Math.min(1,t/.6),3);
 ctx.save();ctx.globalAlpha=alpha;ctx.textAlign='center';ctx.textBaseline='middle';
 reserveHud(cx-size*4,cy-size*1.1,size*8,size*2.4);
 // A soft pearl glow behind the title.
 const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,size*3.4);
 glow.addColorStop(0,'#ffe9a845');glow.addColorStop(1,'#ffe9a800');
 ctx.fillStyle=glow;ctx.fillRect(cx-size*3.4,cy-size*3.4,size*6.8,size*6.8);
 // Two brass rules that sweep out from the centre, ending in small wave crests.
 const reach=size*3.1*spread;
 ctx.strokeStyle='#e6c987';ctx.lineWidth=Math.max(1,size/34);
 for(const s of [-1,1]){
  ctx.beginPath();ctx.moveTo(cx+s*size*.15,cy-size*.62);ctx.lineTo(cx+s*reach,cy-size*.62);ctx.stroke();
  ctx.beginPath();ctx.moveTo(cx+s*size*.15,cy+size*.5);ctx.lineTo(cx+s*reach,cy+size*.5);ctx.stroke();
  const ex=cx+s*reach;
  ctx.beginPath();ctx.arc(ex,cy-size*.62,size*.07,0,Math.PI*2);ctx.fillStyle='#ffe9a8';ctx.fill();
 }
 const rise=calm?0:(1-fadeIn)*size*.3;
 ctx.font='italic 600 '+Math.round(size*.34)+'px "Cormorant Garamond",Georgia,serif';
 ctx.fillStyle='#bfe6e0';ctx.fillText(preferences.language==='de'?'Stufe erreicht':'Level reached',cx,cy-size*.9+rise);
 ctx.font='700 '+size+'px "Cormorant Garamond",Georgia,serif';ctx.lineJoin='round';
 ctx.lineWidth=size*.12;ctx.strokeStyle='#04161e';
 const title=(preferences.language==='de'?'Stufe ':'Level ')+b.level;
 const ink=ctx.createLinearGradient(0,cy-size*.4,0,cy+size*.4);
 ink.addColorStop(0,'#fff6d6');ink.addColorStop(1,'#e2b25a');
 ctx.strokeText(title,cx,cy-size*.06+rise);ctx.fillStyle=ink;ctx.fillText(title,cx,cy-size*.06+rise);
 const de=preferences.language==='de';
 const parts=['+'+b.health+(de?' max. Gesundheit':' max health')];
 if(b.points>0)parts.push(b.points+(de?(b.points===1?' Fertigkeitspunkt':' Fertigkeitspunkte'):(b.points===1?' skill point':' skill points'))+' · I');
 ctx.font='600 '+Math.round(size*.36)+'px "Cormorant Garamond",Georgia,serif';ctx.lineWidth=size*.08;
 const line=parts.join('   ·   ');
 ctx.strokeText(line,cx,cy+size*.86);ctx.fillStyle='#e9f6f1';ctx.fillText(line,cx,cy+size*.86);
 ctx.restore();
}
function advanceFeelOverlay(dt){
 for(const pop of damagePops)pop.age+=dt;
 while(damagePops.length&&damagePops[0].age>=damagePopLife)damagePops.shift();
 if(levelBanner.on&&(levelBanner.age+=dt)>=levelBanner.life)levelBanner.on=false;
}
function drawFeelOverlay(){drawDamagePops();drawLevelBanner();}
function feelOverlayReset(){damagePops.length=0;levelBanner.on=false;}
