'use strict';
// Regenerates the .ptex graphs in this directory. The .ptex files are the source of truth
// (open them in Material Maker to edit); this script only exists so the graphs stay reproducible.
// usage: node tools/materials/gen-ptex.cjs "<Material Maker.app>/Contents/MacOS/examples"
// The hull and iron graphs start from Material Maker's bundled MIT-licensed examples
// (wooden_floor.ptex, rusted_metal.ptex) and are retuned here; the others are written from scratch.
const fs=require('fs'),path=require('path');
const SIZE=9; // 2^9 = 512 px
const out=__dirname;
const ex=process.argv[2];
const col=(r,g,b,a=1)=>({a,b,g,r});
const grad=(...pts)=>({interpolation:1,points:pts.map(([pos,r,g,b])=>({a:1,b,g,pos,r})),type:'Gradient'});
const node=(name,type,parameters,x=0,y=0)=>({name,node_position:{x,y},parameters,type});
const link=(from,fp,to,tp)=>({from,from_port:fp,to,to_port:tp});
const material=(extra={})=>node('Material','material',{ao_light_affect:1,depth_scale:.5,emission_energy:1,metallic:1,normal_scale:1,resolution:1,roughness:1,size:SIZE,subsurf_scatter_strength:0,...extra},900,240);
const normalMap=(name,strength=1)=>node(name,'normal_map',{param0:SIZE,param1:strength,param2:0,param4:1});
const graph=(name,nodes,connections)=>({connections,label:name,name,node_position:{x:0,y:0},nodes,parameters:{},type:'graph'});
const write=(name,g)=>{
 // An unconnected metallic input exports as fully metallic, so tie it to 0 unless the graph drives it.
 if(!g.connections.some(c=>c.to==='Material'&&c.to_port===1)){g.nodes.push(node('metal0','uniform_greyscale',{color:0}));g.connections.push(link('metal0',0,'Material',1));}
fs.writeFileSync(path.join(out,name+'.ptex'),JSON.stringify(g,null,1)+'\n');console.log('wrote',name+'.ptex');};
// Material ports: 0 albedo, 1 metallic, 2 roughness, 3 emission, 4 normal, 5 occlusion, 6 depth.

// 1. Seabed sand with wind/current ripples. Ripples are a sine pattern warped by low-frequency noise.
write('seabed_sand',graph('seabed_sand',[
 node('perlin_big','perlin',{scale_x:4,scale_y:4,iterations:4,persistence:.55}),
 node('perlin_grain','perlin',{scale_x:32,scale_y:32,iterations:3,persistence:.6}),
 node('ripples','pattern',{mix:0,x_wave:4,x_scale:1,y_wave:0,y_scale:14}),
 node('warp_0','warp',{mode:0,amount:.09,eps:.06}),
 node('height','blend',{blend_type:0,amount:.38}),
 node('albedo','colorize',{gradient:grad([0,.52,.45,.31],[.55,.68,.60,.43],[1,.82,.75,.57])}),
 node('rough','colorize',{gradient:grad([0,.82,.82,.82],[1,.95,.95,.95])}),
 normalMap('normal_map_0',1.1),
 material({depth_scale:.35}),
],[
 link('ripples',0,'warp_0',0),link('perlin_big',0,'warp_0',1),
 link('warp_0',0,'height',0),link('perlin_grain',0,'height',1),
 link('height',0,'albedo',0),link('albedo',0,'Material',0),
 link('perlin_grain',0,'rough',0),link('rough',0,'Material',2),
 link('height',0,'normal_map_0',0),link('normal_map_0',0,'Material',4),
 link('height',0,'Material',6),
]));

// 2. Wet basalt / dark rock: cracked voronoi plates, wet sheen (low roughness) on the plate faces.
// Cell values and border distances are warped by the same noise so cracks stay aligned with the plates.
write('wet_basalt',graph('wet_basalt',[
 node('vor','voronoi',{scale_x:5,scale_y:5,stretch_x:1,stretch_y:1,intensity:.9,randomness:.9}),
 node('perlin_grain','perlin',{scale_x:12,scale_y:12,iterations:6,persistence:.7}),
 node('perlin_warp','perlin',{scale_x:3,scale_y:3,iterations:3,persistence:.5}),
 node('warp_plates','warp',{mode:0,amount:.1,eps:.045}),
 node('warp_cracks','warp',{mode:0,amount:.1,eps:.045}),
 node('plates','colorize',{gradient:grad([0,.35,.35,.35],[1,.9,.9,.9])}),
 node('cracks','colorize',{gradient:grad([0,0,0,0],[.05,.04,.04,.04],[.16,1,1,1],[1,1,1,1])}),
 node('shade','blend',{blend_type:4,amount:.5}),
 node('height','blend',{blend_type:2,amount:1}),
 node('albedo','colorize',{gradient:grad([0,.015,.017,.022],[.45,.085,.095,.115],[1,.30,.32,.36])}),
 node('rough','colorize',{gradient:grad([0,.9,.9,.9],[.3,.5,.5,.5],[1,.22,.22,.22])}),
 normalMap('normal_map_0',1.6),
 material({depth_scale:.6}),
],[
 link('vor',0,'warp_plates',0),link('perlin_warp',0,'warp_plates',1),
 link('vor',1,'warp_cracks',0),link('perlin_warp',0,'warp_cracks',1),
 link('warp_plates',0,'plates',0),link('warp_cracks',0,'cracks',0),
 link('plates',0,'shade',0),link('perlin_grain',0,'shade',1),
 link('cracks',0,'height',0),link('shade',0,'height',1),
 link('height',0,'albedo',0),link('albedo',0,'Material',0),
 link('height',0,'rough',0),link('rough',0,'Material',2),
 link('height',0,'normal_map_0',0),link('normal_map_0',0,'Material',4),
 link('height',0,'Material',6),
]));

// 3. Coral limestone: pale pitted stone with soft growth bands, for reef walls and coral heads.
write('coral_limestone',graph('coral_limestone',[
 node('vor','voronoi',{scale_x:9,scale_y:9,stretch_x:1,stretch_y:1,intensity:.8,randomness:1}),
 node('perlin_a','perlin',{scale_x:4,scale_y:4,iterations:5,persistence:.65}),
 node('perlin_b','perlin',{scale_x:16,scale_y:16,iterations:4,persistence:.6}),
 node('warp_0','warp',{mode:0,amount:.12,eps:.04}),
 node('pits','colorize',{gradient:grad([0,0,0,0],[.28,1,1,1],[1,1,1,1])}),
 node('height','blend',{blend_type:2,amount:.6}),
 node('height2','blend',{blend_type:0,amount:.35}),
 node('albedo','colorize',{gradient:grad([0,.55,.46,.38],[.45,.80,.72,.62],[1,.92,.87,.78])}),
 node('rough','colorize',{gradient:grad([0,.9,.9,.9],[1,.7,.7,.7])}),
 normalMap('normal_map_0',1.3),
 material({depth_scale:.5}),
],[
 link('vor',1,'pits',0),link('pits',0,'warp_0',0),link('perlin_a',0,'warp_0',1),
 link('warp_0',0,'height',0),link('perlin_a',0,'height',1),
 link('height',0,'height2',0),link('perlin_b',0,'height2',1),
 link('height2',0,'albedo',0),link('albedo',0,'Material',0),
 link('height2',0,'rough',0),link('rough',0,'Material',2),
 link('height2',0,'normal_map_0',0),link('normal_map_0',0,'Material',4),
 link('height2',0,'Material',6),
]));

// 6. Caustic-friendly tileable noise: two warped layers of voronoi cell borders (bright lines with a
// soft falloff), summed. Output is greyscale in the albedo slot; the shader scrolls two samples against
// each other (opposite directions, different scales) and takes the min or product so crossings flare.
write('caustics',graph('caustics',[
 node('vor_a','voronoi',{scale_x:6,scale_y:6,stretch_x:1,stretch_y:1,intensity:1,randomness:1}),
 node('vor_b','voronoi',{scale_x:9,scale_y:9,stretch_x:1,stretch_y:1,intensity:1,randomness:1}),
 node('perlin_w','perlin',{scale_x:3,scale_y:3,iterations:3,persistence:.5}),
 node('warp_a','warp',{mode:0,amount:.2,eps:.05}),
 node('warp_b','warp',{mode:0,amount:.15,eps:.05}),
 node('lines_a','colorize',{gradient:grad([0,1,1,1],[.025,.8,.8,.8],[.11,0,0,0],[1,0,0,0])}),
 node('lines_b','colorize',{gradient:grad([0,1,1,1],[.02,.8,.8,.8],[.09,0,0,0],[1,0,0,0])}),
 node('sum','blend',{blend_type:12,amount:.7}),
 node('final','colorize',{gradient:grad([0,0,0,0],[.5,.35,.42,.45],[1,1,1,1])}),
 material({metallic:0,roughness:1}),
],[
 link('vor_a',1,'warp_a',0),link('perlin_w',0,'warp_a',1),
 link('vor_b',1,'warp_b',0),link('perlin_w',0,'warp_b',1),
 link('warp_a',0,'lines_a',0),link('warp_b',0,'lines_b',0),
 link('lines_a',0,'sum',0),link('lines_b',0,'sum',1),
 link('sum',0,'final',0),link('final',0,'Material',0),
]));

// 4/5 start from bundled examples.
if(ex){
 const load=n=>JSON.parse(fs.readFileSync(path.join(ex,n+'.ptex'),'utf8'));
 const retune=(g,fn)=>{
  for(const n of g.nodes){
   if(n.type==='material')n.parameters.size=SIZE;
   if(n.type==='normal_map')n.parameters.param0=SIZE;
   if(n.parameters&&n.parameters.param1===undefined&&n.type==='normal_map')n.parameters.param1=1;
   fn(n);
  }
  return g;
 };
 const hull=retune(load('wooden_floor'),n=>{
  if(n.name==='colorize_0')n.parameters.gradient=grad([0,.06,.05,.04],[.22,.30,.20,.12]);
  if(n.name==='bricks_0'){n.parameters.rows=8;n.parameters.mortar=.025;}
  if(n.name==='perlin_0'){n.parameters.scale_y=24;}
  if(n.name==='blend_0')n.parameters.amount=.62;
 });
 // The example drives roughness from the plank colour (glossy floor varnish); weathered hull planks are dry and rough.
 hull.connections=hull.connections.filter(c=>!(c.to==='Material'&&c.to_port===2));
 hull.nodes.push(node('rough','colorize',{gradient:grad([0,.92,.92,.92],[1,.68,.68,.68])}));
 hull.connections.push(link('blend_0',0,'rough',0),link('rough',0,'Material',2));
 write('ship_hull_wood',hull);
 const iron=retune(load('rusted_metal'),n=>{
  if(n.name==='colorize_1')n.parameters.gradient=grad([0,.40,.16,.06],[1,.78,.34,.11]);
  if(n.name==='colorize_2')n.parameters.gradient=grad([0,.13,.065,.04],[.55,.26,.12,.06],[1,.36,.17,.08]);
 });
 // The example has no normal map; derive one from the pit noise so the rust pits catch light.
 iron.nodes.push(normalMap('normal_map_0',1.2));
 iron.connections.push(link('perlin_2',0,'normal_map_0',0),link('normal_map_0',0,'Material',4),link('perlin_2',0,'Material',6));
 write('rusted_iron',iron);
}else console.log('no examples dir given: skipped ship_hull_wood and rusted_iron');
