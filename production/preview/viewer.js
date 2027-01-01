import {setupStage} from './stage.js';
import {spiritSurface} from './spirit.js';
// Minimal viewer for this model's ordinary, unmasked ArtMeshes.
import {loadArms,armPainter} from './armature.js';
import {createCast} from './ensemble.js';
import {createPlayer} from './animation.js';
const canvas=document.querySelector('canvas'),status=document.querySelector('#status');
// These coordinates locate the eyes in the neutral PSD, before Cubism deformers act.
// Interpolate a moving lid over the iris between the native open and closed keyforms.
const vertex=`
attribute vec2 pos,uv,rest;
uniform vec2 scale,center;
varying vec2 st,art;
void main(){
  gl_Position=vec4((pos-center)*scale,0.,1.);
  st=vec2(uv.x,1.-uv.y);art=rest;
}`;
// Signed distance from the near fold of the right cuff in projected
// model units (+Y down). The lining, reaching hand and kitten share it.
const cuffShader=`
float cuffEdge(vec2 p){
  float side=smoothstep(85.,185.,-p.x);
  return p.y+.0019*min(10201.,p.x*p.x)+2.2*sin(.073*p.x)-18.*side;
}`;
const fragment=`
precision highp float;
${cuffShader}
varying vec2 st,art;
uniform sampler2D atlas;
uniform float opacity,part,contactLine;
uniform vec4 sleeveLip,summon,haunches;
uniform vec2 gaze;
uniform vec4 expression; // lash drop, inner slope, shadow, smiling arc
uniform vec4 emotion; // sulky, shy, bright, teary
uniform mat2 delta;
uniform float phase;

uniform mat3 normalMap,splitMap;
// Move only the lash band, leaving the lower rim and eye corners registered.
vec2 upperLash(vec2 xy,vec2 center,bool stacked){
  vec2 q=xy-center;
  float x=clamp(q.x/46.,-1.,1.);
  bool left=center.x<666.;
  float rim=stacked?-14.+9.*x*x:-30.+18.*x*x+(left?-1.:7.)*x;
  float d=q.y-rim;
  float v=smoothstep(-24.,-5.,d)*(1.-smoothstep(5.,stacked?16.:30.,d));
  float shift=expression.x+expression.y*(left?x:-x);
  // Flatten the high arch towards a nearly level lash in the sulky portrait.
  shift+=emotion.x*(5.-16.*x*x-(left?-1.:7.)*x);
  xy.y-=shift*(stacked?.45:1.)*v*(1.-smoothstep(29.,50.,abs(q.x)));
  return xy;
}
vec4 shadeIris(vec4 c,vec2 q,float stacked){
  float color=smoothstep(.14,.32,c.r-c.g);
  float above=1.-smoothstep(-3.,10.,q.y);
  float glint=smoothstep(.69,.87,c.g)*(1.-smoothstep(19.,23.,length(q)));
  vec3 shaded=mix(vec3(.99,.31,.36),vec3(.32,.07,.09),above);
  c.rgb=mix(c.rgb,shaded,max(0.,expression.z-emotion.x)*max(color,glint));
  // The 3183 eyes have a hard horizontal division, no pupil or white
  // catchlight, and a narrow dark outline. Do not stain the sclera.
  vec2 v=q/mix(vec2(25.,26.),vec2(32.,18.),stacked);
  float disk=1.-smoothstep(.89,1.04,length(v));
  vec3 red=mix(vec3(.49,.105,.132),vec3(.985,.294,.345),smoothstep(.04,.12,v.y));
  float inner=art.x<666.?v.x:-v.x;
  float lid=v.y+.49-.13*inner-.055*v.x*v.x;
  float inside=smoothstep(-.03,.05,lid);
  float edge=smoothstep(.88,.99,length(v))*(1.-smoothstep(.26,1.,v.y));
  vec3 ink=vec3(.185,.057,.074);
  vec3 iris=mix(red,ink,edge);
  float outline=smoothstep(-.32,-.18,lid)*(1.-inside);
  float width=1.-smoothstep(1.04,1.72-.49*stacked,abs(v.x));
  // For the stacked eyes use their painted boundaries, not a second
  // ellipse. Both irises are clipped differently by the fringe and lashes.
  float splitFill=max(smoothstep(.135,.29,c.r-c.g),glint*disk);
  float fill=mix(disk,splitFill,stacked);
  c.rgb=mix(c.rgb,mix(iris,red,stacked),emotion.x*fill*inside);
  c.rgb=mix(c.rgb,ink,emotion.x*outline*width);
  float bright=emotion.z+.36*emotion.y;
  float halo=exp(-dot(v-vec2(0.,.48),v-vec2(0.,.48))*3.6);
  c.rgb+=vec3(.12,.085,.037)*halo*bright*disk;
  vec2 spot=v-vec2(-.24,.48);
  float pin=1.-smoothstep(.04,.13,length(spot));
  c.rgb=mix(c.rgb,vec3(1.,.96,.89),pin*bright);
  float water=smoothstep(.51,.86,v.y)*(1.-smoothstep(.86,1.,v.y));
  c.rgb=mix(c.rgb,vec3(1.,.87,.8),.85*emotion.w*water*disk);
  return c;
}
vec2 track(vec2 xy,vec2 center,bool stacked){
  xy=upperLash(xy,center,stacked);
  vec2 q=xy-center;
  float field=1.-smoothstep(23.,43.,abs(q.x));
  field*=stacked?smoothstep(-13.,-4.,q.y)*(1.-smoothstep(10.,19.,q.y)):
    smoothstep(-30.,-15.,q.y)*(1.-smoothstep(15.,30.,q.y));
  vec2 look=gaze*(1.+.62*emotion.y);
  return xy-look*(stacked?vec2(3.2,-1.2):vec2(4.5,-2.25))*field;
}
float band(float y,float a,float b,float c,float d){
  return mix(c,d,clamp((y-a)/(b-a),0.,1.));
}
// Keep the upper lash anchored. Lift the original iris as a second lash opens beneath it.
// Coordinates refer to source pixels in the neutral PSD, independent of the atlas packing.
vec4 lashCoverage(vec4 color,vec4 base){
  // The upper edge of each cutout is surrounded by transparent atlas padding.
  // Fill newly exposed skin, retaining the original antialiased silhouette.
  if(expression.x==0.&&expression.y==0.)return color;
  color.rgb=mix(vec3(1.,.969,.965),color.rgb,color.a);
  color.a=max(color.a,base.a);
  return color;
}
vec4 changingEye(){
  if(phase<=0.){
    vec2 rest=track(art,vec2(581.,461.),false);
    return lashCoverage(texture2D(atlas,(normalMap*vec3(rest,1.)).xy),texture2D(atlas,st));
  }
  float lift=smoothstep(0.,.80,phase);
  float openEye=smoothstep(.13,.94,phase);
  float x=art.x,y=art.y;
  float area=smoothstep(527.,540.,x)*(1.-smoothstep(607.,630.,x));
  float rim=mix(493.,467.,lift);
  float start=mix(494.,473.,lift);
  float end=mix(498.,529.,openEye);
  float lash=mix(438.,432.,lift);
  float a=y,b=y;
  if(y>=419.&&y<lash){
    a=band(y,419.,lash,419.,438.);
    b=band(y,419.,lash,419.,432.);
  }else if(y>=lash&&y<rim){
    a=band(y,lash,rim,438.,493.);
    b=band(y,lash,rim,432.,467.);
  }else if(y>=rim&&y<start){
    a=band(y,rim,start,493.,494.);
    b=band(y,rim,start,467.,473.);
  }else if(y>=start&&y<end){
    a=band(y,start,end,494.,498.);
    b=band(y,start,end,473.,529.);
  }else if(y>=end&&y<540.){
    a=band(y,end,540.,498.,540.);
    b=529.+(y-end)/(1.+(y-end)*(1./11.-1./(540.-end)));
  }
  float wing=(1.-smoothstep(533.,552.,x))*smoothstep(421.,443.,y)*(1.-smoothstep(457.,474.,y));
  float expand=smoothstep(537.,553.,x)*(1.-smoothstep(604.,623.,x))
    *smoothstep(424.,lash,y)*(1.-smoothstep(rim-6.,rim+1.,y));
  float dx=(3.8-(x-578.)*.23)*expand;
  vec2 single=track(vec2(x+(dx-2.*wing)*lift,mix(y,a,area)+5.*lift*wing*(1.-area)),vec2(581.,461.),false);
  float edge=smoothstep(447.,494.,y)*(1.-smoothstep(543.,575.,x));
  vec2 twin=vec2(x-(dx-2.*wing)*(1.-lift)+.27*edge*(b-y)*area,mix(y,b,area)-5.*(1.-lift)*wing*(1.-area));
  bool upper=twin.y<471.;
  vec2 splitLocal=twin-(upper?vec2(581.,445.):vec2(577.,490.));
  twin=track(twin,upper?vec2(581.,445.):vec2(577.,490.),true);
  vec4 c=texture2D(atlas,(splitMap*vec3(twin,1.)).xy);
  // Two warm catchlights move with the iris. The top one peaks briefly as the slit opens.
  vec2 q=twin-(upper?vec2(585.,438.):vec2(581.,489.));
  float peak=smoothstep(.28,.68,phase)*(1.-smoothstep(.68,1.,phase));
  float shine=upper?1.:.68*openEye;
  float halo=exp(-dot(q,q)/(upper?75.:25.));
  vec2 s=q/(upper?vec2(4.2,3.1):vec2(2.9,2.1));
  float spot=1.-smoothstep(.57,1.18,length(s));
  float fleck=1.-smoothstep(.7,1.7,length(q-vec2(upper?-6.:4.,1.2)));
  c.rgb+=vec3(.36,.085,.048)*halo*shine*(.55+peak);
  c.rgb=mix(c.rgb,vec3(1.,.964,.91),clamp((spot+.68*fleck)*shine*(.92+peak*.24),0.,1.));
  c=shadeIris(c,splitLocal,1.);
  if(phase>=1.)return lashCoverage(c,texture2D(atlas,(splitMap*vec3(art,1.)).xy));
  vec4 orig=texture2D(atlas,(normalMap*vec3(single,1.)).xy);
  orig=shadeIris(orig,vec2(x,a)-vec2(581.,461.),0.);
  float lower=smoothstep(rim-1.,start+1.,y);
  vec4 base=texture2D(atlas,(normalMap*vec3(art,1.)).xy);
  // The atlas has transparent padding around each cutout. Preserve the fixed silhouette.
  vec3 corner=texture2D(atlas,(splitMap*vec3(art,1.)).xy).rgb;
  c.rgb=mix(mix(corner,base.rgb,smoothstep(458.,478.,y)),c.rgb,smoothstep(.55,.95,c.a));
  orig.rgb=mix(base.rgb,orig.rgb,smoothstep(.55,.95,orig.a));
  float blend=mix(smoothstep(.22,.36,phase),smoothstep(.075,.30,phase),lower);
  return vec4(mix(orig.rgb,c.rgb,blend),base.a);
}
// The spindle sits under the index finger. Its shoulders and red inlay
// echo the diamonds of the full scythe. Coordinates are in portrait units.
vec4 spindle(vec2 p,float turn){
  float speed=4.*turn*(1.-turn);
  float r=length(p),y=abs(p.y),x=abs(p.x);
  float metal=1.-smoothstep(0.,1.4,max(x-4.2,y-91.));
  float cusp=abs(y-89.);
  float facet=x+.47*cusp;
  float tip=1.-smoothstep(12.,13.5,facet);
  float mount=1.-smoothstep(7.,9.,x+abs(y-59.)*.77);
  float silver=1.-smoothstep(.1,1.8,abs(x-2.3));
  vec3 color=mix(vec3(.075,.036,.072),vec3(.68,.46,.51),silver*.8);
  color=mix(color,vec3(.17,.09,.12),max(mount,tip));
  color=mix(color,mix(vec3(.70,.0,.08),vec3(1.,.23,.28),step(0.,p.x)),1.-smoothstep(8.,9.,facet));
  color=mix(color,vec3(1.,.84,.70),1.-smoothstep(.1,1.8,abs(facet-9.)));
  color=mix(color,vec3(1.,.57,.50),mount*step(1.,p.x));
  float coverage=max(max(metal,mount),tip);
  float arc=mod(atan(p.x,p.y)+6.2831853,3.14159265);
  float tail=(1.-smoothstep(0.,2.75,arc))*speed;
  float trail=abs(r-90.+arc*4.);
  float gleam=(1.-smoothstep(.2,3.8,trail))*tail;
  float wake=exp(-trail*.165)*tail;
  float star=abs(p.x)*abs(y-89.);
  float spark=(1.-smoothstep(1.,26.,star))*(1.-smoothstep(8.,29.,length(vec2(p.x,cusp))));
  float light=exp(-length(vec2(x,cusp))*.068);
  vec3 halo=mix(vec3(.86,.02,.15),vec3(1.,.64,.57),gleam);
  color=mix(halo,color,coverage);
  color=mix(color,vec3(1.,.98,.89),min(1.,spark+.29*light));
  return vec4(color,max(coverage,min(1.,wake*.71+gleam+light*.72+spark)));
}
// Two brush strokes follow the wrist snap. The bright edges break into
// sparks on the outside of the turn, leaving a clear centre for the hand.
vec4 snap(vec2 p,float t){
  float radius=length(p),angle=atan(p.y,p.x);
  float a=mod(angle-6.8*t+14.6,3.14159265);
  float tail=1.-smoothstep(.08,2.9,a);
  float d=radius-(86.+205.*t-22.*a+13.*sin(angle*3.-4.*t));
  float w=tail*(.58+.42*sin(a*2.4));
  float ink=1.-smoothstep(0.,2.5,abs(d+6.)-19.*w);
  float fire=1.-smoothstep(0.,2.,abs(d-3.)-9.*w);
  float thread=1.-smoothstep(.1,2.,abs(d-32.-7.*sin(angle*4.+t*6.)));
  float hot=1.-smoothstep(0.,2.8,abs(d-5.));
  vec3 color=mix(vec3(.17,.025,.075),vec3(1.,.09,.23),fire);
  color=mix(color,vec3(1.,.89,.69),max(thread,hot));
  float alpha=max(.95*ink,max(fire,thread*.85));
  return vec4(color,max(alpha,.43*exp(-.064*abs(d)))*tail);
}
// A curved wave runs along the cutting edge in the blade's own frame.
// Fragments use fixed angular sectors so the same pieces travel outwards
// from frame to frame, including when the player is seeking or paused.
vec4 wake(vec2 pixel,float growth,float t){
  vec2 p=(pixel-vec2(612.,1458.))*vec2(1.,-1.);
  float a=atan(p.y,p.x),r=length(p);
  float sweep=.51+1.89*smoothstep(.30,1.,growth)+.24*smoothstep(.87,.99,t);
  float behind=sweep-a;
  float edge=smoothstep(.48,.88,a)*(1.-smoothstep(2.17,2.43,a));
  float fade=smoothstep(-.15,.03,behind)*(1.-smoothstep(.18,1.52,behind))*edge;
  float radius=1450.-306.*(1.-smoothstep(.70,1.39,a));
  // A second, thinner edge peels away inside the blade. It stays
  // behind the portrait, even as the outer edge leaves a narrow screen.
  float inner=r-(radius-185.-145.*smoothstep(.76,1.46,a)-138.*behind);
  float h=r-radius-63.-100.*behind;
  float d=h-14.*sin(a*9.+8.*t)-9.*cos(a*25.+t*33.);
  float power=smoothstep(-.13,.09,behind)*(1.-smoothstep(.15,1.,behind));
  float fill=1.-smoothstep(-2.,3.,abs(d)-36.*power);
  float black=1.-smoothstep(0.,3.,abs(h+27.)-61.*power);
  float fine=1.-smoothstep(1.,4.7,abs(h-74.-18.*sin(9.*a+t*22.)));
  float crest=1.-smoothstep(1.,7.,abs(d-18.*power));
  vec3 color=mix(vec3(.13,.012,.057),vec3(.95,.044,.155),fill);
  color=mix(color,vec3(1.,.79,.54),max(fine,crest));
  float alpha=max(max(black*.93,fill),max(fine,crest))*fade;
  float glow=exp(-abs(h)*.013)*fade*.59;
  color=mix(vec3(1.,.084,.16),color,min(1.,alpha*2.));
  alpha=max(glow,alpha);
  float echo=abs(inner-13.*sin(7.*a-21.*t));
  float streak=1.-smoothstep(.0,4.,echo-13.*power);
  float filament=1.-smoothstep(.3,3.8,abs(inner+41.+29.*cos(a*7.+10.*t)));
  float innerWave=fade*max(.70*exp(-echo*.023),max(streak,filament));
  float gleamEdge=max(filament,1.-smoothstep(0.,5.,echo));
  color=mix(color,mix(vec3(.96,.018,.13),vec3(1.,.83,.65),gleamEdge),min(1.,innerWave/(alpha+.001)));
  alpha=max(alpha,innerWave);
  for(int i=0;i<4;i++){
    float n=float(i);
    float stepAngle=34.+7.*n;
    float sector=(a+.15*n+.49*t)*stepAngle;
    float k=fract(sin(floor(sector)*31.7+n*3.67)*857.13);
    float scatter=i==0?(r-radius)-(k*152.+110.*behind):
      inner+(k-.45)*246.+(n-2.)*102.;
    float s=(fract(sector)-.5)*1400./stepAngle;
    vec2 v=vec2(s,scatter);
    float size=(.36+k)*(.6+.4*power);
    float gap=abs(v.x-.26*v.y)+abs(v.y)*.42;
    float chip=(1.-smoothstep(-.5,1.8,gap-(12.-n*1.65)*size))*fade;
    float star=(1.-smoothstep(.0,18.,abs(s*scatter)))*(1.-smoothstep(2.,18.,length(v)))*step(.72,k)*fade;
    vec3 ink=mix(vec3(.10,.025,.067),vec3(1.,.09,.22),step(.4,k));
    color=mix(color,ink,chip);
    color=mix(color,vec3(1.,.91,.72),star);
    alpha=max(alpha,max(chip,star));
  }
  // The first ribbon climbs straight out of the grip and breaks at
  // the socket. Only then can the energy run along the crescent.
  float release=smoothstep(.285,.43,growth);
  alpha*=release;
  vec2 g=pixel-vec2(1095.,1168.);
  vec2 up=vec2(.65714,-.75377);
  float along=dot(g,up),side=dot(g,vec2(-up.y,up.x));
  float tip=45.+633.*smoothstep(.591,.741,t);
  float segment=smoothstep(-5.,30.,along)*(1.-smoothstep(tip-44.,tip+27.,along));
  float winding=.014*along-31.*t;
  float wide=18.+57.*smoothstep(0.,380.,along);
  float strand=abs(side-wide*sin(winding));
  float ribbon=1.-smoothstep(.0,3.,strand-(10.+8.*cos(winding)));
  float vein=1.-smoothstep(.4,3.7,abs(side+wide*.81*sin(winding+.62)));
  float haze=exp(-abs(side)*.026)*.74;
  float powerUp=segment*(1.-smoothstep(.30,.59,growth));
  float head=length(vec2(side,(along-tip)*.95));
  float flash=exp(-head*.012)*(1.-smoothstep(.32,.51,growth));
  float rays=(1.-smoothstep(2.,153.,abs(side)*abs(along-tip)))*(1.-smoothstep(35.,148.,head))*
    (1.-smoothstep(.31,.50,growth));
  float gleam=max(flash,rays);
  float energy=max(powerUp*max(haze,max(ribbon,vein)),gleam);
  float core=max(max(vein,1.-smoothstep(.4,4.,strand)),max(rays,flash*1.3));
  vec3 ruby=mix(vec3(.93,.008,.127),vec3(1.,.88,.64),min(1.,core));
  return vec4(mix(color,ruby,min(1.,energy/(alpha+.001))),max(alpha,energy));
}
void main(){
  if(part== -11.||part== -12.||part== -13.){
    vec4 effect;
    if(part== -11.)effect=spindle((st-.5)*302.,summon.x);
    else if(part== -12.)effect=snap((st-.5)*716.,summon.x);
    else effect=wake(st*vec2(2380.,1850.)-vec2(300.,470.),summon.x,summon.y);
    float alpha=effect.a*opacity;
    gl_FragColor=vec4(effect.rgb*alpha,alpha);
    return;
  }
  if(part== -8.){
    // The index leaves a fine scarlet line. The four diamond marks echo
    // the inlay on the blade and light up only after the fingertip passes.
    vec2 p=(st-.5)*3.2;
    float f=summon.x,arc=6.2831853*f;
    float r=length(p),a=mod(atan(p.y,p.x)+7.8539816,6.2831853);
    float swept=1.-smoothstep(arc,arc+.042,a);
    float ink=abs(r-1.);
    float ticks=abs(fract(a*3.8197186+.5)-.5);
    float dash=max(abs(r-1.09)-.045,ticks-.034);
    float line=min(ink,min(abs(r-.858)+.003,dash+.011));
    float gem=abs(r-.916)*.58+abs(sin(a*2.))*.48;
    line=min(line,abs(gem-.071));
    float star=abs(sin(a*2.))*.54+abs(r-1.)*.38;
    float point=length(p-vec2(sin(arc),-cos(arc)));
    float gleam=max((1.-smoothstep(.012,.062,star))*swept,1.-smoothstep(.018,.09,point));
    float rune=abs(abs(p.x)+.53*abs(p.y)-.21);
    float close=smoothstep(.63,.98,f);
    float facets=(1.-smoothstep(.0,.026,min(rune,abs(p.x)*.9+max(0.,abs(p.y)-.39))))*close;
    float core=max(facets,(1.-smoothstep(.011,.031,line))*swept);
    gleam=max(gleam,close*(1.-smoothstep(.0,.23,abs(p.x)+.6*abs(p.y))));
    float fog=max(exp(-ink*13.)*swept,exp(-point*10.));
    float alpha=clamp(.60*fog+core+.93*gleam,0.,1.)*opacity;
    vec3 color=mix(vec3(.82,.025,.16),vec3(1.,.41,.52),core);
    color=mix(color,vec3(1.,.93,.77),max(gleam,.91*core*(1.-smoothstep(.0,.011,line))));
    gl_FragColor=vec4(color*alpha,alpha);
    return;
  }
  if(part== -10.){
    // The same travelling edge that reveals the blade starts at the fist.
    vec4 pole=texture2D(atlas,st);
    float v=(st.y-summon.x)/summon.y;
    float end=min(v,1.-v)*summon.z;
    float flare=(1.-smoothstep(2.,48.,end))*(1.-smoothstep(.58,1.,summon.w));
    vec3 tint=mix(vec3(1.,.04,.18),vec3(1.,.91,.7),smoothstep(.6,.98,flare));
    gl_FragColor=vec4(mix(pole.rgb,tint,flare)*pole.a,pole.a);
    return;
  }
  if(part== -9.){
    // Draw out the metal from the socket to the tip, keeping every
    // revealed texel rigidly on the same handle throughout the pull.
    float dist=length((art-summon.xy)*summon.z);
    float rim=148.+summon.w*1480.-dist;
    vec4 blade=texture2D(atlas,st);
    float light=1.-smoothstep(0.,145.,rim);
    vec3 col=mix(blade.rgb,vec3(1.,.055,.19),light);
    col=mix(col,vec3(1.,.91,.74),1.-smoothstep(.0,21.,rim));
    float alpha=blade.a*smoothstep(-2.,4.,rim)*opacity;
    gl_FragColor=vec4(col*alpha,alpha);
    return;
  }
  if(part== -7.){
    if(st.y>contactLine||texture2D(atlas,st).a<.35)discard;
    gl_FragColor=vec4(0.);
    return;
  }
  if(part== -6.){
    vec2 offset=(art-sleeveLip.xy)*sleeveLip.z;
    float edge=cuffEdge(vec2(offset.x,-offset.y))-sleeveLip.w;
    if(edge>0.)discard;
    // The narrow tip turns up behind the haunches as they clear the
    // cuff. Keep the whole paw above it, including the lower contour.
    vec2 sampleAt=st;
    if(haunches.w>0.){
      vec2 local=st*4096.-haunches.xy;
      float root=346.-18.*smoothstep(109.,149.,local.x);
      sampleAt.y+=.34*pow(max(local.y-root,0.),2.)/4096.;
      if(sampleAt.y*4096.>haunches.y+haunches.w-2.)discard;
    }
    vec4 prop=texture2D(atlas,sampleAt);
    if(prop.a<.025)discard;
    prop.rgb*=1.-.25*smoothstep(-10.,0.,edge);
    gl_FragColor=vec4(prop.rgb*prop.a,prop.a)*opacity;
    return;
  }
  if(part<0.){
    vec4 cloth=texture2D(atlas,st);
    bool mantle=part== -2.;
    float dist=abs(art.x-664.);
    float hem=mantle?1485.-.38*max(0.,dist-42.):1040.+23.*smoothstep(145.,218.,dist);
    if(part== -3.){
      float fade=1.-smoothstep(1018.,1082.,art.y);
      gl_FragColor=vec4(cloth.rgb*cloth.a,cloth.a)*fade;
      return;
    }
    if(cloth.a<.42||art.y>hem||art.y<760.)discard;
    gl_FragColor=vec4(0.);
    return;
  }
  if(part==7.||part==8.){
    // The PSD brow rectangles also contain strands of hair. Pin all four
    // borders to the base and move only the thin band of ink in the centre.
    bool left=part==7.;
    float dx=art.x-(left?573.:764.);
    float slope=clamp(.013*expression.y+.044*emotion.x,-.11,.12);
    float y0=left?365.:375.,y1=left?393.:410.;
    float arc=left?378.-.12*dx+.0038*dx*dx:390.+.11*dx+.004*dx*dx;
    float outer=left?smoothstep(545.,552.,art.x)*(1.-smoothstep(579.,588.,art.x)):
      smoothstep(733.,742.,art.x)*(1.-smoothstep(800.,809.,art.x));
    float dest=arc+(left?1.:-1.)*slope*dx*outer;
    float y=art.y;
    if(y>y0&&y<y1&&outer>0.){
      if(y<dest-2.)y=band(y,y0,dest-2.,y0,arc-2.);
      else if(y>dest+2.)y=band(y,dest+2.,y1,arc+2.,y1);
      else y+=arc-dest;
    }
    vec4 brow=texture2D(atlas,st+delta*vec2(0.,y-art.y));
    gl_FragColor=vec4(brow.rgb*brow.a,brow.a)*opacity;
    return;
  }
  if(part==1.||part==3.){
    vec4 eye=changingEye();
    if(phase<=0.)eye=shadeIris(eye,art-vec2(581.,461.),0.);
    gl_FragColor=vec4(eye.rgb*eye.a,eye.a);
    return;
  }
  vec2 coord=st;
  float alpha=opacity;
  if(part>0.){
    bool lid=part>3.5;
    float kind=lid?part-3.:part;
    bool fixedEye=kind>1.5&&kind<2.5;
    bool stack=kind>2.5;
    bool upper=stack&&art.y<470.;
    vec2 iris=fixedEye?vec2(753.,470.):stack?(upper?vec2(581.,445.):vec2(577.,490.)):vec2(581.,461.);
    vec2 q=art-iris;
    if(!lid){
      coord+=delta*(track(art,iris,false)-art);
    }else if(opacity<.999){
      float x=clamp(q.x/(stack?43.:48.),-1.,1.);
      float top=stack?(upper?428.:480.)+x*x*9.:
         (fixedEye?441.+x*7.:427.-x*1.)+x*x*18.;
      float closeY=stack?(upper?453.:504.)-x*x*9.:
         (fixedEye?485.+x*2.:480.+x*2.)-x*x*10.;
      float line=mix(top,closeY,opacity);
      float sweep=smoothstep(.01,.14,opacity);
      float atRest=smoothstep(.70,.83,opacity);
      float area=1.-smoothstep(33.,49.,abs(q.x));
      // Keep the painted lower rim and lashes in place until the lids meet.
      // A rising rectangular skin mask would slice across the iris on a held expression.
      float bottom=stack?(upper?476.:537.):(fixedEye?520.:514.);
      float lower=mix(bottom,closeY-3.,smoothstep(.51,.85,opacity));
      float limit=1.-smoothstep(line+2.,line+4.5,art.y);
      float underneath=smoothstep(lower-5.,lower+1.,art.y);
      // The closed drawing supplies skin and lashes. Only the mobile rim changes UVs.
      float shift=(closeY-line)*smoothstep(line-(stack?14.:23.),line-2.,art.y)*area;
      float skin=max(0.,closeY+6.-art.y)*area;
      coord+=delta*vec2(0.,mix(shift,skin,underneath)*(1.-atRest));
      float border=smoothstep(43.,58.,abs(q.x));
      float sides=mix(max(limit,underneath),1.,border);
      alpha=sweep*mix(sides,1.,atRest);
    }
    if(lid){
      // The cat pose lifts the centre of the closed lash, unlike the sleeping arc.
      // Ease into the bend only as the lids finish closing.
      float smile=expression.w*smoothstep(.69,.995,opacity);
      float u=(q.x-(fixedEye?10.:-5.))/(stack?41.:50.);
      float arch=clamp(1.-u*u,0.,1.);
      float tip=smoothstep(.64,1.,abs(u))*(1.-smoothstep(1.,1.26,abs(u)));
      float bandY=stack?smoothstep(-17.,-5.,q.y)*(1.-smoothstep(11.,22.,q.y)):
        smoothstep(-39.,-11.,q.y)*(1.-smoothstep(15.,51.,q.y));
      // Sample skin below the curved lash without leaving the closed-lid cutout.
      float lift=bandY*((stack?14.:25.)*arch-(stack?4.:6.)*tip);
      coord+=delta*vec2(0.,smile*(stack?lift:min(lift,max(0.,29.-q.y))));
      // Feather the painted skin into the original fringe without fading the lash itself.
      float edgeL=fixedEye?704.:511.,edgeR=fixedEye?835.:649.;
      float sides=smoothstep(edgeL,edgeL+16.,art.x)*(1.-smoothstep(edgeR-16.,edgeR,art.x));
      float corner=1.-smoothstep(8.,19.,abs(art.y-(fixedEye?470.:442.)));
      sides=mix(sides,1.,corner);
      float cover=fixedEye?1.-smoothstep(511.,517.,art.y):1.-smoothstep(529.,537.,art.y);
      alpha*=sides*cover;
    }
  }
  vec4 c=texture2D(atlas,coord);
  if(part==2.)c=shadeIris(lashCoverage(c,texture2D(atlas,st)),art-vec2(753.,470.),0.);
  gl_FragColor=vec4(c.rgb*c.a,c.a)*alpha;
}`;
async function start(){
  const core=window.Live2DCubismCore;
  if(!core)throw Error('请将 Cubism Core 的 live2dcubismcore.min.js 放入 preview/vendor 目录。');
  const fetchOK=async file=>{
    const r=await fetch(file);
    if(!r.ok)throw Error('文件加载失败 '+file);
    return r;
  };
  const files=window.tlipocaFiles || (await (await fetchOK('Tlipoca.model3.json')).json()).FileReferences;
  const regions=files.cast||await (await fetchOK('cast.json')).json();
  const rig=loadArms(files.rig||await (await fetchOK("Arms.gltf")).json());
  const reactions=files.reactions||await (await fetchOK('reactions.json')).json();
  for(const [id,spec] of Object.entries(reactions)){
    const button=document.createElement('button');
    button.disabled=true;button.dataset.act=id;button.textContent=spec.label;
    document.querySelector('#action-grid').append(button);
  }
  const clips=Object.fromEntries(await Promise.all(Object.entries(files.Motions).map(async ([key,[item]])=>
    [key,await (await fetchOK(item.File)).json()])));
  const moc=core.Moc.fromArrayBuffer(await (await fetchOK(files.Moc)).arrayBuffer());
  if(!moc)throw Error('请检查 Cubism Core 是否支持本模型版本。');
  const model=core.Model.fromMoc(moc),p=model.parameters,d=model.drawables;
  if(d.maskCounts.some(Boolean)||model.offscreens.count||d.blendModes.subarray(0,d.count).some(Boolean))
    throw Error('本模型的混合或蒙版需要 Cubism Viewer。');
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('请启用 WebGL。');
  const program=gl.createProgram();
  function shader(type,src){
    const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  shader(gl.VERTEX_SHADER,vertex);
  shader(gl.FRAGMENT_SHADER,fragment);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const u=name=>gl.getUniformLocation(program,name),scale=u('scale'),center=u('center'),opacity=u('opacity');
  const pos=gl.getAttribLocation(program,'pos'),uv=gl.getAttribLocation(program,'uv'),rest=gl.getAttribLocation(program,'rest');
  const expression=u('expression'),emotion=u('emotion'),part=u('part'),gaze=u('gaze'),delta=u('delta');
  for(const loc of [pos,uv,rest])gl.enableVertexAttribArray(loc);
  const textures=await Promise.all([...files.Textures,files.sheet||"cast.png"].map(async file=>{
    const im=new Image();im.src=file;await im.decode();
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
    for(const dir of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,dir,gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    return tex;
  }));
  function buffer(data,type=gl.ARRAY_BUFFER){
    const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,data,gl.STATIC_DRAW);return b;
  }
  // The source model keeps both costumes. Apply the preview's fixed
  // costume before Cubism evaluates any mesh or attachment.
  const outfit=p.ids.indexOf('ParamOutfit');
  function updateModel(){
    if(outfit>=0)p.values[outfit]=0;
    model.update();
  }
  updateModel();
  const ci=model.canvasinfo,units=ci.PixelsPerUnit;
  const kinds={Eye_Normal:1,Eye_Fixed:2,Eye_Split:3,Lid_Right:4,Lid_Left:5,Lid_Twin:6,Brow_A:7,Brow_B:8};
  // Compute the UV mapping from each mesh, so rotating a texture in the atlas is safe.
  function atlasTransform(a,t){
    for(let j=4;j<a.length;j+=2){
      const x=a[2]-a[0],y=a[3]-a[1],X=a[j]-a[0],Y=a[j+1]-a[1],det=x*Y-X*y;
      if(Math.abs(det)<20)continue;
      const u=t[2]-t[0],v=t[1]-t[3],U=t[j]-t[0],V=t[1]-t[j+1];
      return [(u*Y-U*y)/det,(v*Y-V*y)/det,(U*x-u*X)/det,(V*x-v*X)/det];
    }
    throw Error('眼部纹理坐标无效');
  }
  const phase=u('phase'),mode=p.ids.indexOf('ParamEyeMode');
  const rightOpen=p.ids.indexOf('ParamEyeROpen');
  const singleLid=d.ids.indexOf('Lid_Right'),twinLid=d.ids.indexOf('Lid_Twin');
  let eyePhase=p.values[mode];
  const meshes=d.ids.map((id,i)=>{
    const art=d.vertexPositions[i].map((value,k)=>k%2?ci.CanvasOriginY-value*units:ci.CanvasOriginX+value*units);
    const delta=kinds[id]?atlasTransform(art,d.vertexUvs[i]):null;
    if(id==='Eye_Normal'||id==='Eye_Split'){
      const [a,b,c,e]=delta,t=d.vertexUvs[i];
      const tx=t[0]-a*art[0]-c*art[1],ty=1-t[1]-b*art[0]-e*art[1];
      gl.uniformMatrix3fv(u(id==='Eye_Normal'?'normalMap':'splitMap'),false,[a,b,0,c,e,0,tx,ty,1]);
    }
    return {pos:buffer(d.vertexPositions[i]),uv:buffer(d.vertexUvs[i]),rest:buffer(art),
      kind:kinds[id]||0,delta,
      index:buffer(d.indices[i],gl.ELEMENT_ARRAY_BUFFER)};
  });
  const gazeX=p.ids.indexOf('ParamEyeBallX'),gazeY=p.ids.indexOf('ParamEyeBallY');
  const spiritImage=spiritSurface(),spiritTexture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,spiritTexture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  for(const coord of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,coord,gl.CLAMP_TO_EDGE);
  const paintArms=armPainter(gl,rig,cuffShader),sleeves=rig.maidSleeves();
  const quad=new Float32Array(16),batch=buffer(quad);
  function quadDraw(rect,x,y,w,h,angle,ax,ay,a){
    const c=Math.cos(angle),s=Math.sin(angle),[tx,ty,tw,th]=rect;
    const count=4;
    for(let k=0;k<count;k++){
      const i=k%2,V=k>>1,dx=(i-ax)*w,dy=(V-ay)*h;
      const X=c*dx-s*dy,Y=s*dx+c*dy;
      quad[k*4]=(x+X-ci.CanvasOriginX)/units;
      quad[k*4+1]=(ci.CanvasOriginY-y-Y)/units;
      quad[k*4+2]=(tx+i*tw)/4096;quad[k*4+3]=1-(ty+V*th)/4096;
    }
    if(drawingCat)gl.uniform1f(part,-6);
    if(rect===regions.pole&&activeScene.weapon){
      gl.uniform4f(u('summon'),ty/4096,th/4096,h,activeScene.weapon.handle);
      gl.uniform1f(part,-10);
    }
    if(rect===regions.blade&&activeScene.weapon){
      const {grip:[gx,gy],blade}=activeScene.weapon;
      gl.uniform4f(u('summon'),(gx-ci.CanvasOriginX)/units,(ci.CanvasOriginY-gy)/units,units,blade);
      gl.uniform1f(part,-9);
    }
    gl.uniform1f(opacity,a);gl.bufferSubData(gl.ARRAY_BUFFER,0,quad);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,count);
    gl.disable(gl.DEPTH_TEST);gl.uniform1f(part,0);
  }
  let drawingCat=false;
  const cast=createCast(model,regions,reactions,quadDraw,rig);
  let activeScene,zoom=0,cue={layers:[],time:0};
  function draw(dt=0,nextCue){
    if(nextCue)cue=nextCue;
    // Wait for an existing blink to open. Reversing direction preserves the current frame.
    const target=p.values[mode];
    if(eyePhase!==target&&(p.values[rightOpen]>.94||cue.layers.length||(eyePhase>0&&eyePhase<1))){
      const step=dt/.36;
      eyePhase+=Math.max(-step,Math.min(step,target-eyePhase));
    }
    gl.uniform1f(phase,eyePhase);
    updateModel();
    const scene=activeScene=cast.prepare(cue);
    sleeves(scene,dt,!!nextCue?.seek);
    scene.spirit.blink*=1-p.values[rightOpen];
    const ratio=Math.min(2.5,Math.max(1.6,devicePixelRatio),1800/Math.max(canvas.clientWidth,canvas.clientHeight)),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(!w||!h)return;
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const s=zoom?Math.min(w/850,h/860):Math.min(w/(ci.CanvasWidth+50),h/(ci.CanvasHeight+72));
    gl.uniform2f(scale,2*s*units/w,2*s*units/h);
    gl.uniform2f(center,zoom?(666-ci.CanvasOriginX)/units:0,zoom?(ci.CanvasOriginY-403)/units:(h/s-ci.CanvasHeight)/(2*units));
    gl.uniform4fv(expression,scene.expression);
    gl.uniform4fv(emotion,scene.emotion);
    const focus=cue.focus||0;
    gl.uniform2f(gaze,p.values[gazeX]*(1+.42*focus),p.values[gazeY]*(1+.49*focus));
    {
      // One persistent texture changes depth in the clear space outside
      // the shoulder. A hidden spirit must never mask the hands in front.
      const {x,y,sx,sy,rotation,contact,behind}=scene.spirit;
      const spirit=()=>{
        gl.bindTexture(gl.TEXTURE_2D,spiritTexture);
        quadDraw([0,0,4096,4096],x,y,384*sx,512*sy,rotation,.5,216/640,1);
      };
      gl.bindTexture(gl.TEXTURE_2D,spiritTexture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,spiritImage(scene.spirit));
      if(behind)attachments(spirit);
      const weapon=scene.weapon;
      if(weapon?.sweep>0){
        const {grip:[x,y],shaft,tilt,sweep,blade,phase}=weapon;
        setQuad(batch);gl.uniform1f(part,-13);
        gl.uniform4f(u('summon'),blade,phase,0,0);
        quadDraw([0,0,4096,4096],x,y,2380*.94,1850*.94,tilt+shaft-.717,1395/2380,1638/1850,sweep);
      }
      attachments(cast.behind);
      attachments(cast.lining);
      const order=model.getRenderOrders();
      for(const i of d.ids.map((_,i)=>i).sort((a,b)=>order[a]-order[b])){
        let alpha=d.opacities[i];
        if(d.ids[i]==='Maid_Sleeves')continue;
        if(i===singleLid||i===twinLid){
          const active=eyePhase<.5?singleLid:twinLid;
          alpha=i===active?d.opacities[singleLid]+d.opacities[twinLid]:0;
        }
        const vertices=cast.vertices(i);
        if(d.ids[i]==='Ghost'||alpha<=0)continue;
        const b=meshes[i];
        gl.uniform1f(part,b.kind);
        if(b.delta)gl.uniformMatrix2fv(delta,false,b.delta);
        gl.bindBuffer(gl.ARRAY_BUFFER,b.rest);gl.vertexAttribPointer(rest,2,gl.FLOAT,false,0,0);
        gl.bindBuffer(gl.ARRAY_BUFFER,b.pos);gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices);
        gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
        gl.bindBuffer(gl.ARRAY_BUFFER,b.uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.index);
        gl.bindTexture(gl.TEXTURE_2D,textures[d.textureIndices[i]]);
        gl.uniform1f(opacity,alpha);gl.drawElements(gl.TRIANGLES,d.indices[i].length,gl.UNSIGNED_SHORT,0);
        if(d.ids[i]===(scene.reaper?'Reaper_Cape':'Maid_Dress')){
          if(!scene.reaper){attachments(cast.underlay);frontCloth(i,-3)}
        }
      }
      attachments(cast.render);
      if(scene.weapon?.cast>0){
        const {seal:[x,y],cast,orbit,close}=scene.weapon;
        const size=1-.36*close;
        gl.uniform1f(part,-8);
        gl.uniform4f(u('summon'),orbit,0,0,0);
        quadDraw([0,0,4096,4096],x,y,332.8*size,297.6*size,weapon.tilt,.5,.5,.78*cast);
      }
      if(weapon?.flare>0){
        gl.uniform1f(part,-12);
        gl.uniform4f(u('summon'),(weapon.phase-.477)/.27,0,0,0);
        quadDraw([0,0,4096,4096],...weapon.grip,716,716,weapon.tilt,.5,.5,weapon.flare);
      }
      if(weapon?.spool>0){
        gl.uniform1f(part,-11);
        gl.uniform4f(u('summon'),weapon.turn,0,0,0);
        const size=302*(.63+.37*Math.min(1,weapon.spool*1.8));
        quadDraw([0,0,4096,4096],...weapon.jewel,size,size,weapon.spin,.5,.5,weapon.spool);
      }
      // Depth-only mask from the current, deformed shoulder and mantle.
      gl.enable(gl.DEPTH_TEST);gl.colorMask(false,false,false,false);
      gl.depthFunc(gl.ALWAYS);
      frontCloth(d.ids.indexOf(scene.reaper?'Reaper_Cape':'Maid_Dress'),scene.reaper?-2:-1);
      gl.colorMask(true,true,true,true);
      const cx=zoom?666:ci.CanvasOriginX;
      const cy=zoom?403:ci.CanvasOriginY-(h/s-ci.CanvasHeight)/2;
      const origin=[cx-w/(2*s),cy-h/(2*s)];
      // Keep the companion outside the costume. Only the fingertips at
      // contact may overlap its lower contour. Preserve cuff depth elsewhere.
      // One depth buffer for both arms, the cat's torso and the hands.
      // The forepaws drape over both at the end of the lift.
      paintArms(scene,s,origin,program,false);
      for(const loc of [pos,uv,rest])gl.enableVertexAttribArray(loc);
      if(scene.kitten)drawKitten(cast.haunches,false);
      // The staff runs in front of the forearms and behind curled fingers.
      if(scene.weapon?.handle)attachments(cast.handle);
      if(!behind)attachments(()=>{
        spirit();
        gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.ALWAYS);gl.depthRange(0,0);
        gl.colorMask(false,false,false,false);
        gl.uniform1f(part,-7);gl.uniform1f(u('contactLine'),contact);
        spirit();
        gl.depthRange(0,1);gl.colorMask(true,true,true,true);
      });
      paintArms(scene,s,origin,program,true);
      for(const loc of [pos,uv,rest])gl.enableVertexAttribArray(loc);
      if(scene.kitten)drawKitten(cast.paws,true);
    }
    function drawKitten(paint,front){
      // Keep both paws and body behind the same near fold. Retire the
      // mask only once the kitten is above the cuff, before the embrace.
      const {lip:[x,y],rise}=scene.kitten;
      const depth=800*Math.max(0,(rise-.91)/.09)**3;
      gl.uniform4fv(u('haunches'),front?[0,0,0,0]:regions.kittenBody);
      const z=front?761:697-316*scene.kitten.nest;
      const d=.5+.5*(150-z)/1250;
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthRange(d,d);
      gl.uniform4f(u('sleeveLip'),(x-ci.CanvasOriginX)/units,(ci.CanvasOriginY-y)/units,units,depth);
      drawingCat=true;attachments(paint);drawingCat=false;
      gl.depthRange(0,1);
    }
    function frontCloth(i,kind){
      const b=meshes[i];
      gl.uniform1f(part,kind);
      for(const [attr,buf] of [[rest,b.rest],[pos,b.pos],[uv,b.uv]]){
        gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.index);
      gl.bindTexture(gl.TEXTURE_2D,textures[d.textureIndices[i]]);
      gl.drawElements(gl.TRIANGLES,d.indices[i].length,gl.UNSIGNED_SHORT,0);
    }
    function attachments(paint){
      gl.uniform1f(part,0);gl.bindTexture(gl.TEXTURE_2D,textures.at(-1));
      setQuad(batch);paint();
    }
    function setQuad(buffer){
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(pos,2,gl.FLOAT,false,16,0);
      gl.vertexAttribPointer(rest,2,gl.FLOAT,false,16,0);
      gl.vertexAttribPointer(uv,2,gl.FLOAT,false,16,8);
    }
  }
  for(const group of document.querySelectorAll('[data-id]')){
    const id=group.dataset.id,index=p.ids.indexOf(id);
    if(id!=='zoom'&&index<0)throw Error('缺少参数 '+id);
    const mark=value=>{for(const b of group.children)b.setAttribute('aria-pressed',String(+b.value===value))};
    mark(id==='zoom'?zoom:p.values[index]);
    for(const b of group.children){
      b.disabled=false;
      b.onclick=()=>{
        const value=+b.value;
        if(id==='zoom')zoom=value;else p.values[index]=value;
        if(id==='ParamEyeMode'&&player.state.paused)eyePhase=value;
        mark(value);draw();
      };
    }
  }
  const player=createPlayer(model,clips,draw,reactions);
  setupStage(player,canvas);
  new ResizeObserver(()=>draw()).observe(canvas);
  window.tlipoca={model,moc,rig,player,get scene(){return activeScene},draw,reactions,get layers(){return cue.layers},get eyePhase(){return eyePhase},snapshot:()=>({
    params:Object.fromEntries(p.ids.map((id,i)=>[id,p.values[i]])),
    meshes:d.ids.map((id,i)=>({id,opacity:d.opacities[i],vertices:Array.from(cast.vertices(i))}))
  })};
  status.textContent='';
  status.classList.add('ready');
}
start().catch(e=>{status.textContent=e.message;console.error(e)});
