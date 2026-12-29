'use strict';
const faces=[],projectedPool=[[],[],[],[],[]];let drawingHero=false;
const poolCursor=[0,0,0,0,0];
function pooledFace(n){
 const list=projectedPool[n],i=poolCursor[n]++;
 if(!list[i])list[i]={points:Array.from({length:n},()=>[0,0]),z:0,color:'',hero:false};
 return list[i];
}
const surface={flat:0,metal:1,pipe:1.25,skin:2,plant:3,stone:4,light:5,cloth:6,water:7,wood:1.75,sand:8,splash:9,bubble:10,wake:11,plankton:12};
function createRenderer(element){
 if(typeof WebGL2RenderingContext==='undefined')return null;
 let gl;
 for(const options of [{alpha:true,antialias:false,powerPreference:'high-performance'},{alpha:true,antialias:false,powerPreference:'default'}]){
  try{gl=element.getContext('webgl2',options)}catch{}
  if(gl)break;
 }
 if(!gl)return null;
 const vertex=`#version 300 es
 layout(location=0) in vec3 point;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec4 pigment;
 layout(location=3) in float kind;
 layout(location=4) in float region;
 layout(location=10) in vec4 joints;
 layout(location=11) in vec4 weights;
 uniform mat4 palette[14];
 layout(location=5) in vec4 centerKind;
 layout(location=6) in vec4 radiiAngle;
 layout(location=7) in vec3 topTone;
 layout(location=8) in vec3 midTone;
 layout(location=9) in vec3 lowTone;
 uniform int actor;
 uniform vec3 actorOrigin;
 uniform mat3 actorBasis;
 uniform vec4 swimMotion;
 uniform float waveClock;
 out vec3 localPoint;

 uniform vec3 camera;
 uniform vec4 axes;
 uniform vec2 projection;
 out vec3 worldPoint;
 out vec3 smoothNormal;
 out vec4 paint;
 out float depth;
 flat out float material;
 flat out float coarseTile;
 flat out vec4 seaStyle;
 // Unpacks the seabed style code (scenery.js seabedKind): rest = 1 + terrain + 2 (qa + 17 qb), qa and qb in sixteenths.
 // Result: weights of watery, volcanic and sandy, and the terrain flag.
 vec4 unpackStyle(float rest){
  if(rest<.5)return vec4(0.);
  float u=rest-1.,terr=mod(u,2.),r=floor(u*.5+.001),qa=mod(r,17.),qb=floor(r/17.+.001);
  return vec4(qa*.0625,qb*.0625,max(0.,1.-(qa+qb)*.0625),terr);
 }
 void main(){
  vec3 P=point,N=normal;localPoint=point;
  if(actor==9){
   vec3 tangent=normalize(radiiAngle.xyz);
   vec3 axis=abs(tangent.y)>.9999?vec3(1.,0.,0.):vec3(0.,1.,0.);
   vec3 U=normalize(cross(axis,tangent)),V=cross(tangent,U);
   vec3 radial=U*point.x+V*point.z;
   float t=mod(point.y,2.);
   P=centerKind.xyz+radiiAngle.xyz*t+radial*mix(radiiAngle.w,midTone.x,t);
   N=point.y>=2.?tangent*(t*2.-1.):normalize(radial+tangent*(radiiAngle.w-midTone.x)/length(radiiAngle.xyz));
  }else if(actor==7){
   float c=cos(radiiAngle.w),s=sin(radiiAngle.w);
   mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
   P=centerKind.xyz+R*(point*radiiAngle.xyz);
   N=normalize(R*(normal/radiiAngle.xyz));
  }else if(actor!=0){
   float t=max(0.0,-point.z-.12);
   if(actor==15){
    mat4 skin=palette[int(joints.x)]*weights.x+palette[int(joints.y)]*weights.y+
              palette[int(joints.z)]*weights.z+palette[int(joints.w)]*weights.w;
    P=(skin*vec4(point,1.)).xyz;N=mat3(skin)*normal;
   }else if(actor==1){
    float phase=swimMotion.x-1.25*t;
    float bank=.095*sin(phase-.7)*smoothstep(.0,1.35,t);
    mat2 roll=mat2(cos(bank),sin(bank),-sin(bank),cos(bank));
    P.xy=roll*P.xy;N.xy=roll*N.xy;
    float turn=swimMotion.w*smoothstep(.15,.80,point.z);
    mat2 head=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
    P.xz=head*(P.xz-vec2(0.,.15))+vec2(0.,.15);
    N.xz=head*N.xz;
    float bodyBend=t*t*swimMotion.y*sin(phase);
    P.y+=bodyBend;P.z+=.06*abs(bodyBend);
    N.z+=N.y*swimMotion.y*(2.0*t*sin(phase)-1.25*t*t*cos(phase));
    if(region==1.0){
     float reach=max(0.,abs(point.x)-.35);
     float flex=swimMotion.z+.14*sin(phase-2.8*reach);
     P.y+=flex*reach;
     N.x-=N.y*sign(point.x)*(flex-.392*reach*cos(phase-2.8*reach));
     P.z+=reach*reach*.17*cos(phase-.85);
    }
    if(region==2.0){
     float drive=clamp(swimMotion.y*3.,0.,1.);
     float wind=swimMotion.x*1.14-5.*t;
     float bend=swimMotion.x-4.*t;
     float drag=mix(.16,.073,drive),lift=mix(.15,.077,drive);
     P.x+=drag*t*sin(wind);
     P.y+=lift*t*sin(bend)+.085*drive*t;
     P.z-=.105*drive*t*t;
     N.z+=N.x*drag*(sin(wind)-5.*t*cos(wind))+N.y*(lift*(sin(bend)-4.*t*cos(bend))+.085*drive);
    }
    if(region==4.){
     float curl=clamp(abs(point.x)*1.13,0.,1.);
     P.y+=.145*curl*sin(phase-.85);
     N.x-=N.y*sign(point.x)*.164*sin(phase-.85);
    }
   }else if(actor==2){
    float pulse=swimMotion.x-4.*t;
    float tail=swimMotion.y*t*t/(1.+4.*t*t);
    P.x+=tail*sin(pulse);
    N.z+=N.x*(2.*swimMotion.y*t*sin(pulse)/pow(1.+4.*t*t,2.)-tail*4.*cos(pulse));
    if(region==1.0){
     float reach=max(0.,abs(point.x)-.13);
     float fan=swimMotion.x-3.1*reach+point.z*2.;
     P.y+=.37*sin(fan)*reach;
     N.x-=N.y*sign(point.x)*.37*(sin(fan)-3.1*reach*cos(fan));
    }
    if(region==3.)P.x+=.057*sin(pulse-.6)*smoothstep(.42,.75,-point.z);
    if(region==5.){
     float bend=smoothstep(.14,.43,point.y);
     P.x+=.066*sin(swimMotion.x*.58)*bend;
     P.z+=.036*cos(swimMotion.x*.58)*bend;
    }
   }
   if(actor==10){
    float behind=max(.0,-point.z+.055);
    float swish=centerKind.w-5.3*behind;
    P.x+=.74*behind*behind*sin(swish);
    N.z+=N.x*.74*behind*(2.*sin(swish)-5.3*behind*cos(swish));
   }
   if(actor==12){
    // Pulse before placement so the bell contracts about its own axis.
    // The local bend travels down the strands and fades at their roots.
    float pulse=swimMotion.x;
    float squeeze=sin(pulse);
    float radius=1.-.13*squeeze, height=1.+.17*squeeze;
    float trail=max(0.,-point.y);
    float phase=2.6*trail-pulse;
    vec2 wave=vec2(sin(phase),cos(phase));
    vec2 bend=vec2(.085,.056)*trail;
    P.xz=radius*point.xz+bend*trail*wave;
    P.y=height*point.y;
    // Inverse transpose of the local stretch and bend.
    vec2 slope=-bend*(2.*wave+2.6*trail*vec2(wave.y,-wave.x));
    N.xz/=radius;
    N.y=(N.y-dot(slope,N.xz))/height;
   }
   // The shoal VAO supplies one origin, beat and local frame per instance.
   if(actor==10){
    mat3 fishBasis=mat3(topTone,midTone,lowTone);
    P=centerKind.xyz+fishBasis*P;
    N=fishBasis*N;
   }else if(actor==13||actor==6||actor==11||actor==14){
    // Rotated uniform scale, packed as the X column and the vertical scale.
    mat3 bed=mat3(topTone.x,0.,topTone.y,0.,topTone.z,0.,-topTone.y,0.,topTone.x);
    P=centerKind.xyz+bed*P;
    N=bed*N;
   }else if(actor==5){
    P=centerKind.xyz+topTone*P;
   }else P=actorOrigin+actorBasis*P;
   if(actor==11){
    float sway=waveClock*.84+centerKind.w+point.y*1.4;
    P.x+=.028*point.y*point.y*sin(sway);
    P.z+=.044*point.y*point.y*cos(sway);
   }
   if(actor==6||actor==13){
    float phase=centerKind.w;
    float reach=point.y*point.y*.11;
    P.x+=reach*sin(waveClock*.89+phase+point.y*1.6);
    P.z+=reach*.67*cos(waveClock*.7+phase+point.y*.97);
   }
   if(actor==5)N/=topTone;
   else if(actor!=10&&actor!=13&&actor!=6&&actor!=11&&actor!=14)N=actorBasis*N;
   if(actor==4){
    vec2 q=P.xz;
    float a=q.x*.055+q.y*.035+waveClock*.65,b=q.y*.066-q.x*.021-waveClock*.48,c=q.x*.22+q.y*.16+waveClock;
    P.y+=${swellAmp[0].toFixed(3)}*sin(a)+${swellAmp[1].toFixed(3)}*cos(b)+${swellAmp[2].toFixed(3)}*sin(c);
   }
  }
  vec3 delta=P-camera;
  float lateral=delta.x*axes.y-delta.z*axes.x;
  float ahead=delta.x*axes.x+delta.z*axes.y;
  float vertical=delta.y*axes.w+ahead*axes.z;
  depth=ahead*axes.w-delta.y*axes.z;
  gl_Position=vec4(lateral*projection.x,vertical*projection.y+depth*.02,depth-.48,depth);
  float styleCode=kind>99.5?floor(kind*.01+.001):0.;
  float kind0=kind-styleCode*100.;
  seaStyle=unpackStyle(styleCode);
  worldPoint=P;smoothNormal=N;paint=pigment;coarseTile=kind0==26.?1.:0.;material=kind0==26.?4.:kind0;
  if(actor==5&&kind0==20.)paint.rgb*=midTone;
  // Stable per-storey variation shared by both meshes, including pane edges.
  if(actor==5&&kind0==21.){
   float storey=floor((point.y-.09)/.196);
   float power=fract(centerKind.z*.38197+storey*.61803+(pigment.b< -1.5?sign(point.x):sign(point.z))*.17);
   if(power<.29){material=17.;paint.rgb=vec3(.044,.13,.18);}
  }
  if(actor==14&&kind0==21.&&centerKind.w<.5){material=17.;paint.rgb=vec3(.055,.105,.11);}
  if(actor==9){paint=vec4(topTone,1.);material=centerKind.w;}
  if(actor==7){
   paint=vec4(mix(midTone,point.y>0.?topTone:lowTone,abs(point.y)),1.);
   float ck=centerKind.w,sc=ck>99.5?floor(ck*.01+.001):0.;
   material=ck-sc*100.;seaStyle=unpackStyle(sc);
  }
 }`;
 // Mean albedo of a baked material as a GLSL constant (measured at bake time, so the shader needs no extra fetch).
 const matMean=name=>{const i=typeof textures!=='undefined'&&textures.info(name),a=i?i.albedo:[.5,.5,.5];return 'vec3('+a.map(v=>v.toFixed(3)).join(',')+')'};
 const fragment=`#version 300 es
 precision highp float;
 in vec3 worldPoint;
 in vec3 smoothNormal;
 in vec4 paint;
 in float depth;
 in vec3 localPoint;
 uniform vec3 actorTint;
 uniform highp int actor;
 uniform vec3 lureTint;
 uniform vec4 sectorFog;
 uniform vec3 sectorLight;
 flat in float material;
 flat in float coarseTile;
 flat in vec4 seaStyle;
 uniform vec3 camera;
 uniform vec4 axes;
 uniform vec3 lure;
 uniform float lampRadius;
 uniform vec3 hero;
 uniform vec2 heading;
 uniform vec2 sunScreen;
 uniform float clock;
 uniform float detail;
 uniform float daylightLevel;
 uniform vec2 tunnelDark;
 uniform vec3 skyDirection;
 uniform float horizon;
 uniform vec4 fineRegion;
 uniform vec3 sunAnchor;
 uniform highp sampler2DShadow sunMap;
 uniform highp sampler3D mineralVolume;
 uniform sampler2D relief;
 // Baked Material Maker textures (src/textures.js, docs/tools/material-maker.md): one array texture on unit 7. Layer
 // 2m is the albedo of material m, 2m+1 its tangent normal (0 sand, 1 basalt, 2 limestone, 3 wood, 4 iron), layer 10
 // is the caustics network. matReady[layer] is 0 until the layer is on the GPU and always 0 on Performance, so every
 // texture path below is a skipped branch there and the shader looks exactly as it did without textures.
 uniform highp sampler2DArray matTex;
 uniform float matReady[12];
 // Triplanar sample of one material. alb: albedo relative to the material's mean (1 = unchanged); bump: world-space
 // normal offset. Only projections that carry weight are sampled (textureGrad keeps the footprint valid inside the
 // branches); warp (a slow world-space wobble from the caller) and macro (low-frequency brightness) break the 512 px tile repetition.
 void matSample(float layer,vec3 mean,vec3 p,vec3 N,float scale,vec2 warp,float macro,out vec3 alb,out vec3 bump){
  vec3 w=pow(abs(N),vec3(4.));w/=w.x+w.y+w.z;
  vec3 px=dFdx(p),py=dFdy(p);
  vec3 sum=vec3(0.);float norm=0.;bump=vec3(0.);
  for(int a=0;a<3;a++){
   float wa=a==0?w.x:a==1?w.y:w.z;
   if(wa<.1)continue;
   vec2 uv=a==0?p.zy:a==1?p.xz:p.xy,gx=a==0?px.zy:a==1?px.xz:px.xy,gy=a==0?py.zy:a==1?py.xz:py.xy;
   uv=uv*scale+warp;gx*=scale;gy*=scale;
   vec3 c1=textureGrad(matTex,vec3(uv,layer),gx,gy).rgb;
   vec2 t=textureGrad(matTex,vec3(uv,layer+1.),gx,gy).rg*2.-1.;
   sum+=wa*c1;norm+=wa;
   // image rows run down, so +Y in the map is -v
   bump+=wa*(a==0?vec3(0.,-t.y,t.x):a==1?vec3(t.x,0.,-t.y):vec3(t.x,-t.y,0.));
  }
  sum/=max(norm,.001);bump/=max(norm,.001);
  vec3 r=sum*macro/mean;
  alb=clamp(mix(vec3(dot(r,vec3(.3,.59,.11))),r,.5),.35,2.2);
 }
 // Adds one baked material, weighted by w, to an accumulated albedo multiplier, normal offset and crack mask.
 void matAdd(float layer,vec3 mean,float scale,float k,float gain,float w,vec3 p,vec3 N,vec2 warp,float macro,inout vec3 mul,inout vec3 bump,inout float crack){
  if(w<.04||matReady[int(layer)]<.5)return;
  vec3 ta,tb;
  matSample(layer,mean,p,N,scale,warp,macro,ta,tb);
  mul*=mix(vec3(1.),ta,k*w);
  bump+=gain*w*tb;
  crack+=w*(1.-smoothstep(.36,.78,dot(ta,vec3(.3,.59,.11))));
 }
 vec4 weather(vec3 point,vec3 N){
  vec3 axis=abs(N);
  vec2 q=axis.y>max(axis.x,axis.z)?point.xz:axis.x>axis.z?point.zy:point.xy;
  return texture(relief,q*.48);
 }
 vec3 reliefNormal(vec3 N,vec4 packedMap,float gain){
  vec3 U=normalize(cross(abs(N.y)>.94?vec3(0.,0.,1.):vec3(0.,1.,0.),N));
  return normalize(N+gain*(mat2x3(U,cross(N,U))*(packedMap.rg*2.-1.)));
 }
 // Analytic light probe: cool sea ceiling, reflected amber from the ferry
 // arcade, a broad solar/moon disc. Blur the lobes as roughness increases.
 vec3 harbourProbe(vec3 R,float r,vec3 point){
  float up=smoothstep(-.36-r*.3,.56+r*.3,R.y);
  vec3 env=mix(vec3(.021,.048,.077),vec3(.18,.62,.76),up)*(.36+.64*daylightLevel);
  float arcade=exp(-abs(point.x)*.075-abs(point.z-18.)*.047-abs(point.y-4.)*.18);
  env+=vec3(1.,.51,.17)*arcade*exp(-abs(R.y-.06)*mix(13.,3.,r));
  return env+mix(vec3(.36,.65,1.),vec3(1.,.91,.65),daylightLevel)*pow(max(0.,dot(R,normalize(skyDirection))),mix(145.,5.,r));
 }
 uniform sampler2D opaqueColor;
 uniform highp sampler2D opaqueDepth;
 uniform vec2 refractionTexel;
 uniform float refractionEnabled;
 uniform float shadowStep;
 // Point lights (lights.js): xyz position and radius; rgb colour times strength with the lighthouse beam weight in w.
 uniform vec4 pointLight[8];
 uniform vec4 pointTint[8];
 uniform int pointCount;
 uniform float lightSweep;
 vec3 pointLighting(vec3 P,vec3 N,bool sea){
  vec3 sum=vec3(0.);
  for(int i=0;i<8;i++){
   if(i>=pointCount)break;
   vec3 d=pointLight[i].xyz-P;
   float len=length(d),r=pointLight[i].w;
   vec3 dn=d/max(len,.001);
   float x=max(0.,1.-len/r);
   float facing=sea?1.:.28+.72*max(0.,dot(N,dn));
   sum+=pointTint[i].rgb*(x*x*(1.+1.5*x*x))*facing;
   if(pointTint[i].w>0.){
    // Sweeping beam: bright where the horizontal bearing from the lamp matches the lens azimuth.
    vec2 away=-d.xz;
    float run=length(away);
    float align=run>.001?dot(away/run,vec2(cos(lightSweep),sin(lightSweep))):0.;
    float cone=pow(max(0.,align),22.);
    float reach=max(0.,1.-len/(r*3.2));
    sum+=pointTint[i].rgb*pointTint[i].w*cone*reach*reach*(sea?1.:.4+.6*max(0.,dot(N,dn)))*2.2;
   }
  }
  return sum;
 }
 float visibilityAt(vec3 world){
  if(shadowStep<=0.)return 1.;
  vec3 point=world-sunAnchor;
  vec2 coords=(point.xz+point.y*vec2(.51,.32))/36.;
  float fade=1.-smoothstep(.365,.491,max(abs(coords.x),abs(coords.y)));
  fade*=1.-smoothstep(24.,31.,abs(point.y));
  if(fade<.001)return 1.;
  vec3 tap=vec3(coords+.5,.5-(point.y+.038)/64.);
  vec2 r=vec2(.86,.34)*shadowStep*(.84+.77*smoothstep(5.,30.,depth));
  float v=texture(sunMap,tap+vec3(r,0.))+texture(sunMap,tap-vec3(r,0.))
         +texture(sunMap,tap+vec3(-r.y,r.x,0.))+texture(sunMap,tap+vec3(r.y,-r.x,0.));
  return mix(1.,(.25*v+texture(sunMap,tap))*.5,fade);
 }
 out vec4 result;
 // The seamless height/gradient volume is baked once on the CPU and
 // trilinearly filtered by the GPU. Its mip chain suppresses distant shimmer.
 float grain(vec3 p){
  return texture(mineralVolume,(p+.5)/32.).r;
 }
 vec3 mineralNormal(vec3 N,vec3 p,float strength){
  vec3 gradient=texture(mineralVolume,(p+.5)/32.).gba*2.-1.;
  return normalize(N+strength*(gradient-N*dot(gradient,N)));
 }
 // Pipe metal shares regular metal shading. Cut a feathered sightline
 // in the colour pass only, leaving the full silhouette in the shadow map.
 // Both scene and copied depth use the same infinite projection.
 // Reject foreground pixels at a distorted coordinate; allow only surfaces
 // farther from the eye than the water fragment.
 float refractionGate(float surfaceDepth,float sceneDepth,float coverage){
  float surfaceDistance=.24/max(.0001,1.-surfaceDepth);
  float sceneDistance=.24/max(.0001,1.-sceneDepth);
  float gap=sceneDistance-surfaceDistance;
  return smoothstep(.08,.55,gap)*(1.-smoothstep(8.,22.,gap))*smoothstep(.10,.82,coverage);
 }
 float pipeCoverage(vec3 pointFromEye,vec3 playerFromEye){
  float span2=max(.001,dot(playerFromEye,playerFromEye));
  float t=dot(pointFromEye,playerFromEye)/span2;
  if(t<=0.||t>=1.)return 1.;
  vec3 offset=pointFromEye-t*playerFromEye;
  float radius2=dot(offset,offset);
  float scale=t*t*span2;
  float center=1.-smoothstep(.013*scale,.055*scale,radius2);
  return 1.-center*(1.-smoothstep(.86,1.,t));
 }
 float wetFraction(float a,float b){
  // Average over a one-unit band to avoid a flicker on horizontal rays.
  float span=max(1.,abs(a-b));
  return clamp(.5+(100.-.5*(a+b))/span,0.,1.);
 }
 vec3 waterTransmission(float path){
  // Ease into the water column around the chase camera. The quadratic
  // segment joins the linear path with matching slope at 14 units.
  float travel=max(0.,path-4.);
  float ramp=min(travel,10.);
  float distanceInWater=ramp*ramp*.05+max(0.,travel-10.);
  // Beer-Lambert extinction. Scattered light replaces the same fraction
  // lost in each channel, so distant silhouettes converge to open water.
  return exp(-distanceInWater*vec3(.055,.032,.024));
 }
 // Project through the front pane onto a recessed, softly lit back wall.
 // Broad penumbrae and a distance fade keep the light stable at low resolution.
 float recessLight(vec2 pane,vec3 view){
  vec2 back=pane-.42*view.xy/max(.22,abs(view.z));
  vec2 edge=abs(back);
  float reveal=1.-smoothstep(.77,1.05,max(edge.x,edge.y));
  vec2 lamp=(back-vec2(0.,.34))*vec2(1.35,1.85);
  float pool=1./(1.+dot(lamp,lamp));
  float rim=smoothstep(.78,1.,max(abs(pane.x),abs(pane.y)));
  return (.26+reveal*(.44+.79*pool))*(1.-.33*rim);
 }
 // Two moving wave trains share the coordinates of the integrated light shafts.
 float sunWeb(vec3 point,float t,float distanceToEye){
  vec2 q=point.xz+point.y*vec2(.51,.32);
  vec2 phases=vec2(dot(q,vec2(.91,-.36))+.19*t,dot(q,vec2(.72,1.17))-.23*t);
  vec2 light=.5+.5*cos(phases);
  vec2 cell=1.36*q+.68*sin(q.yx*1.78+.41*t)+.31*cos(q*2.35-.35*t);
  vec3 wave=abs(sin(vec3(cell.x+.37*cell.y,cell.y-.41*cell.x,.78*(cell.x+cell.y))+
                    vec3(.23,-.27,.17)*t));
  // Broaden the focus with distance and reduce its peak to limit shimmer.
  float width=.075+.0035*distanceToEye;
  float edge=min(wave.x,min(wave.y,wave.z));
  float line=width*width/(width*width+edge*edge);
  if(matReady[10]>.5){
   // Baked light network (caustics texture): two copies drifting against each other, bright where both lines cross.
   // Replaces the three-wave line term; the broad light pools and the distance fade stay procedural.
   float ca=texture(matTex,vec3(q*.13+vec2(t*.011,t*.007),10.)).r;
   float cb=texture(matTex,vec3(q.yx*vec2(.1,-.09)+vec2(.43-t*.009,.19+t*.013),10.)).r;
   line=clamp(min(ca,cb)*1.7+ca*cb*.5,0.,1.);
  }
  float pool=.18+.49*light.x*light.x+.33*light.y*light.y;
  return pool*(.22+line*(.117/width));
 }
 void main(){
  if(material==1.25){
   float coverage=pipeCoverage(worldPoint-camera,hero-camera);
   // Stable screen-door coverage avoids a transparent draw or depth writes
   // in the opening. Front and back faces use the same threshold.
   float threshold=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
   if(coverage<=threshold)discard;
  }
  if(coarseTile>.5){
   if(worldPoint.x>fineRegion.x+.12&&worldPoint.x<fineRegion.z-.12&&
      worldPoint.z>fineRegion.y+.12&&worldPoint.z<fineRegion.w-.12&&depth<119.)discard;
  }
  float chartRange=length(worldPoint.xz-hero.xz);
  if(chartRange>horizon && material!=7.0)discard;
  vec3 base=paint.rgb;
  // Seabed looks: watery (1), volcanic (2), sandy (3); all zero for plain surfaces, which keep the old shading.
  float styW=seaStyle.x,styL=seaStyle.y,styD=seaStyle.z;
  bool isTerrain=seaStyle.w>.5;
  vec2 refractOffset=vec2(0.);float refractMix=0.;float wakeAlpha=1.;
  float keyLight=material==7.0||material==10.0||material==11.0||material==19.0||material==21.0||material==5.0?1.:visibilityAt(worldPoint);
  if(material>=15.0){
   vec3 N=normalize(smoothNormal),V=normalize(camera-worldPoint),L=normalize(vec3(-.51,1.,-.32));
   N=dot(N,V)<0.0?-N:N;
   // Measured in world units, so metre-scale materials do not stretch
   // across facades with different dimensions.
   if(material==20.&&detail>.1&&depth<46.){
    float wear=1.-smoothstep(13.,46.,depth);
    N=mineralNormal(N,worldPoint*vec3(3.2,5.1,3.2),wear*.38);
   }
   vec4 patina=vec4(.5,.5,.5,1.);
   if(detail>.1&&depth<46.&&(material==15.||material==20.||material==23.||material==18.)){
    patina=material==15.||material==18.?texture(relief,localPoint.zy*vec2(1.7,2.1)+localPoint.x*.42):weather(worldPoint,N);
    N=reliefNormal(N,patina,(material==15.?.035:material==20.?.29:.105)*(1.-smoothstep(14.,46.,depth)));
   }
   vec3 H=normalize(V+L);
   float ndl=max(0.0,dot(N,L)),ndh=max(.001,dot(N,H)),ndv=max(.001,dot(N,V));
   float fresnel=pow(1.0-ndv,4.0);
   float rough=material==17.0?.22:material==18.0?.72:material==23.0?.27:material==15.0?.34:.42;
   rough=clamp(rough+(patina.b-.5)*.39,.16,.94);
   float a=rough*rough,a2=a*a;
   float D=a2/(3.141593*pow(ndh*ndh*(a2-1.0)+1.0,2.0));
   float k=(rough+1.)*(rough+1.)*.125;
   float G=ndv/(ndv*(1.-k)+k)*ndl/(ndl*(1.-k)+k);
   float spec=min(.72,D*G*(.052+fresnel*.18)/(4.0*max(.05,ndv*ndl)));
   float sunReach=.38+.62*exp(-max(0.0,100.0-worldPoint.y)*.02);
   vec3 materialPoint=material==20.?worldPoint:localPoint;
   float film=grain(materialPoint*15.),mottle=grain(materialPoint*2.7);
   if(material==15.0){
    // Soft ivory skin with translucent cool shadows. Mask by local anatomy
    // so the pattern follows the animal rather than sliding through the sea.
    float flank=smoothstep(.15,.43,abs(localPoint.x));
    float shoulders=exp(-pow((localPoint.z-.27)*1.6,2.));
    base*=actorTint*(.91+.08*mottle+.035*film);
    base=mix(base,base*vec3(.86,.95,1.015),flank*shoulders*.32);
   }
   if(material==16.0)base*=.74+.28*mottle+.10*film;
   if(material==20.0){
    float veins=sin(worldPoint.y*13.+mottle*7.5)*.042;
    float edgeDeposit=smoothstep(.57,.84,grain(worldPoint*vec3(.62,2.4,.62)));
    float glazed=pow(ndh,24.)*(1.-edgeDeposit);
    float stain=smoothstep(.35,.76,mottle);
    base*=actorTint;
    base=mix(base,base*vec3(.42,.91,.67),stain*.73)*(1.+veins+(film-.5)*.24);
    base=mix(base,vec3(.115,.19,.15),edgeDeposit*.43);
    spec=spec*.51+glazed*.095;
   }
   if(material==18.0){
    float weave=sin(localPoint.x*160.0)*sin(localPoint.z*151.0);
    float thread=pow(abs(dot(normalize(V+L),normalize(N+vec3(.2,.08,.08)))),6.);
    spec*=.25;
    base+=vec3(.17,.043,.027)*thread*fresnel;
    base*=.91+.14*film+.035*weave;
   }
   vec3 lamp=worldPoint-lure;
   float nearLamp=max(0.0,1.0-length(lamp)/lampRadius);
   vec3 hemi=mix(vec3(.34,.48,.56),vec3(.69,.85,.89),N.y*.5+.5);
   vec3 lit=base*(hemi+vec3(.27,.40,.44)*ndl*sunReach+vec3(.085,.18,.17)*nearLamp*nearLamp);
   lit+=vec3(.64,.83,.94)*spec+vec3(.16,.33,.41)*fresnel*.65;
   if(material==16.0){
    float thin=smoothstep(.35,.91,abs(localPoint.x));
    lit+=vec3(.39,.29,.21)*thin*(1.-ndl)*(.4+.6*sunReach);
   }
   if(material==15.0){
    // Cool shadow, translucent fin edges, warm reflected light on the crown.
    float wrap=smoothstep(-.65,.90,dot(N,L));
    lit=base*mix(vec3(.23,.39,.56),vec3(1.19,1.05,.94),wrap);
    lit+=vec3(.82,.93,1.)*spec+vec3(.21,.39,.47)*fresnel;
    lit+=vec3(.13,.25,.20)*nearLamp*nearLamp;
    float grazing=pow(1.-clamp(ndv,0.,1.),2.);
    float softBack=max(0.,dot(-L,V))*.35+.65;
    lit+=vec3(.20,.12,.08)*grazing*softBack*(1.-wrap);
    lit+=vec3(.13,.19,.23)*pow(ndh,22.)*sunReach;
    lit*=1.-.14*smoothstep(.15,.83,-N.y);
    float diffuseWrap=max(0.,(dot(N,L)+.34)/1.34)-ndl;
    lit+=base*vec3(.32,.43,.47)*diffuseWrap*sunReach;
   }
   if(material==17.0&&detail>.1){
    // Filter the reflected water column through irregular panes of antique glass.
    vec3 reflectedDir=reflect(-V,N);
    float horizon=smoothstep(-.30,.65,reflectedDir.y+.18*(mottle-.5));
    float bars=pow(.5+.5*cos(reflectedDir.x*21.+worldPoint.y*.46+film*.44),5.);
    vec3 env=mix(vec3(.018,.064,.107),vec3(.16,.56,.67),horizon);
    lit+=env*(.16+.56*fresnel+.13*bars)*sunReach;
   }
   if(material==23.0){
    vec3 metal=mix(vec3(.86,.54,.22),vec3(.09,.34,.29),smoothstep(.54,.78,mottle));
    vec3 R=reflect(-V,N);
    float strip=exp(-abs(R.y-.19+.11*mottle)*8.);
    lit=metal*(.38+.48*ndl+.3*film)+vec3(1.,.84,.49)*(spec+.33*fresnel);
    lit+=mix(vec3(.044,.12,.17),vec3(.51,.43,.28),strip)*(.38+.55*fresnel);
   }
   if(material==20.0)lit*=.67+.55*ndl+.12*mottle;
   if(material==22.0)lit+=base*vec3(.11,.30,.19)*(1.0-ndl)*sunReach;
   if(material==21.0)lit=vec3(1.52,.81,.28)*(.88+.12*mottle+.032*sin(clock*1.52+worldPoint.z));
   if(material==21.&&paint.b<0.&&detail>.1&&depth<32.){
    float nearPane=1.-smoothstep(14.,32.,depth);
    lit*=mix(1.,recessLight(paint.xy,paint.b< -1.5?vec3(-V.z,V.y,V.x):V),nearPane);
    lit+=vec3(.04,.21,.27)*nearPane*fresnel;
   }
   if(material==24.0){
    float facing=dot(normalize(V.xz+vec2(.0001)),vec2(cos(clock*.62),sin(clock*.62)));
    float beam=pow(max(0.,facing),19.);
    float lens=.85+.15*cos(localPoint.y*39.);
    lit=vec3(1.,.72,.35)*lens*(.74+1.6*beam);
   }
   if(material==29.){
    float ribs=pow(.5+.5*cos(12.*atan(localPoint.z,localPoint.x)),6.);
    float edgeLight=pow(1.-clamp(ndv,0.,1.),1.8);
    lit=mix(vec3(.09,.24,.46),vec3(.22,.93,1.),.29+.54*edgeLight+.14*ribs);
    lit+=vec3(.15,.55,.49)*exp(-9.*abs(localPoint.y-.06));
   }
   if(material==30.)lit=mix(vec3(.21,.49,.79),vec3(.72,1.28,1.32),.55+.45*cos(localPoint.y*5.+clock*2.));
   if(material==27.)lit=base*(.53+.67*ndl+.13*mottle)+vec3(.19,.035,.01)*fresnel;
   if(material==28.)lit=vec3(1.25,.65,.29)*(.93+.19*sin(clock*1.8+worldPoint.x*3.+worldPoint.z));
   if(material==25.0){
    float flash=pow(max(0.,dot(N,normalize(V+vec3(-.2,.7,-.6)))),12.);
    lit=base*(.55+.33*N.y+.18*ndl)+vec3(.42,.64,.65)*flash+.26*fresnel;
   }
   if(material==19.0)lit=lureTint*(1.0+.26*ndl)+vec3(.05,.13,.10);
   if(detail>.1&&(material==15.||material==23.||material==20.||material==17.||material==18.)){
    vec3 env=harbourProbe(reflect(-V,N),rough,worldPoint);
    float metallic=material==23.?1.-smoothstep(.48,.84,mottle):0.;
    vec3 f0=mix(vec3(.047),vec3(.96,.63,.26),metallic);
    vec3 F=mix(f0,vec3(1.),fresnel);
    lit=lit*mix(.68,1.,patina.a)*(1.-.25*metallic)+env*F*(1.-rough*.62);
    if(material==15.){
     float edge=pow(1.-clamp(ndv,0.,1.),2.);
     lit+=vec3(.12,.29,.34)*edge*smoothstep(-.6,.68,N.y);
     lit+=vec3(.18,.066,.034)*smoothstep(.53,1.1,abs(localPoint.x))*(1.-ndl);
    }
   }
   if(actor==15&&material>14.5&&material<18.5&&!(material==17.&&localPoint.z<.5)){
    // Sola: subsurface wrap skin, translucent fins and flukes, glossy eyes and woven silk.
    // Detail lives in bind space (localPoint), so it rides the skeleton.
    vec3 q=localPoint;
    float fine=detail>.1?1.-smoothstep(6.,26.,depth):0.;
    float w=dot(N,L);
    vec3 env=harbourProbe(reflect(-V,N),material==18.?.75:.3,worldPoint);
    vec3 ambient=mix(vec3(.30,.44,.54),vec3(.70,.86,.92),N.y*.5+.5);
    vec3 key=vec3(1.12,1.03,.95)*sunReach;
    float F=.04+.96*pow(1.-ndv,5.);
    if(material<16.5){
     vec3 albedo=paint.rgb*actorTint;
     if(fine>0.){
      albedo*=.94+.05*grain(q*6.3)+.03*grain(q*31.);
      // Fine creases between the sculpted neck folds.
      float neck=smoothstep(.37,.43,q.z)*(1.-smoothstep(.6,.66,q.z))*smoothstep(-.15,.25,q.y);
      float creases=pow(.5+.5*cos((q.z-.435-.025*q.x*q.x)*193.3),8.);
      albedo*=1.-.10*creases*neck*fine;
      // Three pale healed scars slanting across the left flank. They are Sola's alone: the other belugas
      // draw this model with a zero accent colour (actors.js BELUGA_ACCENT) and skip them.
      if(q.x<-.3&&lureTint.x>.3){
       float s=(q.z-.24)-.68*(q.y-.13),scar=0.;
       for(int i=0;i<3;i++){float d=(s-.13*float(i)+.012*sin(q.z*40.))/.011;scar+=exp(-d*d);}
       scar*=(1.-smoothstep(.1,.36,abs(q.z-.30)))*(1.-smoothstep(.08,.24,abs(q.y-.13)));
       albedo=mix(albedo,vec3(.86,.74,.76),.55*scar*fine);
      }
      // Faint speckles along the back.
      float spots=smoothstep(.70,.78,grain(q*vec3(14.,14.,9.)))*smoothstep(0.,.3,q.y)*(1.-smoothstep(.8,1.2,q.z));
      albedo*=1.-.07*spots*fine;
     }
     float wrapD=max(0.,(w+.5)/1.5);wrapD*=wrapD;
     float scatter=smoothstep(-.5,.1,w)*(1.-smoothstep(.1,.6,w));
     float cavity=.80+.20*smoothstep(-.7,.5,N.y);
     vec3 diffuse=albedo*(ambient*cavity*.78+key*wrapD*.62)+albedo*vec3(.20,.12,.10)*scatter*sunReach;
     // Fin tips and fluke blades let light through.
     float thin=material==16.?(q.z>-1.3?smoothstep(.5,.98,abs(q.x)):.35+.65*smoothstep(.15,.9,abs(q.x))):0.;
     float back=pow(clamp(dot(V,-L)*.5+.5,0.,1.),3.)+.4*(1.-max(0.,w));
     diffuse+=albedo*vec3(.42,.36,.30)*thin*back*(.35+.65*sunReach);
     // Wet skin: a tight highlight over a broad soft lobe, plus a cool rim for dark water.
     float wet=pow(ndh,90.)*.9+pow(ndh,14.)*.12;
     lit=diffuse+vec3(.85,.94,1.)*wet*sunReach*(.6+.4*ndl)+env*F*.55;
     lit+=vec3(.20,.38,.46)*pow(1.-ndv,2.6)*smoothstep(-.6,.7,N.y)*.8;
     lit+=albedo*vec3(.13,.25,.20)*nearLamp*nearLamp;
    }else if(material==17.){
     // Eye: dark brown iris round a black pupil under a glassy cornea.
     vec3 eyeC=vec3(sign(q.x)*.4395,.0756,.933);
     float f=dot(normalize(q-eyeC),normalize(vec3(sign(q.x)*.956,-.239,.35)));
     vec3 iris=mix(vec3(.11,.07,.048),vec3(.008,.007,.009),smoothstep(.82,.94,f));
     iris=mix(vec3(.045,.05,.058),iris,smoothstep(.35,.62,f));
     lit=iris*(ambient*.5+key*ndl*.4)+env*F*.9;
     // A catchlight that follows the camera keeps her gaze alive in the dark.
     vec3 Lc=normalize(V+vec3(0.,.55,0.)+.25*L);
     lit+=vec3(.95,.98,1.)*(pow(max(0.,dot(N,normalize(V+Lc))),900.)*2.4+pow(ndh,600.)*1.4*sunReach);
    }else{
     // Silk scarf: twill weave, soft cloth sheen at grazing angles, glinting gold thread.
     vec3 albedo=paint.rgb;
     float gold=step(.7,paint.r)*step(.4,paint.g);
     if(fine>0.){
      vec2 t=vec2(q.x*.7+q.z,q.y-q.x*.7+q.z*.3)*150.;
      float weave=sin(t.x)*sin(t.y),twill=.5+.5*sin(t.x+t.y*.5);
      albedo*=1.+(.10*weave+.08*(twill-.5))*fine+.06*(grain(q*48.)-.5)*fine;
     }
     float wrapD=max(0.,(w+.4)/1.4);
     float rim=pow(1.-ndv,3.);
     lit=albedo*(ambient*.82+key*wrapD*.72);
     lit+=albedo*vec3(1.4,.75,.7)*rim*(.35+.4*sunReach)+mix(albedo,vec3(1.),.4)*pow(ndh,24.)*.10*sunReach;
     lit+=gold*(vec3(1.,.8,.45)*pow(ndh,40.)*.7*sunReach+env*F*.4);
     lit+=albedo*vec3(.13,.25,.20)*nearLamp*nearLamp;
    }
   }
   base=lit;
  }else if(material==11.0){
   // The continuous wake ribbon supplies the surface slope and crest; no particle texture.
   vec3 N=normalize(cross(dFdx(worldPoint),dFdy(worldPoint))), V=normalize(camera-worldPoint);
   if(dot(N,V)<0.)N=-N;
   float rim=pow(1.-abs(dot(N,V)),2.);
   float sparkle=pow(max(0.,dot(reflect(-V,N),normalize(skyDirection))),28.);
   float u=smoothNormal.x, strength=max(0.,smoothNormal.y);
   float softEdge=1.-smoothstep(.20,1.,abs(u));
   float crest=exp(-pow((u-.04)*3.1,2.));
   wakeAlpha=strength*softEdge*(.18+.82*crest);
   base=mix(vec3(.11,.32,.41),base,crest)*(.59+.41*daylightLevel)+vec3(.11,.18,.20)*rim+vec3(.28,.24,.14)*sparkle*daylightLevel;
  }else if(material==12.0){
   // Bioluminescent plankton: a soft emissive disc with a bright core.
   vec2 uv=smoothNormal.xy;
   float r2=dot(uv,uv);
   if(r2>=1.0)discard;
   float core=exp(-r2*10.0),halo=exp(-r2*2.8)*(1.0-r2);
   result=vec4(paint.rgb*(1.1+1.2*core),paint.a*clamp(core*.9+halo*.4,0.,1.));
   return;
  }else if(material>9.5){
   vec2 uv=smoothNormal.xy;
   float radius=length(uv);
   if(radius>=1.0)discard;
   float edge=smoothstep(.57,.96,radius)*(1.0-smoothstep(.94,1.0,radius));
   float glint=exp(-dot(uv-vec2(-.37,.48),uv-vec2(-.37,.48))*27.0);
   float rebound=exp(-dot(uv-vec2(.45,-.49),uv-vec2(.45,-.49))*38.0);
   vec3 tint=mix(vec3(.18,.66,.85),vec3(.90,1.0,1.0),clamp(glint+edge*.60,0.0,1.0));
   result=vec4(tint,paint.a*(edge*.63+glint*.76+rebound*.30+.045));
   return;
  }else if(material>8.5){
   vec3 V=normalize(camera-worldPoint),N=normalize(smoothNormal);
   float edge=pow(1.0-abs(dot(N,V)),2.3);
   float folds=sin(worldPoint.y*15.0+worldPoint.z*9.0-clock*9.0)*.5+.5;
   float eddy=grain(worldPoint*5.0+vec3(0.0,-clock*1.8,clock*.45));
   float lace=(1.0-smoothstep(.008,.065,abs(eddy-.51)))*smoothstep(.36,.77,folds);
   base=mix(base*vec3(.48,.72,.81),vec3(.80,.97,1.0),clamp(.48*edge+.34*pow(folds,7.0)+lace*.77,0.0,1.0));
  }else if(material>6.5&&material<7.5){
   vec2 w=worldPoint.xz;
   float a=sin(w.x*.25+w.y*.16+clock*.65), b=sin(w.y*.38-w.x*.12-clock*.48);
   float c=sin(w.x*1.15+w.y*.69+clock*1.1), d=sin(w.y*1.9-w.x*.8-clock*1.3);
   vec3 V=normalize(camera-worldPoint),L=normalize(skyDirection);
   // Derivatives of the same three swells used by the surf physics.
   vec2 slope=vec2(.055,.035)*${swellAmp[0].toFixed(3)}*cos(dot(w,vec2(.055,.035))+clock*.65)
      -vec2(-.021,.066)*${swellAmp[1].toFixed(3)}*sin(dot(w,vec2(-.021,.066))-clock*.48)
      +vec2(.22,.16)*${swellAmp[2].toFixed(3)}*cos(dot(w,vec2(.22,.16))+clock);
   // True swell height at this point (same phases as the mesh displacement).
   float swellLevel=(${swellAmp[0].toFixed(3)}*sin(dot(w,vec2(.055,.035))+clock*.65)+${swellAmp[1].toFixed(3)}*cos(dot(w,vec2(-.021,.066))-clock*.48)+${swellAmp[2].toFixed(3)}*sin(dot(w,vec2(.22,.16))+clock))/${(swellAmp[0]+swellAmp[1]+swellAmp[2]).toFixed(3)};
   vec2 q=w*vec2(.67,1.27);
   float warp=grain(vec3(q*.36,clock*.13));
   float nearWave=1.-smoothstep(26.,135.,depth);
   slope+=vec2(.05*cos(w.x*.7+warp*8.+a),.082*sin(q.y*1.6+warp*6.+b-clock))*(.25+.75*nearWave);
   if(detail>.1&&depth<80.){
    vec2 cap=q*2.7+vec2(clock*.36,-clock*.66);
    vec2 ripple=vec2(grain(vec3(cap,1.)),grain(vec3(cap.yx,6.)))-.5;
    vec2 seaA=texture(relief,w*.115+vec2(.027,-.039)*clock).rg-.5;
    vec2 seaB=texture(relief,mat2(.8,.6,-.6,.8)*w*.36+vec2(-.04,.012)*clock).rg-.5;
    slope+=(ripple*.20+seaA*.22+seaB*.115)*nearWave;
    vec2 fromHull=w-hero.xz;
    float hullRadius=length(fromHull);
    slope+=fromHull/max(hullRadius,.05)*(.086*sin(hullRadius*9.-clock*4.)*exp(-hullRadius*.72)*(1.-smoothstep(.18,1.,abs(hero.y-100.))));
   }
   vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
   float cosine=clamp(abs(dot(N,V)),0.,1.);
   float fresnel=.0204+.9796*pow(1.-cosine,5.);
   float snellWindow=smoothstep(.650,.690,cosine);
   if(camera.y<100.)fresnel=mix(1.,fresnel,snellWindow);
   vec3 R=reflect(-V,N);
   float sparkle=pow(max(0.,dot(R,L)),245.);
   float sheen=pow(max(0.,dot(R,L)),12.);
   vec3 sky=mix(vec3(.085,.15,.25),vec3(.69,.81,.82),daylightLevel);
   // Analytic environment reflection: soft layered cloud banks and a
   // long warm solar lobe, distinct from the direct specular glint.
   if(detail>.1&&camera.y>=100.){
    float cloud=grain(R*vec3(11.,5.,11.)+vec3(clock*.014,0.,0.));
    float bank=smoothstep(.45,.71,cloud)*smoothstep(.03,.18,R.y);
    sky=mix(sky,vec3(.83,.88,.88),bank*.57*daylightLevel);
    sky+=vec3(.31,.18,.07)*pow(max(0.,dot(R,L)),4.)*daylightLevel;
   }
   sky=mix(sky,vec3(.043,.21,.34),smoothstep(.0,.68,abs(R.y)));
   vec3 ocean=mix(vec3(.007,.068,.12),vec3(.02,.31,.38),(.21+.79*daylightLevel)*(.3+.7*warp));
   // Long swells read as light crests and deep troughs, not just ripples.
   ocean=ocean*(1.+.46*swellLevel)+vec3(.0,.06,.055)*max(swellLevel,0.)*(.3+.7*daylightLevel);
   base=mix(ocean,sky,fresnel*.87);
   base+=vec3(1.,.88,.63)*(sparkle*1.6+sheen*.18)*(.19+.81*daylightLevel);
   base+=vec3(.09,.22,.24)*nearWave*smoothstep(.71,.93,warp)*max(.0,c*d);
   if(camera.y<100.){
    float windowLight=snellWindow;
    vec3 throughSky=mix(vec3(.045,.15,.25),vec3(.57,.90,1.),daylightLevel);
    base=mix(base,vec3(.035,.41,.53),.53+.12*a);
    base=mix(base,throughSky,.74*windowLight);
   }
   if(camera.y>=100.){
    float across=(gl_FragCoord.x-sunScreen.x)*sunScreen.y;
    float path=exp(-abs(across)*9.);
    float spark=pow(max(0.,1.-abs(across+slope.x*1.1)),34.);
    float facet=smoothstep(.04,.18,slope.y+.05*sin(5.*q.x+clock));
    base+=vec3(1.,.80,.49)*daylightLevel*path*(.11+spark*facet*2.35);
    // The moon shares the sun's screen position at night: a cool, narrower
    // glitter path that fades out through dawn and dusk.
    float night=1.-smoothstep(.0,.22,daylightLevel);
    base+=vec3(.55,.70,.95)*night*exp(-abs(across)*10.)*(.085+spark*facet*1.25);
    if(detail>.1){
     // Wave height proxy from the same swell phases that drive the normals.
     float swellHeight=.5*a+.3*b+.14*c+.06*d+.3*swellLevel;
     // Whitecaps break on the steepest crests and tear apart into streaks.
     vec2 breakUV=q*3.1+vec2(clock*.42,-clock*.3);
     float tear=grain(vec3(breakUV,clock*.17));
     float crest=smoothstep(.58,.92,swellHeight+.14*(tear-.5));
     float whitecap=crest*smoothstep(.46,.72,tear)*nearWave;
     float lit=.22+.78*daylightLevel+.12*night;
     base=mix(base,vec3(.86,.94,.95)*lit,clamp(whitecap*.52,0.,.6));
     // Light passing through a thin, back-lit crest glows green-turquoise.
     vec2 toSun=normalize(L.xz+vec2(.0001)),toEye=normalize(-V.xz+vec2(.0001));
     float backlit=max(0.,dot(toSun,toEye))*smoothstep(.12,.8,swellHeight);
     base+=vec3(.025,.20,.19)*backlit*daylightLevel*nearWave*(1.-fresnel);
    }
   }
   // Normal-derived distortion, fading at the horizon, foam and grazing
   // reflection. Use a scene snapshot rather than rendering the world twice.
   refractOffset=vec2(dot(slope,vec2(axes.y,-axes.x)),dot(slope,vec2(axes.x,axes.y)))*.019;
   refractMix=(1.-fresnel)*nearWave*.87;
  }else if(material>4.5&&material<5.5){
   base=base*1.35+vec3(.28,.18,.07);
  }else if(material>.5){
   vec3 N=normalize(smoothNormal);
   vec3 V=normalize(camera-worldPoint);
   if(dot(N,V)<0.)N=-N;
   vec3 L=normalize(skyDirection);
   // Rock share of the surface: rocks and cliffs are 1, flat sand 0; seabed terrain blends by its smoothed slope so the
   // sand and rock looks never step at a tile edge.
   float rockW=isTerrain?smoothstep(.93,.62,smoothNormal.y):(material==4.?1.:0.);
   float sandW=isTerrain?1.-rockW:(material>7.5?1.:0.);
   if(detail>.1&&depth<48.&&((material>=1.&&material<1.5)||material==4.||material==8.)){
    float closeWear=1.-smoothstep(12.,48.,depth);
    N=mineralNormal(N,worldPoint*mix(7.6,4.2,rockW),closeWear*mix(.30,.52,rockW));
   }
   // Baked textures (docs/tools/material-maker.md): sand flats, rock (basalt for dark paint, limestone for pale),
   // iron hulls and the wood deck. They modulate the colour and bend the normal before lighting, fade out by 64
   // units where the procedural look takes over, and cost nothing on Performance or before a layer is decoded.
   float emberMask=0.;
   if(detail>.1&&depth<64.){
    float fade=1.-smoothstep(26.,64.,depth);
    // a slow world-space wobble of the tile coordinates keeps ripples and cracks from running in straight lines
    vec2 warp=(vec2(grain(worldPoint*.05),grain(worldPoint*.05+vec3(7.3,1.9,4.1)))-.5)*1.4;
    float macro=.82+.36*grain(worldPoint*.037+vec3(3.1,0.,5.2));
    vec3 mul=vec3(1.),bump=vec3(0.);float crack=0.;
    bool roadFloor=material==4.&&abs(worldPoint.y)<.01&&abs(worldPoint.x)<2.5&&worldPoint.z>=-6.&&worldPoint.z<506.;
    if((material>7.5||material==4.)&&!roadFloor){
     // Sand floor, cracked basalt (watery and volcanic rock, ash on volcanic floors) or sandstone (limestone texture on
     // sandy rock). Unstyled rock keeps the old rule: pale paint is limestone, dark paint basalt. Weights follow the
     // style mix, so a style border cross-fades the textures instead of switching them.
     float lava=styL,dry=styD;
     float pale=styW+styL+styD>.5?dry:step(.34,dot(paint.rgb,vec3(.3,.59,.11)));
     float wSand=sandW*(1.-lava),wBas=sandW*lava+rockW*(1.-pale),wLim=rockW*pale;
     matAdd(0.,${matMean('seabed_sand')},mix(.34,.28,dry),.58+.08*dry-.0*lava,mix(.34,.38,dry),wSand*fade,worldPoint,N,warp,macro,mul,bump,crack);
     float crack0=crack;
     matAdd(2.,${matMean('wet_basalt')},.3,mix(.55,.6,sandW),mix(.42,.3,sandW),wBas*fade,worldPoint,N,warp,macro,mul,bump,crack);
     matAdd(4.,${matMean('coral_limestone')},.3,.5,.38,wLim*fade,worldPoint,N,warp,macro,mul,bump,crack);
     // The darkest part of the basalt albedo is its crack network: that is where the embers sit (volcanic style only).
     emberMask=(crack-crack0)*lava;
    }
    else if(material>=1.&&material<1.5)matAdd(8.,${matMean('rusted_iron')},.6,.42,.26,fade,worldPoint,N,warp,macro,mul,bump,crack);
    else if(material>1.7&&material<1.8)matAdd(6.,${matMean('ship_hull_wood')},.8,.55,.24,fade,worldPoint,N,warp,macro,mul,bump,crack);
    base*=mul;
    N=normalize(N+bump);
   }
   if(detail>.1&&depth<39.){
    vec4 r=weather(worldPoint,N);
    float blend=1.-smoothstep(16.,39.,depth);
    N=reliefNormal(N,r,blend*.23);
    base*=1.+blend*((r.b-.5)*.28-(1.-r.a)*.42);
   }
   float sun=max(dot(N,L),0.0);
   float skyFill=.12+.08*daylightLevel;
   float right=max(dot(N,normalize(vec3(.71,.34,.52))),0.0);
   float waterDepth=max(0.0,100.0-worldPoint.y);
   float sunReach=exp(-waterDepth*.018)*daylightLevel;
   // Hemispheric ambient: tops catch the downwelling light, undersides fall
   // off, so form reads even where the sun no longer reaches.
   float diffuse=(.45+skyFill)*(.80+.26*N.y)+(.22+.39*sunReach)*sun+.11*right;
   float gloss=34.0;
   float spec=.15;
   float reflected_boost=0.;
   float fine=0.0;
   if(depth<56.0&&detail>.1){
    fine=grain(worldPoint*vec3(27.0,41.0,27.0))-.5;
   }
   float closeDetail=(1.0-smoothstep(14.0,48.0,depth))*detail;
   if(isTerrain){
    // Seabed terrain: the sand part (ripples, damp or dry) and the rock part (strata) are both evaluated and mixed by slope.
    float phase=worldPoint.x*5.4+worldPoint.z*1.9+1.8*sin(worldPoint.z*.58)+.8*sin(worldPoint.x*.9);
    float ripple=sin(phase);
    base*=1.+(-.05+(.12*ripple+.20*fine)*closeDetail*(1.+.5*styD))*sandW;
    N=normalize(N+vec3(.17*cos(phase),0.0,.06*cos(phase))*closeDetail*(1.+.35*styD)*sandW);
    float styled=styW+styL+styD;
    // Watery floor is damp and glossy, with the same weed-green mottling the rock gets; volcanic and sandy floors are matte.
    float damp=grain(worldPoint*vec3(2.4,.61,2.4));
    base=mix(base,base*vec3(.58,1.1,1.0),smoothstep(.5,.78,damp+.1*N.y)*closeDetail*.62*styW*sandW);
    float sandGloss=styled>.5?26.*styW+6.*styL+5.*styD:10.,sandSpec=styled>.5?.12*styW+.014*styL+.012*styD:.04;
    reflected_boost=.1*pow(max(0.,dot(N,normalize(L+V))),28.)*damp*styW*sandW;
    float beds=worldPoint.y*9.0+grain(worldPoint*.8)*5.2+worldPoint.x*.32;
    float vein=pow(.5+.5*cos(beds),11.0)*closeDetail;
    vec3 rockTone=mix(base,vec3(.58,.51,.42),vein*.24)*(.88+.20*grain(worldPoint*7.7)+fine*.22);
    base=mix(base,rockTone,rockW);
    gloss=mix(sandGloss,13.,rockW);spec=mix(sandSpec,.045,rockW);
   }else if(material>7.5){
    float phase=worldPoint.x*5.4+worldPoint.z*1.9+1.8*sin(worldPoint.z*.58)+.8*sin(worldPoint.x*.9);
    float ripple=sin(phase);
    base*=.95+(.12*ripple+.20*fine)*closeDetail;
    N=normalize(N+vec3(.17*cos(phase),0.0,.06*cos(phase))*closeDetail);
    gloss=10.0;spec=.04;
   }else if(material<1.5){
    float rust=grain(worldPoint*vec3(2.6,6.0,2.6));
    float corrosion=smoothstep(.57,.91,rust);
    float axis=worldPoint.y*80.0+worldPoint.z*4.1;
    float brush=sin(axis)*.036*(1.0-smoothstep(.3,2.8,fwidth(axis)))*closeDetail;
    base=mix(base,vec3(.28,.155,.095),corrosion*.45)*(1.0+fine*.22+brush);
    gloss=39.0;spec=.29;
   }else if(material<1.9){
    float planks=grain(worldPoint*vec3(1.4,5.5,3.));
    base*=.9+.18*planks+fine*.08;gloss=18.0;spec=.08;
   }else if(material<2.5){
    float mottling=grain(worldPoint*vec3(3.2,5.4,4.1));
    base*=.91+.14*mottling+fine*.055;gloss=36.0;spec=.13;
   }else if(material<3.5){
    float vein=sin(worldPoint.y*29.0+worldPoint.z*10.0+worldPoint.x*6.2)*.05;
    base*=1.0+vein+fine*.17;gloss=25.0;spec=.20;
    // HD foliage: green paint reads as leaf (leaflet veins, speckle, yellow-to-blue-green
    // variation, sunlit translucency), brown paint as bark (vertical fibres, ring cracks).
    if(closeDetail>.01){
     float leafy=clamp((base.g-max(base.r,base.b))*7.0,0.0,1.0);
     float fib=grain(worldPoint*vec3(15.0,2.1,15.0));
     float bark=.84+.24*fib+.07*sin(worldPoint.y*38.0+fib*7.0)-.12*pow(.5+.5*sin(worldPoint.y*6.3+fib*3.0),18.0);
     float cell=grain(worldPoint*vec3(11.0,13.0,11.0)),speck=grain(worldPoint*31.0);
     float ribs=pow(abs(sin((worldPoint.x+worldPoint.z)*21.0+cell*4.0)),12.0);
     float leaf=.86+.2*cell+.1*speck-.1*ribs;
     base*=mix(1.0,mix(bark,leaf,leafy),closeDetail);
     base*=mix(vec3(1.0),mix(vec3(1.07,1.04,.84),vec3(.9,1.0,1.06),cell),leafy*.55*closeDetail);
     base+=base*leafy*closeDetail*.32*pow(max(0.0,dot(-V,L)),3.0)*sunReach;
     gloss=mix(gloss,14.0,(1.0-leafy)*closeDetail);spec=mix(spec,.32,leafy*speck*closeDetail);
    }
   }else if(material<4.5){
    float beds=worldPoint.y*9.0+grain(worldPoint*.8)*5.2+worldPoint.x*.32;
    float vein=pow(.5+.5*cos(beds),11.0)*closeDetail;
    base=mix(base,vec3(.58,.51,.42),vein*.24);
    base*=.88+.20*grain(worldPoint*7.7)+fine*.22;gloss=13.0;spec=.045;
   }else{
    float weave=sin(worldPoint.z*140.0)*sin(worldPoint.y*156.0);
    base*=1.0+.065*weave+.095*fine;gloss=10.0;spec=.063;
   }
   float reflected=pow(max(dot(N,normalize(L+V)),0.0),gloss)*spec+reflected_boost;
   float rim=pow(1.0-max(dot(N,V),0.0),3.0);
   // Diffuse sky fill plus a broad reflected band, softened by wet mineral
   // roughness. The reflection never changes collision geometry.
   vec3 R=reflect(-V,N);
   float reflectedSky=smoothstep(-.40,.75,R.y);
   vec3 indirect=mix(vec3(.015,.051,.07),vec3(.09,.24,.31),reflectedSky);
   if(material<1.5)base+=indirect*(.21+.53*rim);
   vec3 delta=lure-worldPoint;
   float glow=pow(max(0.0,1.0-length(delta)/lampRadius),2.0)*(.33+.67*max(0.0,dot(N,normalize(delta+vec3(.001)))));
   float lampZ=floor((worldPoint.z-6.0)/7.0+.5)*7.0+6.0;
   vec3 lamp=vec3(worldPoint.x<0.0?-2.38:2.38,1.18,lampZ);
   vec3 lampDelta=lamp-worldPoint;
   float lampFalloff=pow(max(0.0,1.0-length(lampDelta)/5.1),2.0);
   lampFalloff*=step(-6.,worldPoint.z)*step(worldPoint.z,506.);
   float lampFacing=.35+.65*max(dot(N,normalize(lampDelta+vec3(.0001))),0.0);
   float caustic=0.;
   if(detail<.1){
    vec2 flow=worldPoint.xz+worldPoint.y*.32;
    float ridge=sin(flow.x*1.23+flow.y*.81+sin(flow.y*.97-clock*.64)*1.6+clock*.45);
    float crossLight=sin(flow.y*1.74-flow.x*.65+sin(flow.x*.75+clock*.43)*1.3);
    caustic=pow(1.0-abs(ridge*.55+crossLight*.45),18.0);
    caustic*=sunReach*max(0.0,N.y)*(1.0-smoothstep(12.0,110.0,depth))*.46;
   }
   float gap=hero.y-worldPoint.y;
   vec2 under=worldPoint.xz-hero.xz+max(gap,0.0)*skyDirection.xz*.19;
   vec2 local=vec2(dot(under,vec2(heading.y,-heading.x)),dot(under,heading));
   float blur=.08+max(gap,0.0)*.057;
   float body=length((local-vec2(0.,.10))/vec2(.48,1.32));
   float tail=length((local-vec2(0.,-1.42))/vec2(.67,.26));
   float fin=length(vec2(abs(local.x)-.48,local.y+.22)/vec2(.40,.24));
   float shadow=(1.0-smoothstep(.72-blur,1.1+blur,min(body,min(tail,fin))))*
    (1.0-smoothstep(1.0,12.0,gap))*smoothstep(.2,.65,gap)*max(0.0,N.y);
   if(material>1.8&&material<2.5)shadow=0.0;
   if(shadowStep>0.)shadow*=.19;
   // Bevel, grout and paired brass inlays in world space, without coplanar decals.
   if(material==4. && abs(worldPoint.y)<.005 && abs(worldPoint.x)<2. && worldPoint.z>=-6. && worldPoint.z<506.){
    vec2 uv=worldPoint.xz*vec2(1.,1.5);
    vec2 joint=abs(fract(uv+.5)-.5);
    float edge=min(joint.x,joint.y*.667);
    float aa=max(.002,fwidth(edge));
    float brass=abs(abs(abs(worldPoint.x)-1.78)-.052);
    float line=1.-smoothstep(.009,.016+aa,brass);
    base=mix(base*vec3(.87,.99,1.09),vec3(.66,.44,.20),line*.78);
    base*=.43+.57*smoothstep(.002,.012+aa,edge)+.24*exp(-abs(edge-.021)*110.);
    if(detail>.1&&worldPoint.z<58.&&depth<32.){
     // Cleared customs rosettes at the head of each platform. Filter the
     // radial brass and enamel using the footprint instead of thin decals.
     vec2 q=vec2(worldPoint.x,mod(worldPoint.z+6.,14.)-7.);
     float d=length(q),fw=clamp(fwidth(d),.004,.14);
     float fan=cos(atan(q.y,q.x+.00001)*12.);
     float rays=abs(d-(.77+.30*fan));
     float groove=min(abs(d-1.42),min(abs(d-1.31),min(abs(d-.34),rays)));
     float trim=(1.-smoothstep(.017,.032+fw,groove))*.034/(.034+fw);
     float seal=(1.-smoothstep(1.43,1.45+fw,d))*(1.-smoothstep(19.,32.,depth));
     vec3 tile=mix(base*vec3(.39,.75,.73),vec3(.91,.59,.22),trim);
     base=mix(base,tile,seal*(.93-.21*grain(worldPoint*11.)));
    }
   }
   if(rockW>.01&&closeDetail>.0){
    float wet=grain(worldPoint*vec3(2.4,.61,2.4));
    float algae=smoothstep(.52,.78,wet+.12*N.y)*closeDetail*(1.-smoothstep(98.6,100.4,worldPoint.y))*(1.-styL)*(1.-styD)*rockW;
    base=mix(base,base*vec3(.42,1.14,.90),algae*.83);
    reflected+=.14*pow(max(0.,dot(N,normalize(L+V))),32.)*wet*(1.-.85*styL)*(1.-.9*styD)*rockW;
   }
   float crevice=1.0-max(N.y,0.0);
   // Far-field rock banding: the fine relief fades out past 48 units, so keep
   // sediment bands on cliffs and broad mottling on flats at every distance.
   if(material==4.||material==8.){
    float cliff=1.-smoothstep(.62,.9,smoothNormal.y);
    float band=.5+.5*sin(worldPoint.y*1.7+grain(worldPoint*vec3(.08,.02,.08))*6.);
    base*=mix(vec3(1.),vec3(.86,.84,.82)+vec3(.18,.15,.12)*band,cliff*.6);
    base*=.9+.2*grain(worldPoint*vec3(.11,0.,.11));
   }
   float sediment=grain(worldPoint*.42);
   float patina=smoothstep(.55,.79,sediment)*closeDetail;
   if(material<1.5)base=mix(base,base*vec3(.73,1.05,1.03),patina*.38);
   float occlusion=1.0-.12*crevice*closeDetail;
   base=base*(diffuse-shadow*.35)*occlusion+vec3(.82,.94,.87)*caustic*.74+vec3(.46,.69,.76)*(.11*rim+reflected)
     +vec3(.24,.62,.48)*glow*.52+vec3(1.35,.69,.22)*lampFalloff*lampFacing*1.12;
   // Sandy ground keeps its warmth in deep water: the green-blue water grade would otherwise turn it olive.
   base*=mix(vec3(1.),vec3(1.3,1.0,.68),styD);
   if(emberMask>.001){
    // Volcanic bed: a faint ember glow in the cracks. A slow patch mask keeps some regions cold, the pulse is slow,
    // and the glow is unlit so it also shows in dark water.
    float live=smoothstep(.34,.62,grain(worldPoint*.021+vec3(2.,0.,9.)));
    float pulse=.68+.32*sin(clock*.8+grain(worldPoint*.11)*31.);
    float ember=emberMask*live*pulse*(.5+.5*smoothstep(.2,.9,N.y));
    base+=vec3(1.05,.34,.07)*ember*.46+vec3(.3,.07,.0)*ember*ember;
   }
  }
  if(detail>.1&&abs(worldPoint.z-21.)<11.&&abs(worldPoint.x)<15.&&worldPoint.y<14.&&material!=21.){
   vec3 delta=vec3(abs(worldPoint.x)-6.66,worldPoint.y-4.36,worldPoint.z-19.32);
   float pool=max(0.,1.-length(delta*vec3(.18,.18,.16)));
   base+=vec3(1.,.51,.18)*pool*pool*(.77+.08*sin(clock*1.6));
  }
  // Refracted bands share a world-locked phase across architecture and skin.
  if(detail>.1&&depth<61.&&worldPoint.y<99.&&material!=7.&&material!=11.&&material!=19.&&material!=21.){
   float facing=abs(dot(normalize(smoothNormal),vec3(-.437,.857,-.274)));
   float sunDepth=.27+.73*exp(-max(0.,100.-worldPoint.y)*.019);
   float focus=sunWeb(worldPoint,clock,depth)*(.07+.93*daylightLevel)*sunDepth
              *(1.-smoothstep(16.,61.,depth))*(.19+.81*facing)*keyLight
              *(1.+.32*styW-.26*styD-.62*styL);
   // Light bands: cool on watery ground, warm and whitish on sand.
   base*=1.+mix(vec3(.26,.55,.57),vec3(.52,.52,.36),styD)*focus;
   base+=mix(vec3(.076,.205,.215),vec3(.18,.17,.10),styD)*focus;
  }
  base*=mix(vec3(.48,.60,.72),vec3(1.),keyLight);
  base*=mix(vec3(1.),sectorLight,step(camera.y,99.5));
  // Explorer fill: in dark water Sola's pale body and Mote's lure throw a soft
  // light on the nearby seabed and structures, so shapes and their own colours
  // read within a few body lengths. A cool downwelling rim separates
  // silhouettes from the fog. Fades out in the lit shallows; Sola herself,
  // water, particles and emissive materials are skipped.
  float gloom=smoothstep(22.,80.,100.-hero.y)*step(camera.y,99.5);
  if(gloom>.001&&actor!=15&&actor!=1&&material>.5&&material!=5.&&material!=7.&&(material<8.5||material>12.5)&&material!=19.&&material!=21.&&material!=28.){
   vec3 Nf=normalize(smoothNormal),Vf=normalize(camera-worldPoint);
   if(dot(Nf,Vf)<0.)Nf=-Nf;
   vec3 toHero=hero+vec3(0.,1.4,0.)-worldPoint;
   float d=length(toHero);
   float reach=(1.-smoothstep(9.,22.,d))/(1.+d*d*.016);
   float facing=.22+.78*max(0.,dot(Nf,toHero/max(d,.001)));
   base+=paint.rgb*vec3(.78,.84,.80)*reach*facing*gloom*.30;
   // Wet sheen: a soft GGX-like lobe from the same light so rock, metal and
   // bone glint as Sola swims past (plants, sand and cloth stay matte).
   if(material<2.5||material==4.||material>14.5){
    vec3 Hh=normalize(toHero/max(d,.001)+Vf);
    float nh=max(0.,dot(Nf,Hh)),r2=material<1.5?.12:.28;
    float lobe=r2*r2/(3.14159*pow(nh*nh*(r2*r2-1.)+1.,2.));
    base+=vec3(.62,.80,.86)*min(lobe,6.)*reach*gloom*.045*(.04+.96*pow(1.-max(0.,dot(Nf,Vf)),5.)+.25);
   }
   float edge=pow(1.-max(0.,dot(Nf,Vf)),3.)*(.35+.65*max(0.,Nf.y));
   base+=vec3(.045,.16,.21)*edge*gloom*(1.-smoothstep(22.,74.,depth));
  }
  if(pointCount>0&&material!=5.&&material!=9.&&material!=11.&&material!=19.&&material!=21.&&material!=24.&&material!=28.&&material!=29.&&material!=30.){
   // Lanterns, lava and the lighthouse add warm light on top of everything lit; the sea surface takes only the glow.
   vec3 Nl=normalize(smoothNormal);
   if(dot(Nl,normalize(camera-worldPoint))<0.)Nl=-Nl;
   if(material==7.)base+=pointLighting(worldPoint,vec3(0.,1.,0.),true)*.5;
   else base+=(actor==15?base*.9+vec3(.03):paint.rgb)*pointLighting(worldPoint,Nl,false);
  }
  float submerged=1.0-smoothstep(99.2,101.0,min(camera.y,worldPoint.y));
  // Only the submerged segment of a line crossing sea level absorbs light.
  vec3 transmission=waterTransmission(length(camera-worldPoint)*wetFraction(camera.y,worldPoint.y));
  float elevation=(worldPoint.y-camera.y)/max(1.,depth);
  vec3 water=mix(vec3(.009,.075,.16),vec3(.032,.405,.58),smoothstep(-.24,.34,elevation));
  // Match distant fog to the backdrop's colour at the same ray height.
  // This avoids a dark slab where the terrain draw-range ends.
  if(camera.y<100.&&material!=7.){
   float deep=clamp((50.-hero.y)/78.,0.,1.);
   float nearSurface=clamp((hero.y-44.)/45.,0.,1.);
   vec3 zenith=vec3(26.+nearSurface*36.*daylightLevel,104.+nearSurface*(64.*daylightLevel-14.),141.+nearSurface*(55.*daylightLevel-8.))/255.;
   vec3 mid=vec3(16.,82.,119.)/255.,low=vec3(8.,50.,79.)/255.;
   float v=clamp(1.-gl_FragCoord.y*sunScreen.y,0.,1.);
   vec3 backdrop=(v<.46?mix(zenith,mid,v/.46):mix(mid,low,(v-.46)/.54))*(1.-deep*vec3(.82,.76,.65));
   water=mix(water,backdrop,smoothstep(42.,135.,depth));
  }
  if(camera.y<100.&&material!=7.){float wl=dot(water,vec3(.2126,.7152,.0722))*1.35;water=mix(water,wl*sectorFog.rgb,sectorFog.a);}
  water*=(.66+.34*daylightLevel)*mix(.84,1.20,smoothstep(-30.0,85.0,hero.y));
  vec3 attenuated=base*mix(vec3(1.),vec3(.88,.96,1.025),submerged);
  if(worldPoint.y>98.8&&camera.y>99.7&&material!=7.0){
   vec3 air=mix(vec3(.073,.135,.22),vec3(.59,.72,.78),daylightLevel);
   float aerial=1.-exp(-.0042*max(depth-16.,0.));
   attenuated=mix(attenuated,air,aerial*(material==24.? .16:.87));
  }

  float alpha=paint.a*wakeAlpha;
  if(camera.y>=100.0 && material!=7.0 && chartRange<4.0){
   vec2 q=worldPoint.xz;
   float sea=100.0+${swellAmp[0].toFixed(3)}*sin(q.x*.055+q.y*.035+clock*.65)+${swellAmp[1].toFixed(3)}*cos(q.y*.066-q.x*.021-clock*.48)+${swellAmp[2].toFixed(3)}*sin(q.x*.22+q.y*.16+clock);
   float immersion=sea-worldPoint.y;
   attenuated=mix(attenuated,vec3(.035,.31,.47),.68*smoothstep(-.02,.57,immersion));
   attenuated+=vec3(.32,.55,.58)*(1.0-smoothstep(.0,.042,abs(immersion)));
  }
  if(material==7.0){
   alpha=camera.y<100.0 ? mix(.92,.54,smoothstep(80.0,650.0,depth)) : mix(.72,1.0,smoothstep(.9,4.2,chartRange));
   // Do not expose the finite radial mesh edge: merge the distant surface
   // with the air/underwater panorama over its last few hundred units.
   alpha*=1.-smoothstep(420.,1200.,depth);
   // At the grazing horizon the mesh wave elevation can move more than
   // one pixel. Fade by the view angle as well as range for a seamless edge.
   alpha*=smoothstep(.001,.022,abs(normalize(camera-worldPoint).y));
   if(camera.y>=100.)attenuated=mix(attenuated,vec3(.11,.20,.31)+vec3(.41,.44,.42)*daylightLevel,smoothstep(60.,285.,depth)*.63);
  }
  vec3 finalColor=mix(water,attenuated,transmission);
  // Inside a tunnel (tunnels.js) everything beyond tunnelDark.y fades to black; tunnelDark.x is how deep Sola is in.
  if(tunnelDark.x>.001&&material!=7.)finalColor=mix(finalColor,vec3(.002,.006,.012),tunnelDark.x*smoothstep(tunnelDark.y*.3,tunnelDark.y,depth));
  if(material==7.&&refractionEnabled>.5&&refractMix>.001){
   vec2 uv=gl_FragCoord.xy*refractionTexel;
   vec2 shifted=uv+refractOffset;
   vec2 edge=min(shifted,1.-shifted);
   float edgeFade=smoothstep(.0,.018,min(edge.x,edge.y));
   shifted=clamp(shifted,refractionTexel,1.-refractionTexel);
   vec4 through=texture(opaqueColor,shifted);
   float valid=refractionGate(gl_FragCoord.z,texture(opaqueDepth,shifted).r,through.a)*edgeFade;
   // The opaque scene is premultiplied and already water-attenuated.
   vec3 refracted=through.rgb/max(.001,through.a);
   finalColor=mix(finalColor,refracted,valid*refractMix);
   if(camera.y>100.&&depth<47.){
    float gap=.24/max(.0001,1.-texture(opaqueDepth,uv).r)-.24/max(.0001,1.-gl_FragCoord.z);
    float foam=smoothstep(.0,.045,gap)*(1.-smoothstep(.07,.55,gap));
    float lace=grain(vec3(worldPoint.xz*5.4,clock*.9));
    finalColor=mix(finalColor,vec3(.77,.96,.96),foam*smoothstep(.28,.65,lace)*.82);
   }
  }
  result=vec4(finalColor,alpha);
 }`;
 function compile(type,source){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  return shader;
 }
 const program=gl.createProgram();
 gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const uniforms=Object.fromEntries(['camera','axes','projection','clock','lure','lampRadius','sunScreen','hero','heading','detail','daylightLevel','skyDirection','horizon','fineRegion','palette','actor','actorOrigin','actorBasis','actorTint','lureTint','sectorFog','sectorLight','swimMotion','waveClock','sunMap','sunAnchor','shadowStep','mineralVolume','relief','opaqueColor','opaqueDepth','refractionEnabled','refractionTexel','matTex','matReady','pointLight','pointTint','pointCount','lightSweep','tunnelDark'].map(k=>[k,gl.getUniformLocation(program,k)]));
 const buffer=gl.createBuffer(),vao=gl.createVertexArray();
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(const [index,count,offset] of [[0,3,0],[1,3,3],[2,4,6],[3,1,10]]){
  gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,count,gl.FLOAT,false,44,offset*4);
 }
 const mineralTexture=uploadMineralVolume(gl),reliefTexture=uploadRelief(gl);gl.uniform1i(uniforms.relief,6);
 // Baked material textures: one array texture on unit 7; null (and every flag 0) when the loader or array textures are missing.
 const matAtlas=typeof textures!=='undefined'&&textures.atlasGL?textures.atlasGL(gl,7):null,matOff=new Float32Array(12);
 gl.uniform1i(uniforms.matTex,7);gl.uniform1fv(uniforms.matReady,matOff);
 gl.uniform1i(uniforms.mineralVolume,3);
 gl.uniform1i(uniforms.opaqueColor,4);gl.uniform1i(uniforms.opaqueDepth,5);
 const post=abyssPass(gl,compile),shadows=harbourShadows(gl,vertex,compile),models={};
 // Keep CPU mesh data for context restoration. Only upload meshes a view actually uses.
 const stats={matTextures:true,matSettled:true,matFrames:0,models:0,modelBytes:0,terrainBytes:0,uploads:0,frameBytes:0,gpuMs:null,submitMs:0,refraction:false,refractionBytes:0};
 const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2'),pendingTimers=[];
 function pollGpu(){
  if(!timer)return;
  if(gl.getParameter(timer.GPU_DISJOINT_EXT)){
   for(const q of pendingTimers)gl.deleteQuery(q);
   pendingTimers.length=0;stats.gpuMs=null;return;
  }
  while(pendingTimers.length&&gl.getQueryParameter(pendingTimers[0],gl.QUERY_RESULT_AVAILABLE)){
   const q=pendingTimers.shift(),ms=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
   if(Number.isFinite(ms)&&ms>=0)stats.gpuMs=stats.gpuMs===null?ms:.78*stats.gpuMs+.22*ms;
   gl.deleteQuery(q);
  }
 }
 function uploadModel(source){
  const actorVao=gl.createVertexArray(),vertex=gl.createBuffer(),index=gl.createBuffer();
  gl.bindVertexArray(actorVao);gl.bindBuffer(gl.ARRAY_BUFFER,vertex);
  gl.bufferData(gl.ARRAY_BUFFER,source.vertices,gl.STATIC_DRAW);
  for(const [i,n,start] of [[0,3,0],[1,3,3],[2,4,6],[3,1,10],[4,1,11]]){
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,48,start*4);
  }
  if(source.bindings){
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,source.bindings,gl.STATIC_DRAW);
   for(const i of [10,11]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,(i-10)*16)}
   stats.modelBytes+=source.bindings.byteLength;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,source.indices,gl.STATIC_DRAW);
  stats.models++;stats.modelBytes+=source.vertices.byteLength+source.indices.byteLength;
  return {vao:actorVao,count:source.indices.length};
 }
 for(const [name,source] of Object.entries({...abyssModels,solaShadow:abyssModels.fallback.sola,moteShadow:abyssModels.fallback.mote})){
  if(name==='fallback'||name==='solaRig'||name==='solaLite')continue;
  let resident;
  Object.defineProperty(models,name,{get(){return resident??=uploadModel(source)}});
 }
 for(const name of ['solaRig','solaLite']){
  let resident;Object.defineProperty(models,name,{get(){return resident??=uploadModel(abyssModels[name])}});
 }
 // Batch opaque ellipsoids by projected size. Keep translucent effects sorted.
 const tubes=[5,8,16].map(n=>primitiveBatch(gl,n,true));
 // Round silhouettes near; stone gets its own knobbly unit sphere so boulders
 // and rock masses are not perfect ellipsoids.
 const spheres=[6,16,32].map(n=>sphereBatch(gl,n)),stones=[6,16,32].map(n=>sphereBatch(gl,n,true));
 const batches=spheres.concat(tubes,stones);
 const retained=new Map(),visible=[];
 const actors=[],actorPool=[];
 // The shadow pass needs every nearby plant at low LOD. Its compacted list
 // shares the low mesh's VAO and GPU buffer with the following colour pass.
 function instanceStream(mesh,code=13,stride=7){
  return {mesh,code,stride,data:new Float32Array(stride*64),used:0,buffer:null,capacity:0};
 }
 const lowBed=instanceStream('kelpLow'),highBed=instanceStream('kelp'),shadowBed=instanceStream('kelpLow');
 // Reef clusters and sea fans share the kelp transform layout but cast no shadows.
 const reefs=instanceStream('reef',actorCode('reef')),fans=instanceStream('fan',actorCode('fan')),farFans=instanceStream('fanLow',actorCode('fan'));
 const reefTint=[.85,1.14,1.02];
 const facadeCode=actorCode('facade');
 const nearWalls=instanceStream('facade',facadeCode,9),farWalls=instanceStream('facadeLow',facadeCode,9);
 const shadowWalls=instanceStream('facadeLow',facadeCode,9);
 const lamps=instanceStream('ferryLamp',14),farLamps=instanceStream('ferryLampLow',14),shadowLamps=instanceStream('ferryLampLow',14);
 function reserveInstance(stream){
  const i=stream.used;
  if(i===stream.data.length){
   const next=new Float32Array(i*2);next.set(stream.data);stream.data=next;
  }
  stream.used+=stream.stride;
  return i;
 }
 function appendPlant(stream,x,y,z,phase,c,s,scale){
  const i=reserveInstance(stream),v=stream.data;
  v[i]=x;v[i+1]=y;v[i+2]=z;v[i+3]=phase;v[i+4]=c;v[i+5]=s;v[i+6]=scale;
 }
 // Compact only after the shadow pass. Offscreen buildings and kelp can still cast
 // visible shadows, and both passes must retain the same instance order.
 const instanceBox=new Float64Array(6);
 function cullInstances(stream){
  if(!stream.used)return;
  const bounds=stream.bounds??=instanceBounds(stream.mesh);
  const worldBox=stream.code===facadeCode?facadeWorldBox:plantWorldBox;
  const v=stream.data;
  let dest=0;
  for(let i=0;i<stream.used;i+=stream.stride){
   worldBox(instanceBox,bounds,v,i);
   if(!terrainVisible(instanceBox))continue;
   if(dest!==i)for(let k=0;k<stream.stride;k++)v[dest+k]=v[i+k];
   dest+=stream.stride;
  }
  stream.used=dest;
 }
 function drawInstances(stream,actorUniform,slot=stream){
  if(!stream.used)return;
  const mesh=models[slot.mesh];
  gl.bindVertexArray(mesh.vao);
  if(!slot.buffer){
   slot.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,slot.buffer);
   for(const [index,n,offset] of (slot.code===facadeCode?[[5,3,0],[7,3,12],[8,3,24]]:[[5,4,0],[7,3,16]])){
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,n,gl.FLOAT,false,slot.stride*4,offset);
    gl.vertexAttribDivisor(index,1);
   }
  }else gl.bindBuffer(gl.ARRAY_BUFFER,slot.buffer);
  if(slot.capacity<stream.data.byteLength){
   slot.capacity=stream.data.byteLength;
   gl.bufferData(gl.ARRAY_BUFFER,slot.capacity,gl.DYNAMIC_DRAW);
  }
  gl.bufferSubData(gl.ARRAY_BUFFER,0,stream.data,0,stream.used);
  gl.uniform1i(actorUniform,stream.code);
  stats.sceneDraws++;stats.sceneTriangles+=mesh.count/3*(stream.used/stream.stride);
  gl.drawElementsInstanced(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0,stream.used/stream.stride);
  stream.used=0;
 }
 function drawInstanceShadows(actorUniform,cx,cz){
  // The same resident buffers supply both passes. Only nearby rocks can
  // affect the local solar map; never rebuild or upload their vertices here.
  gl.uniform1i(actorUniform,0);
  for(const part of visible){
   if(!part.castShadow||part.box[0]>cx+28||part.box[3]<cx-28||part.box[2]>cz+28||part.box[5]<cz-28)continue;
   gl.bindVertexArray(part.vao);gl.drawArrays(gl.TRIANGLES,0,part.count);
  }
  for(const bed of [lowBed,highBed]){
   const v=bed.data;
   for(let i=0;i<bed.used;i+=7){
    if(Math.abs(v[i]-cx)>28||Math.abs(v[i+2]-cz)>28)continue;
    appendPlant(shadowBed,v[i],v[i+1],v[i+2],v[i+3],v[i+4],v[i+5],v[i+6]);
   }
  }
  drawInstances(shadowBed,actorUniform,lowBed);
  // Only nearby buildings cast shadows. Both LODs share one depth submission.
  for(const walls of [nearWalls,farWalls]){
   const v=walls.data;
   for(let i=0;i<walls.used;i+=walls.stride){
    if(Math.abs(v[i]-cx)>28||Math.abs(v[i+2]-cz)>28)continue;
    const dest=reserveInstance(shadowWalls);
    for(let k=0;k<walls.stride;k++)shadowWalls.data[dest+k]=v[i+k];
   }
  }
  drawInstances(shadowWalls,actorUniform,farWalls);
  for(const stream of [lamps,farLamps])for(let i=0;i<stream.used;i+=7){
   const v=stream.data;if(Math.abs(v[i]-cx)>28||Math.abs(v[i+2]-cz)>28)continue;
   appendPlant(shadowLamps,v[i],v[i+1],v[i+2],v[i+3],v[i+4],v[i+5],v[i+6]);
  }
  drawInstances(shadowLamps,actorUniform,farLamps);
 }
 // The sprat mesh is opaque and omitted from the shadow map. Keep a single
 // growable instance stream per WebGL context, including after restoration.
 const fishStride=13;
 let fishData=new Float32Array(32*fishStride),fishUsed=0,fishBuffer=null,fishCapacity=0;
 function drawShoal(){
  stats.sprats=fishUsed/fishStride;
  if(!fishUsed)return;
  const mesh=models.sprat;
  gl.bindVertexArray(mesh.vao);
  if(!fishBuffer){
   fishBuffer=gl.createBuffer();
   gl.bindBuffer(gl.ARRAY_BUFFER,fishBuffer);
   for(const [index,n,offset] of [[5,4,0],[7,3,4],[8,3,7],[9,3,10]]){
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,n,gl.FLOAT,false,fishStride*4,offset*4);
    gl.vertexAttribDivisor(index,1);
   }
  }else gl.bindBuffer(gl.ARRAY_BUFFER,fishBuffer);
  if(fishCapacity<fishData.byteLength){
   fishCapacity=fishData.byteLength;
   gl.bufferData(gl.ARRAY_BUFFER,fishCapacity,gl.DYNAMIC_DRAW);
  }
  gl.bufferSubData(gl.ARRAY_BUFFER,0,fishData,0,fishUsed);
  gl.uniform1i(uniforms.actor,actorCode('sprat'));
  stats.sceneDraws++;stats.sceneTriangles+=mesh.count/3*stats.sprats;
  gl.drawElementsInstanced(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0,stats.sprats);
  fishUsed=0;
 }
 const defaultTint=[1,1,1],defaultAccent=[.64,1,.87];
 let data=new Float32Array(11*65536),used=0,gpuCapacity=0;
 const transparent=[],colors=new Map(),byDepthDescending=(a,b)=>b.z-a.z;
 function rgba(color){
  if(colors.has(color))return colors.get(color);
  let result=[.5,.5,.5,1];
  if(color.startsWith('#')){
   const hex=color.slice(1),value=hex.length<=4?[...hex].map(v=>v+v).join(''):hex;
   result=[0,2,4,6].map(i=>i<value.length?parseInt(value.slice(i,i+2),16)/255:1);
  }else if(color.startsWith('rgb')){
   const n=color.match(/[\d.]+/g).map(Number);
   result=[n[0]/255,n[1]/255,n[2]/255,n[3]??1];
  }
  if(colors.size>=8192)colors.clear();
  colors.set(color,result);return result;
 }
 // Shared scratch normals: the result of flat() is read straight away by emitVertex and never stored, so a face costs no allocation.
 const upNormal=[0,1,0],flatNormal=[0,0,0];
 function flat(vertices){
  const a=vertices[0],b=vertices[1],c=vertices[2];
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
  const i=y*w-z*v,j=z*u-x*w,k=x*v-y*u;
  const length=Math.sqrt(i*i+j*j+k*k);
  if(length<1e-8)return upNormal;
  const scale=(i*(cam.x-a[0])+j*(cam.y-a[1])+k*(cam.z-a[2])<0?-1:1)/length;
  flatNormal[0]=i*scale;flatNormal[1]=j*scale;flatNormal[2]=k*scale;
  return flatNormal;
 }
 function emitVertex(v,n,c,material){
  data[used++]=v[0];data[used++]=v[1];data[used++]=v[2];
  data[used++]=n[0];data[used++]=n[1];data[used++]=n[2];
  data[used++]=c[0];data[used++]=c[1];data[used++]=c[2];data[used++]=c[3];data[used++]=material;
 }
 // Optional per-vertex colours let terrain blend tones smoothly instead of stepping from face to face. They are rgba
 // arrays, or colour strings when `named` is set (looked up through rgba(), so callers need no temporary mapped array).
 function triangulate(vertices,color,normals,material,colors=null,named=false){
  const count=vertices.length;
  const needed=used+33*(count-2);
  if(needed>data.length){
   const next=new Float32Array(Math.max(needed,data.length*2));next.set(data);data=next;
  }
  const fallback=material===surface.flat?upNormal:normals?null:flat(vertices);
  for(let i=1;i<count-1;i++){
   for(let k=0;k<3;k++){
    const at=k===0?0:k===1?i:i+1;
    const c=colors?.[at]??color;
    emitVertex(vertices[at],normals?.[at]??fallback,named&&colors&&colors[at]!==undefined?rgba(c):c,material);
   }
  }
 }
 return {
  tube(x,y,z,dx,dy,dz,r1,r2,sides,color,kind){
   const pigment=rgba(color);
   if(pigment[3]<.995)return false;
   tubes[sides<=5?0:sides<=9?1:2].add(x,y,z,kind,dx,dy,dz,r1,pigment,[r2,0,0],pigment);
   return true;
  },
  sphere(x,y,z,rx,ry,rz,colors,angle,pixels,kind){
   const a=rgba(colors[0]),b=rgba(colors.at(-1)),m=colors.length===3?rgba(colors[1]):rgba(material(colors,.5));
   if(a[3]<.995||b[3]<.995||m[3]<.995||Math.min(rx,ry,rz)<=0)return false;
   (kind%100===surface.stone?stones:spheres)[pixels<6?0:pixels<21?1:2].add(x,y,z,kind,rx,ry,rz,angle,a,m,b);
   return true;
  },
  stats,gl,
  // Decode-to-GPU step for the loading gate: uploads whatever has been decoded without needing a frame.
  warmMaterials(){if(matAtlas&&stats.matTextures&&preferences.quality!=='fast'&&!economy)matAtlas.update()},
  island(faces,bounds,castShadow=false){
   const box=bounds||terrainBounds(faces);
   if(!terrainVisible(box))return;
   let part=retained.get(faces);
   if(!part){
    const first=used;
    for(const f of faces)triangulate(f.vertices||[f.a,f.b,f.c],rgba(f.color),f.normals??null,f.kind??surface.stone,f.colors??null,true);
    part={vao:gl.createVertexArray(),vbo:gl.createBuffer(),count:(used-first)/11,box,castShadow};
    gl.bindVertexArray(part.vao);gl.bindBuffer(gl.ARRAY_BUFFER,part.vbo);
    part.bytes=(used-first)*4;stats.terrainBytes+=part.bytes;stats.uploads++;
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW,first,used-first);used=first;
    for(const [i,n,start] of [[0,3,0],[1,3,3],[2,4,6],[3,1,10]]){
     gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,44,start*4);
    }
   }
   retained.delete(faces);retained.set(faces,part);visible.push(part);
  },
  facade(x,z,w,h,d,tone,ceramic){
   const low=economy||preferences.quality==='fast'||Math.hypot(x-cam.x,z-cam.z)>36;
   const walls=low?farWalls:nearWalls,i=reserveInstance(walls),v=walls.data;
   v[i]=x;v[i+1]=0;v[i+2]=z;
   v[i+3]=w;v[i+4]=h;v[i+5]=d;
   for(let k=0;k<3;k++)v[i+6+k]=tone[k]*ceramic[k];
  },
  lamp(x,y,z,scale,lit){appendPlant(economy||preferences.quality==='fast'||Math.hypot(x-cam.x,y-cam.y,z-cam.z)>24?farLamps:lamps,x,y,z,lit?1:0,scale,0,scale)},
  reef(x,y,z,phase,c,s,scale){appendPlant(reefs,x,y,z,phase,c,s,scale)},
  fan(x,y,z,phase,c,s,scale){const low=economy||preferences.quality==='fast'||Math.hypot(x-cam.x,y-cam.y,z-cam.z)>17;
   appendPlant(low?farFans:fans,x,y,z,phase,c,s,scale)},
  kelp(x,y,z,phase,c,s,scale,detailed=false){
   const near=detailed&&Math.hypot(x-cam.x,z-cam.z)<=24;
   appendPlant(near?highBed:lowBed,x,y,z,phase,c,s,scale);
  },
  sprat(f,sn,cs){
   if(fishUsed+fishStride>fishData.length){
    const larger=new Float32Array(fishData.length*2);
    larger.set(fishData);fishData=larger;
   }
   const cp=Math.cos(f.pitch),sp=Math.sin(f.pitch),cb=Math.cos(f.bank),sb=Math.sin(f.bank);
   const v=fishData,i=fishUsed,s=f.size;
   v[i]=f.x;v[i+1]=f.y;v[i+2]=f.z;v[i+3]=f.beat;
   v[i+4]=(cs*cb-sn*sp*sb)*s;v[i+5]=cp*sb*s;v[i+6]=(-sn*cb-cs*sp*sb)*s;
   v[i+7]=(-cs*sb-sn*sp*cb)*s;v[i+8]=cp*cb*s;v[i+9]=(sn*sb-cs*sp*cb)*s;
   v[i+10]=sn*cp*s;v[i+11]=sp*s;v[i+12]=cs*cp*s;
   fishUsed+=fishStride;
  },
  actor(kind,origin,basis,motion,tint=defaultTint,accent=defaultAccent,palette=null){
   const item=actorPool[actors.length]??={};
   item.kind=kind;item.origin=origin;item.basis=basis;item.motion=motion;item.tint=tint;item.accent=accent;item.palette=palette;
   actors.push(item);
  },
  face(vertices,color,normals,material,colors=null){
   const c=rgba(color);
   if(c[3]<.995){
    const first=vertices[0],last=vertices.at(-1),center=vertices[1];
    // view depth (toView()[2]) without the temporary array
    const dy=(first[1]+last[1]+center[1])/3-cam.y,z=(((first[0]+last[0]+center[0])/3-cam.x)*yawSin+((first[2]+last[2]+center[2])/3-cam.z)*yawCos)*pitchCos-dy*pitchSin;
    transparent.push({vertices,c,normals,material,z});
   }else triangulate(vertices,c,normals,material,colors??null,true);
  },
  draw(){
   const measured=!!preferences.showFps,started=measured?performance.now():0;
   pollGpu();
   let query=null;
   if(timer&&measured&&pendingTimers.length<4){
    query=gl.createQuery();
    if(query)gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
   }
   const opaqueCount=used/11;
   if(transparent.length>1)transparent.sort(byDepthDescending);
   for(const f of transparent)triangulate(f.vertices,f.c,f.normals,f.material);
   const cinematic=!((economy||preferences.quality==='fast')&&renderScale<.81)&&post.begin(element.width,element.height);this.postActive=cinematic;
   gl.viewport(0,0,element.width,element.height);gl.clearColor(0,0,0,0);
   gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
   gl.useProgram(program);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,reliefTexture);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_3D,mineralTexture);
   if(matAtlas){gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D_ARRAY,matAtlas.texture)}
   gl.activeTexture(gl.TEXTURE0);
   if(data.byteLength>gpuCapacity){
    gpuCapacity=data.byteLength;
    gl.bufferData(gl.ARRAY_BUFFER,gpuCapacity,gl.DYNAMIC_DRAW);
   }
   stats.frameBytes=used*4;
   if(used)gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used);
   gl.uniform3f(uniforms.camera,cam.x,cam.y,cam.z);
   gl.uniform4f(uniforms.axes,yawSin,yawCos,pitchSin,pitchCos);
   gl.uniform2f(uniforms.projection,2*focal/width,2*focal/height);
   gl.uniform1f(uniforms.lampRadius,4.3+training.lamp*1.6);
   gl.uniform3f(uniforms.lure,...(this.lure??[buddy.x,buddy.y+.63,buddy.z+.4]));
   gl.uniform3f(uniforms.hero,p.x,p.y,p.z);gl.uniform2f(uniforms.heading,Math.sin(swimYaw),Math.cos(swimYaw));
   gl.uniform1f(uniforms.clock,preferences.motion?0:time);
   gl.uniform1f(uniforms.detail,preferences.quality==='fast'||economy?0:1);
   // Performance never starts the downloads and never samples the textures; stats.matTextures=false is the A/B switch.
   {const mt=matAtlas&&stats.matTextures&&preferences.quality!=='fast'&&!economy?matAtlas:null;
    gl.uniform1fv(uniforms.matReady,mt?mt.update():matOff);
    stats.matSettled=!mt||mt.done;stats.matFrames=mt&&mt.done?stats.matFrames+1:0;} // the loading gate waits on these
   const arc=(dayPhase()-.25)*TAU;
   gl.uniform2f(uniforms.sunScreen,width*(.5+.34*Math.cos(arc)-.10*Math.sin(viewYaw)),1/height);
   if(cam.y<seaLevel-3)gl.uniform3f(uniforms.skyDirection,-.51,1,-.32);
   else gl.uniform3f(uniforms.skyDirection,Math.cos(arc)*.8,.40+.62*Math.abs(Math.sin(arc)),-.34);
   {const g=updateSectorGrade();gl.uniform4f(uniforms.sectorFog,g.tint[0],g.tint[1],g.tint[2],g.amt);gl.uniform3f(uniforms.sectorLight,g.light[0],g.light[1],g.light[2]);}
   // Tunnel darkness and the abyss below 750 m (abyssShade in suits.js) share one fade: the darker and nearer one wins.
   {const t=typeof tunnelShade==='function'?tunnelShade():null,a=typeof abyssShade==='function'?abyssShade():null,ta=t?t.amount:0,aa=a?a.amount:0;
    gl.uniform2f(uniforms.tunnelDark,Math.max(ta,aa),aa>.001?Math.min(ta>.001?t.range:99,a.range):t?t.range:99);}
   gl.uniform1f(uniforms.daylightLevel,daylight());gl.uniform1f(uniforms.horizon,preferences.range/metersPerUnit);
   gl.uniform4fv(uniforms.fineRegion,fineTerrainRegion);
   {const n=typeof lxResolve==='function'?lxResolve():0;gl.uniform1i(uniforms.pointCount,n);if(n){gl.uniform4fv(uniforms.pointLight,lxPos);gl.uniform4fv(uniforms.pointTint,lxTint);gl.uniform1f(uniforms.lightSweep,(preferences.motion?0:time)*.62)}}
   gl.uniform1i(uniforms.actor,0);
   gl.disable(gl.BLEND);
   shadows.draw(program,uniforms,opaqueCount,vao,actors,models,batches,preferences.quality!=='fast'&&!economy,drawInstanceShadows);
   if(cinematic)post.begin(element.width,element.height);else gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.viewport(0,0,element.width,element.height);
   stats.sceneDraws=2+visible.length;stats.sceneTriangles=used/33;
   if(trialRun)for(const part of visible)stats.sceneTriangles+=part.count/3;
   gl.drawArrays(gl.TRIANGLES,0,opaqueCount);
   for(let i=visible.length-1;i>=0;i--){const part=visible[i];gl.bindVertexArray(part.vao);gl.drawArrays(gl.TRIANGLES,0,part.count)}
   visible.length=0;
   // Bound resident terrain independently of the face count of an island.
   while(retained.size>160||(retained.size>64&&stats.terrainBytes>32*1024*1024)){
    const [key,part]=retained.entries().next().value;
    stats.terrainBytes-=part.bytes;gl.deleteVertexArray(part.vao);gl.deleteBuffer(part.vbo);retained.delete(key);
   }
   for(const batch of batches){gl.uniform1i(uniforms.actor,batch.code);batch.flush()}
   const drawActor=a=>{
    const name=a.kind==='water'&&(economy||preferences.quality==='fast')?'waterFast':a.kind;
    const first=a.kind==='water'?firstOceanIndex(abyssModels[name],a.origin[1]-cam.y):0;
    if(first===abyssModels[name].indices.length)return;
    const model=models[name];
    gl.bindVertexArray(model.vao);
    if(actorCode(a.kind)===15)gl.uniformMatrix4fv(uniforms.palette,false,a.palette||rig.palette);
    gl.uniform1i(uniforms.actor,actorCode(a.kind));
    gl.uniform3fv(uniforms.actorOrigin,a.origin);
    gl.uniformMatrix3fv(uniforms.actorBasis,false,a.basis);
    gl.uniform4fv(uniforms.swimMotion,a.motion);
    gl.uniform3fv(uniforms.actorTint,a.tint);gl.uniform3fv(uniforms.lureTint,a.accent);
    stats.sceneDraws++;stats.sceneTriangles+=(model.count-first)/3;
    gl.drawElements(gl.TRIANGLES,model.count-first,gl.UNSIGNED_SHORT,first*2);
   };
   gl.uniform1f(uniforms.waveClock,preferences.motion?0:time);
   for(const a of actors)if(a.kind!=='water')drawActor(a);
   cullInstances(nearWalls);cullInstances(farWalls);
   if(nearWalls.used||farWalls.used){
    gl.uniform3fv(uniforms.actorTint,defaultTint);
    drawInstances(nearWalls,uniforms.actor);
    drawInstances(farWalls,uniforms.actor);
   }
   cullInstances(reefs);cullInstances(fans);cullInstances(farFans);cullInstances(lowBed);cullInstances(highBed);
   if(reefs.used||fans.used||farFans.used){
    gl.uniform3fv(uniforms.lureTint,defaultAccent);
    if(reefs.used){
     gl.uniform3fv(uniforms.actorTint,reefTint);
     drawInstances(reefs,uniforms.actor);
    }
    gl.uniform3fv(uniforms.actorTint,defaultTint);
    drawInstances(fans,uniforms.actor);drawInstances(farFans,uniforms.actor);
   }
   drawInstances(lowBed,uniforms.actor);drawInstances(highBed,uniforms.actor);
   cullInstances(lamps);cullInstances(farLamps);gl.uniform3fv(uniforms.actorTint,defaultTint);drawInstances(lamps,uniforms.actor);drawInstances(farLamps,uniforms.actor);
   drawShoal();
   // Only the High surface route needs the snapshot. No second world render;
   // no copies on Balanced/Performance or deep in the abyss.
   const refract=cinematic&&preferences.quality==='sharp'&&!economy&&Math.abs(cam.y-seaLevel)<22;
   stats.refraction=post.copyOpaque(refract);
   stats.refractionBytes=post.refractionBytes;
   gl.uniform1f(uniforms.refractionEnabled,stats.refraction?1:0);
   gl.uniform2f(uniforms.refractionTexel,1/element.width,1/element.height);
   gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.depthMask(false);
   for(const a of actors)if(a.kind==='water')drawActor(a);
   gl.uniform1i(uniforms.actor,0);gl.bindVertexArray(vao);actors.length=0;
   gl.drawArrays(gl.TRIANGLES,opaqueCount,used/11-opaqueCount);
   gl.depthMask(true);used=0;transparent.length=0;
   if(cinematic)post.end(Math.max(0,Math.min(1,.5+(seaLevel-cam.y)*.65)),preferences.quality==='fast'||economy?0:preferences.quality==='sharp'?1.0:.68);
   if(query){gl.endQuery(timer.TIME_ELAPSED_EXT);pendingTimers.push(query)}
   if(measured)stats.submitMs=performance.now()-started;
  }
 };
}
function enableRenderer(){
 try{renderer=createRenderer(geometry);}catch(error){console.warn('WebGL renderer unavailable',error);renderer=null;}
 geometry.hidden=!renderer;optics.hidden=!renderer;document.body.dataset.renderer=renderer?'abyss':'canvas';
 // Start the material downloads at page load (not on the first 3D frame) so they are usually done before Start is pressed.
 if(renderer&&typeof textures!=='undefined'&&preferences.quality!=='fast'){const r=renderer;textures.preload(null,8000).then(()=>{
  if(renderer!==r)return;
  r.warmMaterials();
  // One draw behind the boot/title screens: the driver builds its pipelines on the first draw (about 190 ms here), so Start does not stall.
  if(mode==='menu'&&typeof render==='function')try{render()}catch(e){}
 })}
 if(typeof loadGate!=='undefined')loadGate.reset();
 byId('renderPath').textContent=renderer?'Abyss III · v107 · WebGL 2':'Software 3D · WebGL 2 unavailable';
 resize();
}

geometry.addEventListener('webglcontextlost',event=>{
 event.preventDefault();
 renderer=null;geometry.hidden=optics.hidden=true;document.body.dataset.renderer='canvas';
 byId('renderPath').textContent='Canvas fallback · graphics context lost';
 resize();
});
geometry.addEventListener('webglcontextrestored',enableRenderer);

let cameraArm=9.0,pitchSin=.39,pitchCos=Math.sqrt(1-pitchSin*pitchSin),yawSin=0,yawCos=1;
function toView(x,y,z){
 const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z,forward=dx*yawSin+dz*yawCos;
 return [dx*yawCos-dz*yawSin,dy*pitchCos+forward*pitchSin,forward*pitchCos-dy*pitchSin];
}
// Retained meshes have fixed world vertices. Cache their bounds independently
// of GPU residency so even a cold, offscreen chunk needs no upload.
const meshBounds=new WeakMap();
function emptyTerrainBounds(){return [Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]}
function extendTerrainBounds(box,vertices){
 for(const v of vertices)for(let k=0;k<3;k++){
  box[k]=Math.min(box[k],v[k]);box[k+3]=Math.max(box[k+3],v[k]);
 }
}
function terrainBounds(faces){
 let bounds=meshBounds.get(faces);
 if(!bounds){
  bounds=emptyTerrainBounds();
  for(const face of faces)extendTerrainBounds(bounds,face.vertices||[face.a,face.b,face.c]);
  meshBounds.set(faces,bounds);
 }
 return bounds;
}
// Cache local extents once per mesh. The shader adds current displacement
// in world space after rotation and scale, even for fading instances.
function instanceBounds(mesh){
 const vertices=abyssModels[mesh].vertices;
 let rx=0,rz=0,minY=Infinity,maxY=-Infinity;
 for(let i=0;i<vertices.length;i+=12){
  rx=Math.max(rx,Math.abs(vertices[i]));rz=Math.max(rz,Math.abs(vertices[i+2]));
  minY=Math.min(minY,vertices[i+1]);maxY=Math.max(maxY,vertices[i+1]);
 }
 const h2=Math.max(minY*minY,maxY*maxY);
 return {rx,rz,minY,maxY,swayX:h2*(mesh.startsWith('fan')?.028:.11),swayZ:h2*(mesh.startsWith('fan')?.044:.11*.67)};
}
// Actor 5 scales the entire mesh, including projecting ledges and roof trim.
function facadeWorldBox(box,b,v,i){
 const dx=v[i+3]*b.rx,h=v[i+4],dz=v[i+5]*b.rz;
 box[0]=v[i]-dx;box[1]=v[i+1]+h*b.minY;box[2]=v[i+2]-dz;
 box[3]=v[i]+dx;box[4]=v[i+1]+h*b.maxY;box[5]=v[i+2]+dz;
}
function plantWorldBox(box,b,v,i){
 const c=Math.abs(v[i+4]),s=Math.abs(v[i+5]),scale=v[i+6];
 const dx=c*b.rx+s*b.rz+b.swayX,dz=s*b.rx+c*b.rz+b.swayZ;
 box[0]=v[i]-dx;box[1]=v[i+1]+scale*b.minY;box[2]=v[i+2]-dz;
 box[3]=v[i]+dx;box[4]=v[i+1]+scale*b.maxY;box[5]=v[i+2]+dz;
}
const terrainPlanes=new Float64Array(20);
function terrainPlane(i,right,up,depth,offset=0){
 const ahead=up*pitchSin+depth*pitchCos;
 const x=right*yawCos+ahead*yawSin,y=up*pitchCos-depth*pitchSin,z=ahead*yawCos-right*yawSin;
 terrainPlanes[i]=x;terrainPlanes[i+1]=y;terrainPlanes[i+2]=z;
 // Expand by two centimetres to tolerate GPU float rounding at the edges.
 terrainPlanes[i+3]=offset-.02*(Math.abs(x)+Math.abs(y)+Math.abs(z));
}
function updateTerrainFrustum(){
 // Match gl_Position, including the vertical lens shift and infinite far plane.
 terrainPlane(0,0,0,1,.24);
 terrainPlane(4,1,0,width*.5/focal);
 terrainPlane(8,-1,0,width*.5/focal);
 terrainPlane(12,0,1,height*.51/focal);
 terrainPlane(16,0,-1,height*.49/focal);
}
// A camera-centred ocean strip fits inside a cylinder with its outer
// radius and the shader's maximum swell. Reject only whole cylinders
// outside a single clip plane, preserving the original index order.
function firstOceanIndex(mesh,level){
 const swell=swellAmp[0]+swellAmp[1]+swellAmp[2];
 let minRadius=0;
 for(let i=0;i<terrainPlanes.length;i+=4){
  const ny=terrainPlanes[i+1];
  const gap=terrainPlanes[i+3]-ny*level-Math.abs(ny)*swell;
  if(gap<=0)continue;
  const horizontal=Math.hypot(terrainPlanes[i],terrainPlanes[i+2]);
  if(horizontal===0)return mesh.indices.length;
  minRadius=Math.max(minRadius,gap/horizontal);
 }
 const radii=mesh.outerRadii;
 let lo=0,hi=radii.length;
 while(lo<hi){
  const mid=(lo+hi)>>1;
  if(radii[mid]<minRadius)lo=mid+1;else hi=mid;
 }
 return lo*mesh.stripIndices;
}
function terrainVisible(box){
 for(let i=0;i<terrainPlanes.length;i+=4){
  const x=terrainPlanes[i],y=terrainPlanes[i+1],z=terrainPlanes[i+2];
  // Reject only if even the corner furthest inside is outside this plane.
  if(x*(box[x>0?3:0]-cam.x)+y*(box[y>0?4:1]-cam.y)+z*(box[z>0?5:2]-cam.z)<terrainPlanes[i+3])return false;
 }
 return true;
}
function onScreen(x,y,z){
 const [sx,sy,depth]=toView(x,y,z);
 if(depth<.24)return null;
 return [width*.5+sx*focal/depth,height*.49-sy*focal/depth,depth];
}

function polygon(vertices,color,caption=null,normals=null,material=surface.flat,vertexColors=null){
 if(renderer){
  renderer.face(vertices,color,normals,material,vertexColors);
  if(!caption)return;
 }
 if(!renderer&&drawingHero&&cam.y>=seaLevel&&((color[0]==='#'&&color.length===7)||color.startsWith('rgb('))){
  const a=vertices[0],b=vertices[2],x=(a[0]+b[0])*.5,z=(a[2]+b[2])*.5;
  const d=seaLevel+swell(x,z)-(a[1]+b[1])*.5;
  if(d>0){
   const m=.28+.61*Math.min(1,d*1.37),c=packPaint(color);
   color='rgb('+Math.round(approach(c&255,9,m))+','+Math.round(approach(c>>8&255,77,m))+','+Math.round(approach(c>>16&255,113,m))+')';
  }else if(d>-.041)color='#e0ffff';
 }
 if(!drawingHero&&Math.abs(vertices[0][2]-cam.z)<12&&(material===surface.metal||material===surface.flat)&&vertices.length>=3&&Math.abs(vertices[0][0]-vertices[2][0])>1.3){
  const a=vertices[0],b=vertices[2],d=toView((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5);
  if(d[2]>0&&d[2]<10&&Math.abs(d[0])<1.5+Math.abs(a[0]-b[0])*.5&&Math.abs(d[1])<1.2+Math.abs(a[1]-b[1])*.5&&Math.abs(a[2]-b[2])<3&&Math.max(a[1],b[1])>p.y-.35)return;
 }
 if(!renderer&&cam.y>=seaLevel&&!drawingHero&&material!==surface.splash&&material!==surface.wake){
  if(vertices.every(v=>v[1]<seaLevel-.48))return;
  if(material===surface.stone)vertices=vertices.map(v=>v[1]<seaLevel?[v[0],seaLevel,v[2]]:v);
 }
 // Reuse screen coordinates for ordinary triangles and quads. Faces which
 // straddle the near plane still go through the clipping code below.
 const n=vertices.length;
 if(!renderer&&!caption&&(n===3||n===4)){
  const f=pooledFace(n),pts=f.points,range2=(preferences.range/metersPerUnit)**2;
  let inside=false,mask=15,depth=0,behind=0;
  for(let j=0;j<n;j++){
   const v=vertices[j],x=v[0]-cam.x,y=v[1]-cam.y,z=v[2]-cam.z;
   const forward=x*yawSin+z*yawCos,w=forward*pitchCos-y*pitchSin;
   if((v[0]-p.x)**2+(v[2]-p.z)**2<=range2)inside=true;
   if(w<.24){behind++;continue}
   const k=focal/w,u=width*.5+(x*yawCos-z*yawSin)*k,l=height*.49-(y*pitchCos+forward*pitchSin)*k;
   mask&=(u<0?1:u>width?2:0)|(l<0?4:l>height?8:0);
   pts[j][0]=u;pts[j][1]=l;pts[j][2]=1/w;depth+=w;
  }
  if(!inside||behind===n||(!behind&&mask)){poolCursor[n]--;return}
  if(!behind){
   depth/=n;
   if(depth>27&&n===4){
    const a=pts[0],b=pts[1],c=pts[2],d=pts[3];
    if(Math.abs((c[0]-a[0])*(d[1]-b[1])-(c[1]-a[1])*(d[0]-b[0]))<1.6){poolCursor[n]--;return}
   }
   f.color=waterTint(color,depth);f.z=depth;f.hero=drawingHero;
   faces.push(f);return;
  }
  poolCursor[n]--;
 }
 if(material!==surface.water&&vertices.every(v=>(v[0]-p.x)**2+(v[2]-p.z)**2>(preferences.range/metersPerUnit)**2))return;
 const view=vertices.map(([x,y,z])=>toView(x,y,z));
 if(view.every(v=>v[2]<.24))return;
 let clipped=view;
 if(view.some(v=>v[2]<.24)){
  clipped=[];
  for(let i=0;i<view.length;i++){
   const a=view[i],b=view[(i+1)%view.length];
   if(a[2]>=.24)clipped.push(a);
   if((a[2]>=.24)!==(b[2]>=.24)){
    const t=(.24-a[2])/(b[2]-a[2]);
    clipped.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,.24]);
   }
  }
 }
 if(clipped.length<3)return;
 const points=clipped.map(([x,y,z])=>[width/2+x*focal/z,height*.49-y*focal/z,1/z]);
 if(points.every(([x])=>x<0)||points.every(([x])=>x>width)||points.every(([,y])=>y<0)||points.every(([,y])=>y>height))return;
 const depth=view.reduce((sum,v)=>sum+v[2],0)/view.length;
 faces.push({points,color:waterTint(color,depth),hero:drawingHero,caption:clipped===view?caption:null,z:depth});
}
function waterTint(color,depth){
 if(depth<=15||cam.y>=seaLevel||color.length!==7||color[0]!=='#')return color;
 const mix=1-Math.exp(-(depth-15)*.024),rgb=parseInt(color.slice(1),16);
 return 'rgb('+Math.round(approach(rgb>>16,9,mix))+','+Math.round(approach(rgb>>8&255,75,mix))+','+Math.round(approach(rgb&255,116,mix))+')';
}
function attends(x,y,z,r,range=drawDistance){
 const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z,forward=dx*yawSin+dz*yawCos;
 const depth=forward*pitchCos-dy*pitchSin,xx=dx*yawCos-dz*yawSin,yy=dy*pitchCos+forward*pitchSin;
 if(depth<.24-r||depth>Math.min(drawDistance,range)+r)return false;
 const limit=Math.max(.24,depth+r);
 const sx=Math.abs(xx)*focal,sy=yy*focal;
 return sx<=width*.5*limit+r*focal&&sy<=height*.51*limit+r*focal&&sy>=-height*.51*limit-r*focal;
}
function disk(x,y,z,rx,rz,color,n=12){
 const ring=new Array(n);
 for(let i=0;i<n;i++)ring[i]=[x+Math.cos(i*TAU/n)*rx,y,z+Math.sin(i*TAU/n)*rz];
 polygon(ring,color);
}
function solid(x,y,z,rx,rz,ry,colors,n=6,angle=0,waist=1){
 if(z-cam.z>85){
  const right=rx*yawCos,forward=-rx*yawSin;
  polygon([[x-right,y,z-forward],[x-.43*right,y+ry*.78,z-.43*forward],[x,y+ry,z],[x+right,y,z+forward],[x,y-ry,z]],colors[0]);return;
 }
 const ring=new Array(n);
 for(let i=0;i<n;i++){const a=angle+i*TAU/n;ring[i]=[x+Math.cos(a)*rx*waist,y,z+Math.sin(a)*rz*waist]}
 for(let i=0;i<n;i++){
  const a=ring[i],b=ring[(i+1)%n];
  polygon([a,b,[x,y+ry,z]],colors[i%colors.length]);
  polygon([b,a,[x,y-ry,z]],colors[(i+2)%colors.length]);
 }
}
// Turned column. WebGL draws it as up to four instanced frusta (flared foot,
// slightly bellied shaft, chamfered lip) with smooth normals and screen-size
// LOD; translucent paint and the Canvas fallback keep the old prism.
function tower(x,y,z,r,h,colors,n=6,base=1.15,angle=.25){
 if(renderer&&h>0&&r>0&&towerTubes(x,y,z,r,h,colors[0],base))return;
 const bottom=[],top=[];
 for(let i=0;i<n;i++){
  const a=i*TAU/n+angle;
  bottom.push([x+Math.cos(a)*r*base,y,z+Math.sin(a)*r*base]);
  top.push([x+Math.cos(a)*r,y+h,z+Math.sin(a)*r]);
 }
 polygon(top,colors[0],null,null,surface.metal);
 for(let i=0;i<n;i++){
  const ni=(i+1)%n,u=i*TAU/n+angle,v=ni*TAU/n+angle;
  const a=[Math.cos(u),.05,Math.sin(u)],b=[Math.cos(v),.05,Math.sin(v)];
  polygon([bottom[i],bottom[ni],top[ni],top[i]],renderer?colors[0]:colors[i%colors.length],null,[a,b,b,a],surface.metal);
 }
}
function towerTubes(x,y,z,r,h,color,base){
 const d=Math.max(1,Math.hypot(x-cam.x,y+h*.5-cam.y,z-cam.z)),px=Math.max(r*base,h*.3)*focal/d;
 if(px<.3)return true;
 const sides=px<3?5:px<12?8:16,r0=r*base;
 // Thin bands and distant columns: one frustum is enough.
 if(h<r*.5||px<6)return renderer.tube(x,y,z,0,h,0,r0,r,sides,color,surface.metal);
 const foot=Math.min(h*.16,r*.55),lip=Math.min(r*.12,h*.08),mid=y+h*.55;
 const r1=r+(r0-r)*.3,belly=r*(1.03+(base-1)*.08);
 if(!renderer.tube(x,y,z,0,foot,0,r0,r1,sides,color,surface.metal))return false;
 renderer.tube(x,y+foot,z,0,mid-y-foot,0,r1,belly,sides,color,surface.metal);
 renderer.tube(x,mid,z,0,y+h-lip-mid,0,belly,r,sides,color,surface.metal);
 renderer.tube(x,y+h-lip,z,0,lip,0,r,r-lip*.9,sides,color,surface.metal);
 return true;
}
// Stable 0..1 hash for decorative geometry (never feeds generation).
function craggy(a,b){const v=Math.sin(a*127.1+b*311.7+a*b*.013)*43758.5453;return v-Math.floor(v)}
// Eroded rock column: overlapping, offset, knobbly masses (the stone sphere
// batch is lumpy) with a ledge or two near. Radius runs from r*base at the
// foot to r*top at the crown. Returns the crown point.
const cragTop=[0,0,0];
function crag(x,y,z,r,h,colors,seed=0,far=false,base=1.25,top=.6,maxMasses=6){
 const n=far?2:Math.max(3,Math.min(maxMasses,Math.round(h/(r*1.5))+1)),step=h/n;
 let cx=x,cz=z;
 for(let i=0;i<n;i++){
  const t=(i+.5)/n,j=craggy(seed,i),k=craggy(seed+7,i),rr=r*(base+(top-base)*t)*(.88+.24*j);
  const a=seed*.37+i*2.1;
  // Masses drift a little off axis so the outline reads eroded, not stacked.
  if(i){cx+=Math.cos(a)*r*.16*(k-.3);cz+=Math.sin(a)*r*.16*(k-.3)}
  const ry=step*(i?.78:.62)+r*.12;
  mesh(cx,y+(i?step*(i+.5):ry*.55),cz,rr*(.9+.22*k),ry,rr*(1.08-.2*k),colors,a,12,surface.stone);
  // A wide, thin shelf juts out at one or two joints and casts an undercut.
  if(!far&&i>0&&i<n-1&&(i===1||k>.62)){
   const o=a+1.4,lr=rr*.55;
   mesh(cx+Math.cos(o)*rr*.62,y+step*i+step*.08,cz+Math.sin(o)*rr*.62,lr*1.25,Math.min(.22*r+.1,step*.22),lr,colors,o,10,surface.stone);
  }
 }
 cragTop[0]=cx;cragTop[1]=y+h;cragTop[2]=cz;
 return cragTop;
}
const sphereCache=new Map(), tintCache=new Map();
function shade(hex,brightness){
 if(hex.length===9)return hex;
 const step=Math.round(brightness*44);
 const key=hex+step;
 if(tintCache.has(key))return tintCache.get(key);
 const rgb=parseInt(hex.slice(1),16);
 const channels=[rgb>>16,(rgb>>8)&255,rgb&255];
 const value='rgb('+channels.map((c,i)=>Math.min(255,Math.round(c*step/44+[4,7,12][i]))).join(',')+')';
 if(tintCache.size>=8192)tintCache.clear();
 tintCache.set(key,value);
 return value;
}
const paletteCache=new Map();
function material(colors,t){
 if(colors.length===1)return colors[0];
 const index=Math.max(0,Math.min(16,Math.round(t*16)));
 const key=colors.join()+':'+index;
 if(!paletteCache.has(key)){
  const position=index/16*(colors.length-1), lower=Math.floor(position), upper=Math.ceil(position);
  const a=parseInt(colors[lower].slice(1),16),b=parseInt(colors[upper].slice(1),16);
  const hex=[16,8,0].map(shift=>Math.round(approach(a>>shift&255,b>>shift&255,position-lower)).toString(16).padStart(2,'0')).join('');
  if(paletteCache.size>=8192)paletteCache.clear();
  paletteCache.set(key,'#'+hex);
 }
 return paletteCache.get(key);
}
// Seabed style offset (100 * (style + 1)) added to stone meshes while a seabed structure is drawn (ocean.js drawStruct).
let stoneStyle=0;
function mesh(x,y,z,rx,ry,rz,colors,angle=0,detail=14,materialId=surface.skin){
 if(stoneStyle&&materialId===surface.stone)materialId+=stoneStyle;
 const distance=Math.hypot(x-cam.x,y-cam.y,z-cam.z), radius=Math.max(rx,ry,rz);
 if(!attends(x,y,z,radius,radius>.4?110:66))return;
 const pixels=radius*focal/Math.max(1,distance);
 if(pixels<.63)return;
 if(renderer&&renderer.sphere(x,y,z,rx,ry,rz,colors,angle,pixels,materialId))return;
 if(!renderer&&cam.y>=seaLevel&&!drawingHero&&y+radius<seaLevel-.48)return;
 if(!renderer&&((distance>15&&pixels<14)||pixels<3.1)){
  const q=onScreen(x,y,z);if(!q)return;
  const u=Math.max(rx,rz)*focal/q[2],v=ry*focal/q[2];
  faces.push({oval:true,z:q[2],points:q,color:colors[0],u,v});return;
 }
 const sides=!renderer?(pixels<6?4:pixels<14?6:pixels<30?8:12):(!renderer||preferences.quality==='fast')&&distance>14?(pixels<8?4:pixels<24?6:9):pixels<5?5:pixels<12?8:pixels<28?Math.min(13,detail):Math.max(14,detail);
 const bands=pixels<5?3:pixels<12?4:Math.max(5,Math.round(sides*.52));
 const key=sides+':'+bands;
 if(!sphereCache.has(key)){
  const rings=[];
  for(let j=0;j<=bands;j++){
   const phi=j*Math.PI/bands;
   rings.push(Array.from({length:sides},(_,i)=>{
    const a=TAU*i/sides;
    return [Math.sin(phi)*Math.cos(a),Math.cos(phi),Math.sin(phi)*Math.sin(a)];
   }));
  }
  sphereCache.set(key,rings);
 }
 const rings=sphereCache.get(key), ca=Math.cos(angle),sa=Math.sin(angle);
 const surfaceBands=Array.from({length:bands},(_,j)=>material(colors,(j+.5)/bands));
 const world=rings.map(ring=>ring.map(([u,v,w])=>[x+rx*u*ca+rz*w*sa,y+ry*v,z-rx*u*sa+rz*w*ca]));
 const normals=renderer?rings.map(row=>row.map(([u,v,w])=>{
  const nx=u/rx,ny=v/ry,nz=w/rz;
  const length=Math.hypot(nx,ny,nz)||1;
  return [(nx*ca+nz*sa)/length,ny/length,(-nx*sa+nz*ca)/length];
 })):null;

 for(let j=0;j<bands;j++)for(let i=0;i<sides;i++){
  const ni=(i+1)%sides;
  const [u,v,w]=rings[j][i], [u2,v2,w2]=rings[j+1][ni];
  const lx=(u+u2)/rx,ly=(v+v2)/ry,lz=(w+w2)/rz;
  const nx=lx*ca+lz*sa,nz=-lx*sa+lz*ca;
  const face=world[j][i];
  if(nx*(cam.x-face[0])+ly*(cam.y-face[1])+nz*(cam.z-face[2])<=0)continue;
  const light=(nx*-.44+ly*.81+nz*-.39)/Math.hypot(nx,ly,nz);
  const base=surfaceBands[j];
  const vertices=[face,world[j][ni],world[j+1][ni],world[j+1][i]];
  if(normals)polygon(vertices,base,null,[normals[j][i],normals[j][ni],normals[j+1][ni],normals[j+1][i]],materialId);
  else polygon(vertices,shade(base,.67+.38*Math.max(0,light)+.12*Math.max(0,-nx/Math.hypot(nx,ly,nz))));

 }
}
function branch(a,b,r1,r2,color,sides=8,materialId=surface.metal){
 const [x,y,z]=a,[xx,yy,zz]=b,dx=xx-x,dy=yy-y,dz=zz-z;
 const span=Math.hypot(dx,dy,dz),horizontal=Math.hypot(dx,dz);
 if(span<.00001)return;
 if(renderer){
  const px=focal*Math.max(r1,r2)/Math.max(1,Math.hypot(cam.x-x,cam.y-y,cam.z-z)-span);
  if(px<.35)return;
  sides=Math.min(Math.max(sides,px<6?4:px<14?8:12),px<2?4:px<6?6:16);
 }
 if(!attends((x+xx)/2,(y+yy)/2,(z+zz)/2,span*.52+Math.max(r1,r2),63))return;
 if(!renderer)sides=Math.hypot(cam.x-x,cam.y-y,cam.z-z)>16?3:4;
 else if(Math.abs(z-cam.z)+Math.abs(x-cam.x)>40)sides=Math.min(sides,8);
 if(renderer&&renderer.tube(x,y,z,dx,dy,dz,r1,r2,sides,color,materialId))return;
 const side=horizontal?[dz/horizontal,0,-dx/horizontal]:[1,0,0];
 const other=[(dy*side[2]-dz*side[1])/span,(dz*side[0]-dx*side[2])/span,(dx*side[1]-dy*side[0])/span];
 const ring=(point,r)=>Array.from({length:sides},(_,i)=>point.map((value,k)=>value+r*(side[k]*Math.cos(i*TAU/sides)+other[k]*Math.sin(i*TAU/sides))));
 const start=ring(a,r1),end=ring(b,r2);
 const normals=renderer?Array.from({length:sides},(_,i)=>{
  const a=i*TAU/sides, taper=(r1-r2)/Math.max(span,.01),size=Math.hypot(1,taper);
  return side.map((n,k)=>(n*Math.cos(a)+other[k]*Math.sin(a)+[dx,dy,dz][k]/Math.max(span,.01)*taper)/size);
 }):null;
 for(let i=0;i<sides;i++){
  const n=(i+1)%sides,vertices=[start[i],start[n],end[n],end[i]];
  if(normals)polygon(vertices,color,null,[normals[i],normals[n],normals[n],normals[i]],materialId);
  else polygon(vertices,shade(color,.61+.39*(.5+.5*Math.cos(i*TAU/sides))));
 }
 polygon(end,shade(color,.9),null,null,materialId);
}
// Low-frequency erosion field on the unit sphere (about +-11%).
function stoneRelief(x,y,z){
 return .07*Math.sin(2.7*x+1.9*y+.4)*Math.sin(2.3*z-1.6*y+1.1)+.045*Math.sin(4.9*x-3.7*z+2)*Math.cos(4.3*y+.7)
  +.02*Math.sin(9.1*y+7.3*x-3.1*z);
}
function stonePoint(x,y,z){
 const l=Math.hypot(x,y,z)||1,u=x/l,v=y/l,w=z/l,r=1+stoneRelief(u,v,w);
 return [u*r,v*r,w*r];
}
// Instanced unit sphere (actor 7) as one latitude grid per LOD, the same
// layout as primitiveBatch. Attribute 1 carries the local surface normal so
// a shader can shade the knobbly stone variant; today actor 7 derives N
// from the position, which is exact for the round variant.
function sphereBatch(gl,n,lumpy=false){
 const points=[],indices=[],rows=n/2,vao=gl.createVertexArray();
 for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
  const phi=Math.PI*j/rows,a=2*Math.PI*i/n,r=Math.sin(phi);
  const u=r*Math.cos(a),v=Math.cos(phi),w=r*Math.sin(a);
  if(!lumpy)points.push(u,v,w,u,v,w);
  else{
   const P=stonePoint(u,v,w),e=.02;
   // Tangent frame around the vertex; central differences give the normal.
   const t1=Math.abs(v)>.9?[1,0,0]:[-w,0,u],l1=Math.hypot(...t1);t1[0]/=l1;t1[1]/=l1;t1[2]/=l1;
   const t2=[v*t1[2]-w*t1[1],w*t1[0]-u*t1[2],u*t1[1]-v*t1[0]];
   const at=(t,s)=>stonePoint(u+t[0]*s,v+t[1]*s,w+t[2]*s);
   const a1=at(t1,e),b1=at(t1,-e),a2=at(t2,e),b2=at(t2,-e);
   const dx=[a1[0]-b1[0],a1[1]-b1[1],a1[2]-b1[2]],dy=[a2[0]-b2[0],a2[1]-b2[1],a2[2]-b2[2]];
   let N=[dx[1]*dy[2]-dx[2]*dy[1],dx[2]*dy[0]-dx[0]*dy[2],dx[0]*dy[1]-dx[1]*dy[0]];
   if(N[0]*u+N[1]*v+N[2]*w<0)N=N.map(c=>-c);
   const nl=Math.hypot(...N)||1;
   points.push(P[0],P[1],P[2],N[0]/nl,N[1]/nl,N[2]/nl);
  }
  const k=j*n+i,l=j*n+(i+1)%n;
  if(j<rows)indices.push(k,l,k+n,l,l+n,k+n);
 }
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
 gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(const [i,size,offset] of [[5,4,0],[6,4,4],[7,3,8],[8,3,11],[9,3,14]]){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,68,offset*4);gl.vertexAttribDivisor(i,1);
 }
 let data=new Float32Array(17*256),used=0,capacity=0,uploaded=false;
 return {
  code:7,
  add(x,y,z,k,a,b,c,r,top,mid,low){
   if(used===data.length){const next=new Float32Array(used*2);next.set(data);data=next}
   const d=data,o=used;
   d[o]=x;d[o+1]=y;d[o+2]=z;d[o+3]=k;d[o+4]=a;d[o+5]=b;d[o+6]=c;d[o+7]=r;
   d[o+8]=top[0];d[o+9]=top[1];d[o+10]=top[2];d[o+11]=mid[0];d[o+12]=mid[1];d[o+13]=mid[2];d[o+14]=low[0];d[o+15]=low[1];d[o+16]=low[2];
   used+=17;
  },
  flush(keep=false){
   if(!used)return;
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   if(capacity<data.byteLength){capacity=data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,capacity,gl.DYNAMIC_DRAW)}
   if(!uploaded){gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used);uploaded=true;}
   gl.drawElementsInstanced(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0,used/17);if(!keep){used=0;uploaded=false}
  }
 };
}

// Loading gate: held from Start/Continue until the baked materials are decoded, uploaded and drawn once (loop.js keeps the
// simulation frozen while `loadGate.holding`). The overlay is #loadGate in index.html and only shows after 150 ms.
const loadGate=typeof textures!=='undefined'&&textures.loadGate?(()=>{
 const el=id=>typeof document!=='undefined'?document.getElementById(id):null;
 return textures.loadGate({
  now:()=>performance.now(),
  later:(fn,ms)=>setTimeout(fn,ms),
  needed:()=>!!renderer&&!!renderer.warmMaterials&&renderer.stats.matTextures&&preferences.quality!=='fast'&&!economy,
  status(){
   const prog=textures.progress(),st=renderer.stats;
   renderer.warmMaterials();
   const frames=Math.min(3,st.matFrames);
   const ready=prog.settled>=prog.total&&st.matSettled&&frames>=3;
   return {ready,progress:.6*prog.settled/prog.total+(st.matSettled?.25:0)+.15*frames/3};
  },
  show(on){
   const box=el('loadGate');if(!box)return;
   box.hidden=!on;box.setAttribute('aria-busy',String(on));
   const text=el('loadText');if(on&&text)uiText(text,'Loading the sea…');
  },
  progress(f){const bar=el('loadBar');if(bar)bar.style.width=Math.round(f*100)+'%'},
  release(){if(typeof keys!=='undefined')keys.clear()},
 });
})():undefined;
