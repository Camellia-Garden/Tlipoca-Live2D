// Minimal viewer for this model's ordinary, unmasked ArtMeshes.
import {createCast,sleevePoint} from './ensemble.js';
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
const fragment=`
precision highp float;
varying vec2 st,art;
uniform sampler2D atlas;
uniform float opacity,part;
uniform vec2 gaze;
uniform mat2 delta;
uniform float phase,wink;
uniform vec2 drape;
uniform mat3 normalMap,splitMap;
vec2 track(vec2 xy,vec2 center,bool stacked){
  vec2 q=xy-center;
  float field=1.-smoothstep(23.,43.,abs(q.x));
  field*=stacked?smoothstep(-13.,-4.,q.y)*(1.-smoothstep(10.,19.,q.y)):
    smoothstep(-30.,-15.,q.y)*(1.-smoothstep(15.,30.,q.y));
  return xy-gaze*(stacked?vec2(3.2,-1.2):vec2(4.5,-2.25))*field;
}
float band(float y,float a,float b,float c,float d){
  return mix(c,d,clamp((y-a)/(b-a),0.,1.));
}
// Keep the upper lash anchored. Lift the original iris as a second lash opens beneath it.
// Coordinates refer to source pixels in the neutral PSD, independent of the atlas packing.
vec4 changingEye(){
  if(phase<=0.){
    vec2 rest=track(art,vec2(581.,461.),false);
    return texture2D(atlas,(normalMap*vec3(rest,1.)).xy);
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
  if(phase>=1.)return c;
  vec4 orig=texture2D(atlas,(normalMap*vec3(single,1.)).xy);
  float lower=smoothstep(rim-1.,start+1.,y);
  vec4 base=texture2D(atlas,(normalMap*vec3(art,1.)).xy);
  // The atlas has transparent padding around each cutout. Preserve the fixed silhouette.
  vec3 corner=texture2D(atlas,(splitMap*vec3(art,1.)).xy).rgb;
  c.rgb=mix(mix(corner,base.rgb,smoothstep(458.,478.,y)),c.rgb,smoothstep(.55,.95,c.a));
  orig.rgb=mix(base.rgb,orig.rgb,smoothstep(.55,.95,orig.a));
  float blend=mix(smoothstep(.22,.36,phase),smoothstep(.075,.30,phase),lower);
  return vec4(mix(orig.rgb,c.rgb,blend),base.a);
}
void main(){
  if(part== -5.){
    // Very short ambient shadow onto existing garment pixels only.
    float shade=texture2D(atlas,st,2.).a*.17;
    gl_FragColor=vec4(vec3(.12,.072,.095)*shade,shade);
    return;
  }
  if(part<0.){
    // The real puff edge or mantle lies in front of the upper arm.
    vec4 cloth=texture2D(atlas,st);
    bool mantle=part== -2.||part== -4.;
    float dist=abs(art.x-664.);
    // Blend the apron into its placket, preserving the darker puff trim at the sides.
    float placket=mantle?0.:1.-smoothstep(50.,109.,dist);
    float hem=mantle?1105.+.18*dist:1044.+21.*smoothstep(150.,218.,dist);
    float mask=1.-smoothstep(hem-8.-20.*placket,hem+12.+53.*placket,art.y);
    if(part< -2.5){
      // The original moving shoulder edge overlaps extended cloth. As the
      // wrist comes toward the viewer it passes in front of this edge.
      float side=mix(drape.x,drape.y,smoothstep(608.,720.,art.x));
      float capeHem=art.x<664.?1485.-.318*max(0.,dist-34.):1486.-.49*max(0.,dist-52.);
      float edge=mix(860.,mantle?capeHem:hem+5.,side);
      float feather=mix(29.,5.,smoothstep(.80,1.,side))+34.*placket;
      mask=(1.-smoothstep(edge-feather,edge+2.,art.y))*smoothstep(853.,902.,art.y)*smoothstep(0.,.1,side);
    }
    gl_FragColor=vec4(cloth.rgb*cloth.a,cloth.a)*mask;
    return;
  }
  if(part==1.||part==3.){
    vec4 eye=changingEye();
    gl_FragColor=vec4(eye.rgb*eye.a,eye.a);
    return;
  }
  vec2 coord=st;
  float alpha=opacity;
  if(part>8.5){
    // Respond a beat later than her wink, keeping the companion's bow still.
    vec2 q=art-vec2(1160.,737.);
    float falloff=(1.-smoothstep(15.,30.,abs(q.x)))*(1.-smoothstep(18.,46.,abs(q.y)));
    coord+=delta*vec2(0.,clamp(5.*q.y,-23.,23.)*falloff*wink);
  }else if(part>0.){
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
  const reactions=files.reactions||await (await fetchOK('reactions.json')).json();
  for(const [id,spec] of Object.entries(reactions)){
    const button=document.createElement('button');
    button.disabled=true;button.dataset.act=id;button.textContent=spec.label;
    document.querySelector('#pairs').append(button);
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
  const part=u('part'),gaze=u('gaze'),delta=u('delta');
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
  model.update();
  const ci=model.canvasinfo,units=ci.PixelsPerUnit;
  const kinds={Eye_Normal:1,Eye_Fixed:2,Eye_Split:3,Lid_Right:4,Lid_Left:5,Lid_Twin:6,Ghost:9};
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
  const quad=new Float32Array(8*17),batch=buffer(quad);
  const cast=createCast(model,regions,reactions,(rect,x,y,w,h,angle,ax,ay,a,bend)=>{
    const c=Math.cos(angle),s=Math.sin(angle),[tx,ty,tw,th]=rect;
    // Sleeve strips curve from the wrist through the elbow toward the puff.
    const rows=bend?16:1,count=(rows+1)*2;
    for(let k=0;k<count;k++){
      const i=k%2,j=(k>>1)/rows,dx=(i-ax)*w,dy=(j-ay)*h;
      const [X,Y,V]=bend?sleevePoint(i,j,w,h,c,s,ax,ay,bend):[c*dx-s*dy,s*dx+c*dy,j];
      quad[k*4]=(x+X-ci.CanvasOriginX)/units;
      quad[k*4+1]=(ci.CanvasOriginY-y-Y)/units;
      quad[k*4+2]=(tx+i*tw)/4096;quad[k*4+3]=1-(ty+V*th)/4096;
    }
    if(bend){
      const dx=6/units,dy=-12/units;
      for(let k=0;k<count*4;k+=4){quad[k]+=dx;quad[k+1]+=dy}
      gl.uniform1f(part,-5);
      gl.blendFunc(gl.DST_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,quad);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,count);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(part,0);
      for(let k=0;k<count*4;k+=4){quad[k]-=dx;quad[k+1]-=dy}
    }
    gl.uniform1f(opacity,a);gl.bufferSubData(gl.ARRAY_BUFFER,0,quad);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,count);
  });
  const wink=u('wink'),drape=u('drape');
  let zoom=0,cue={layers:[],time:0};
  function draw(dt=0,nextCue){
    if(nextCue)cue=nextCue;
    // Wait for an existing blink to open. Reversing direction preserves the current frame.
    const target=p.values[mode];
    if(eyePhase!==target&&(p.values[rightOpen]>.94||cue.layers.length||(eyePhase>0&&eyePhase<1))){
      const step=dt/.36;
      eyePhase+=Math.max(-step,Math.min(step,target-eyePhase));
    }
    gl.uniform1f(phase,eyePhase);
    model.update();
    const scene=cast.prepare(cue);
    gl.uniform1f(wink,scene.blink*(1-p.values[rightOpen]));
    const ratio=Math.min(2.5,Math.max(1.6,devicePixelRatio),1800/Math.max(canvas.clientWidth,canvas.clientHeight)),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(!w||!h)return;
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
    const s=zoom?Math.min(w/850,h/860):Math.min(w/(ci.CanvasWidth+50+scene.wide*1100),h/(ci.CanvasHeight+72+scene.wide*362));
    gl.uniform2f(scale,2*s*units/w,2*s*units/h);
    gl.uniform2f(center,zoom?(666-ci.CanvasOriginX)/units:scene.wide*29/units,zoom?(ci.CanvasOriginY-403)/units:(h/s-ci.CanvasHeight+36)/(2*units));
    gl.uniform2f(gaze,p.values[gazeX],p.values[gazeY]);
    {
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
        let vertices=cast.vertices(i);
        if(d.ids[i]==='Ghost'){
          alpha*=scene.ghost;
          if(scene.dx||scene.dy||scene.turn!==1)vertices=vertices.map((v,k)=>k%2?v-scene.dy/units:
            v+(scene.dx+(scene.gx-ci.CanvasOriginX-v*units)*(1-scene.turn))/units);
        }
        if(alpha<=0)continue;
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
          if(!scene.reaper)attachments(cast.underlay);
          attachments(cast.upper);
          frontCloth(i,scene.reaper?-2:-1);
        }
      }
      attachments(cast.render);
      const folds=scene.arms.map(r=>1-Math.min(1,r.u/.29)**2*(3-2*Math.min(1,r.u/.29)));
      if(folds.some(v=>v>0)){
        gl.uniform2f(drape,...folds);
        frontCloth(d.ids.indexOf(scene.reaper?'Reaper_Cape':'Maid_Dress'),scene.reaper?-4:-3);
        if(scene.reaper)frontCloth(d.ids.indexOf('Reaper_Ties'),-4);
      }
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
  new ResizeObserver(()=>draw()).observe(canvas);
  window.tlipoca={model,moc,player,draw,reactions,get layers(){return cue.layers},get eyePhase(){return eyePhase},snapshot:()=>({
    params:Object.fromEntries(p.ids.map((id,i)=>[id,p.values[i]])),
    meshes:d.ids.map((id,i)=>({id,opacity:d.opacities[i],vertices:Array.from(cast.vertices(i))}))
  })};
  status.textContent='Cubism Core　·　'+d.count+' 网格　·　'+Object.keys(clips).length+' 段动作';
  status.classList.add('ready');
}
start().catch(e=>{status.textContent=e.message;console.error(e)});
