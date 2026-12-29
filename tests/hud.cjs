'use strict';
// HUD: heading tape (compass), world markers for echo finds, and markup facts for the left-hand cluster.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const html=read('index.html'),css=read('instruments.css');

// ---- Markup facts ----
assert(/<script src="src\/hud\.js"><\/script>/.test(html),'hud.js is loaded');
assert(/'src\/hud\.js'/.test(read('sw.js')),'hud.js is precached');
assert(html.indexOf('src/hud.js')>html.indexOf('src/presentation.js'),'hud.js loads after presentation.js');
assert(/id="leftRail"/.test(html)&&/class="leftcol"/.test(html),'left cluster exists');
const rail=html.slice(html.indexOf('id="leftRail"'),html.indexOf('id="courseRibbon"'));
for(const id of ['abilityBar','powerLine'])assert(rail.includes('id="'+id+'"'),id+' lives in the left rail');
const dock=html.slice(html.indexOf('id="moteDock"'),html.indexOf('id="leftRail"'));
assert(dock.indexOf('id="rigDial"')>=0&&dock.indexOf('id="rigDial"')<dock.indexOf('id="moteBtn"'),'suit dial sits above Mote in the dock');
const vitals=html.slice(html.indexOf('class="box vitals"'),html.indexOf('id="leftRail"'));
assert(!vitals.includes('id="abilityBar"')&&!vitals.includes('id="powerLine"'),'vitals box no longer carries them');
assert(!/#vigor\[data-full=true\][^{]*\{[^}]*display:\s*none/.test(html+css),'stamina is never hidden when full');
assert(/#vigor[^{]*\{[^}]*display:block/.test(css),'stamina is forced visible');
assert(/#healthBar i[^{]*\{[^}]*#d0383f[^}]*#ff6b5e/.test(css),'health bar is a red gradient');
assert(!/#healthBar i\{background:#ecc77d\}/.test(html),'gold health bar line is gone');
assert(/#hud \.vitals #healthBar\{height:12px\}/.test(html),'health bar is taller in the desktop layout');
assert(/id="headingTape"/.test(html)&&/id="tapeTrack"/.test(html)&&/id="headingValue"/.test(html),'heading tape markup');
assert(!/Shift · Dodge/.test(html),'bindings strip does not advertise Shift');
assert(/lowHealth/.test(css),'low-health pulse');

// ---- Load the game ----
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
// 1 heading to label mapping, both languages
const en=['N','NE','E','SE','S','SW','W','NW'],de=['N','NO','O','SO','S','SW','W','NW'];
for(let i=0;i<8;i++){
 assert.equal(compassLabel(i*45,'en'),en[i]);assert.equal(compassLabel(i*45,'de'),de[i]);
 assert.equal(compassLabel(i*45+22,'en'),en[i],'rounds to nearest');
 assert.equal(compassLabel(i*45-22+360,'en'),en[i]);
}
assert.equal(compassLabel(359,'en'),'N');assert.equal(compassLabel(-10,'en'),'N');
preferences.language='de';assert.equal(compassLabel(90),'O');preferences.language='en';assert.equal(compassLabel(90),'E');
// the tape agrees with the existing bearing() used for echo readouts
for(const [dx,dz] of [[0,1],[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1]])assert.equal(compassLabel(headingDeg(Math.atan2(dx,dz)),'en'),bearing(dx,dz));
assert.equal(headingDeg(0),0);assert.equal(headingDeg(Math.PI/2),90);assert(Math.abs(headingDeg(-Math.PI/2)-270)<1e-9);
assert(Math.abs(headingDeg(7*Math.PI)-180)<1e-9);
// 2 tape offset maths
assert.equal(headingDelta(350,10),20);assert.equal(headingDelta(10,350),-20);assert.equal(headingDelta(0,180),180);
assert.equal(tapeOffset(0,320),160-180*tapeScale);
for(const h of [0,45,90,200,359])assert.equal((h-tapeSpan[0])*tapeScale+tapeOffset(h,320),160,'heading sits under the centre');
// the visible window (+-67 degrees) stays inside the track for every heading
for(let h=0;h<360;h+=1){const lo=h-160/tapeScale,hi=h+160/tapeScale;assert(lo>=tapeSpan[0]&&hi<=tapeSpan[1])}
assert.equal(tapeMarkX(90,0,320),160-9,'clamped to the right edge');assert.equal(tapeMarkX(270,0,320),-(160-9));
assert.equal(tapeMarkX(10,0,320),10*tapeScale);assert.equal(tapeMarkX(355,5,320),-10*tapeScale);
assert.equal(tapeMarkEdge(90,0,320),1);assert.equal(tapeMarkEdge(270,0,320),-1);assert.equal(tapeMarkEdge(5,0,320),0);
const tape=tapeHtml('en'),tapeDe=tapeHtml('de');
assert(tape.includes('<b>NE</b>')&&!tape.includes('<b>NO</b>')&&tapeDe.includes('<b>NO</b>')&&tapeDe.includes('<b>O</b>'));
assert(tape.includes('<b>30</b>')&&!tape.includes('<b>45</b>'));
assert.equal((tape.match(/class="t card/g)||[]).length,2*8+1-0,'cardinal labels over two turns');
// the DOM follows the camera yaw
objective=null;byId('headingTape').clientWidth=320;
viewYaw=Math.PI/2;updateHeadingTape();
assert.equal(byId('headingValue').textContent,'090°');assert.equal(byId('headingName').textContent,'E');
assert.equal(byId('tapeTrack').style.transform,'translateX('+tapeOffset(90,320)+'px)');
preferences.language='de';viewYaw=Math.PI;updateHeadingTape();assert.equal(byId('headingName').textContent,'S');
viewYaw=-Math.PI*.75;updateHeadingTape();assert.equal(byId('headingValue').textContent,'225°');assert.equal(byId('headingName').textContent,'SW');
viewYaw=Math.PI/2;updateHeadingTape();assert.equal(byId('headingName').textContent,'O');
preferences.language='en';
// objective diamond at its bearing
Object.assign(p,{x:0,y:20,z:0});viewYaw=0;
objective={x:0,y:20,z:50,label:'t'};updateHeadingTape();
assert.equal(byId('courseDiamond').hidden,false);assert.equal(byId('courseDiamond').style.transform,'translateX(0px)');
assert.equal(byId('courseDiamond').textContent,'◆');assert(/m$/.test(byId('courseDistance').textContent));
objective={x:50,y:20,z:0,label:'t'};updateHeadingTape();
assert.equal(byId('courseDiamond').textContent,'▶','objective to the east is off the tape at heading 0');
objective={x:-50,y:20,z:0,label:'t'};updateHeadingTape();assert.equal(byId('courseDiamond').textContent,'◀');
objective={x:-50,y:20,z:50,label:'t'};updateHeadingTape();assert.equal(byId('courseDiamond').textContent,'◆','45 degrees left is still on the tape');
objective=null;updateHeadingTape();assert.equal(byId('courseDiamond').hidden,true);
}`,sandbox);

// ---- Markers ----
vm.runInContext(`{
clearMarkers();Object.assign(p,{x:0,y:20,z:0});time=0;
const base={y:20,z:30,kind:'loot',label:'Crate'};
// add / dedupe / remove
const a=addMarker({...base,id:'a',x:10});assert(a&&markers.length===1);
addMarker({...base,id:'a',x:12,label:'Crate B'});assert.equal(markers.length,1);assert.equal(markers[0].x,12);assert.equal(markers[0].label,'Crate B');
assert.equal(addMarker({id:'bad',x:NaN,y:0,z:0}),null);
assert(removeMarker('a'));assert(!removeMarker('a'));assert.equal(markers.length,0);
// colour coded kinds
assert.deepEqual(['loot','danger','objective','structure'].map(k=>markerKinds[k].color),['#ffd35c','#ff5a4c','#6fe8ff','#f1f5f2']);
assert.equal(addMarker({...base,id:'z',x:5,kind:'nonsense'}).kind,'structure');clearMarkers();
// expiry after ~60 s, fading is handled by the renderer
addMarker({...base,id:'t',x:20});
advanceMarkers(30);assert.equal(markers.length,1);advanceMarkers(29.9);assert.equal(markers.length,1);advanceMarkers(.2);assert.equal(markers.length,0);
// custom ttl and persistent markers
addMarker({...base,id:'short',x:20,ttl:2});addMarker({...base,id:'forever',x:20,ttl:Infinity});
advanceMarkers(3);assert.deepEqual(markers.map(m=>m.id),['forever']);advanceMarkers(1e5);assert.equal(markers.length,1);clearMarkers();
// reaching the marker removes it
addMarker({...base,id:'near',x:50});advanceMarkers(1);assert.equal(markers.length,1);
Object.assign(p,{x:50,y:20,z:28});advanceMarkers(.1);assert.equal(markers.length,0,'removed within 3 units');
Object.assign(p,{x:0,y:20,z:0});
// at most six; the least important and farthest go first
for(let i=0;i<6;i++)addMarker({...base,id:'s'+i,x:i*4,kind:'structure'});
assert.equal(markers.length,6);
addMarker({...base,id:'urgent',x:2,kind:'objective'});assert.equal(markers.length,6);assert(markers.some(m=>m.id==='urgent'),'higher priority displaces a lower one');
assert.equal(addMarker({...base,id:'weak',x:2,kind:'structure',priority:0}),null,'weaker newcomer is refused');
assert.equal(markers.length,6);
for(let i=0;i<20;i++)addMarker({...base,id:'l'+i,x:i,kind:'loot'});assert(markers.length<=6);
clearMarkers();assert.equal(markers.length,0);
// collected things drop out
const crate={x:10,y:20,z:30,taken:false};addMarker({...base,id:'c',x:10,item:crate,label:'Glowstar'});
advanceMarkers(1);assert.equal(markers.length,1);crate.taken=true;advanceMarkers(1);assert.equal(markers.length,0);
const foe={x:10,y:20,z:30,hp:3};addMarker({...base,id:'f',x:10,item:foe,kind:'danger',label:'Foe'});foe.x=15;advanceMarkers(1);assert.equal(markers[0].x,15,'enemy markers follow the enemy');
foe.hp=0;advanceMarkers(1);assert.equal(markers.length,0);
// echo waypoint set from the journal stays pinned until reached, then clears with echoFix
echoFix={x:0,y:20,z:90,name:'Wreck'};advanceMarkers(1);assert.equal(markers.length,1);assert.equal(markers[0].kind,'objective');assert.equal(markers[0].ttl,Infinity);
advanceMarkers(1);assert.equal(markers.length,1,'not duplicated');
echoFix=null;advanceMarkers(1);assert.equal(markers.length,0);
// sonar returns create beacons by type
const kindOf=(item,name,extra)=>echoMarkerKind({item,name,...extra});
assert.equal(kindOf({x:1,y:1,z:1},'Supply crate'),'loot');assert.equal(kindOf({x:1,y:1,z:1},'Wreck',{record:2}),'loot');
assert.equal(kindOf({x:1,y:1,z:1},'Civilian distress signal'),'objective');assert.equal(kindOf({x:1,y:1,z:1},'Lowmarket'),'structure');
assert.equal(kindOf({x:1,y:1,z:1,hp:2,elite:true},'Brassfin'),'danger');assert.equal(kindOf({x:1,y:1,z:1,hp:2},'Eel'),'','plain foes are not beaconed');
const find={x:10,y:20,z:20,id:'relic/1/1',label:'Lost signal'};oceanFinds=[find];
assert.equal(kindOf(find,'Lost signal'),'loot');
const marker=markEcho({item:find,name:'Lost signal',distance:20,fix:{x:10,y:20,z:20}});assert(marker&&marker.kind==='loot');
oceanHistory.add(find.id);advanceMarkers(1);assert.equal(markers.length,0,'collected relic loses its beacon');
oceanHistory.delete(find.id);oceanFinds=[];
// a real ping marks things it hears
clearMarkers();pingWait=0;
Object.assign(p,{x:0,y:20,z:0});const seed0=seeds.filter(s=>!s.taken);
seeds=[{x:8,y:20,z:8,taken:false}];
pingOcean();advanceEcho(1);assert(markers.some(m=>m.label==='Glowstar'),'ping places a beacon on a glowstar');
reset();assert.equal(markers.length,0,'reset clears markers');
}`,sandbox);

// ---- Projection and drawing ----
vm.runInContext(`{
clearMarkers();width=1280;height=720;focal=720*.75;
Object.assign(cam,{x:0,y:20,z:0});yawSin=0;yawCos=1;pitchSin=0;pitchCos=1;
const ahead=addMarker({id:'ahead',x:0,y:20,z:60,kind:'loot',label:'Ahead'}),s=markerScreen(ahead);
assert(s.on&&Math.abs(s.x-width/2)<1,'dead ahead is centred');
const side=addMarker({id:'side',x:400,y:20,z:20,kind:'objective',label:'Side'}),t=markerScreen(side);
assert(!t.on&&t.x>width/2&&t.x<=width-30,'right of the view clamps to the right edge');
const back=addMarker({id:'back',x:0,y:20,z:-60,kind:'danger',label:'Back'}),u=markerScreen(back);
assert(!u.on&&u.x>=30&&u.x<=width-30&&u.y>=60&&u.y<=height-60,'behind clamps inside the border');
const high=addMarker({id:'high',x:0,y:400,z:30,kind:'structure',label:'Up'}),v=markerScreen(high);
assert(!v.on&&v.y<height/2,'far above clamps to the top');
assert.equal(markerText(ahead,60).endsWith(Math.round(60*metersPerUnit)+' m'),true);
const saved=preferences.language;
for(const lang of ['en','de'])for(const motion of [false,true])for(const contrast of [false,true]){
 preferences.language=lang;preferences.motion=motion;preferences.contrast=contrast;time=3.3;
 drawMarkers();
}
preferences.language=saved;preferences.motion=false;preferences.contrast=false;
render();
clearMarkers();
}`,sandbox);
console.log('Passed HUD markup, compass heading tape (EN/DE), echo markers and projection');
