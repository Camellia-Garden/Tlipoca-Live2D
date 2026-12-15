// Minimal viewer for this model's ordinary, unmasked ArtMeshes.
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
void main(){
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
      // Carry highlights with the iris. Keep the outer liner and hair stationary.
      float field=1.-smoothstep(23.,43.,abs(q.x));
      field*=stack?smoothstep(-13.,-4.,q.y)*(1.-smoothstep(10.,19.,q.y)):
        smoothstep(-30.,-15.,q.y)*(1.-smoothstep(15.,30.,q.y));
      coord-=delta*(gaze*vec2(stack?5.5:7.0,stack?-1.9:-3.8)*field);
    }else if(opacity<.999){
      float x=clamp(q.x/(stack?43.:48.),-1.,1.);
      float top=stack?(upper?428.:480.)+x*x*9.:
         (fixedEye?441.+x*7.:427.-x*1.)+x*x*18.;
      float closeY=stack?(upper?453.:504.)-x*x*9.:
         (fixedEye?485.+x*2.:480.+x*2.)-x*x*10.;
      float line=mix(top,closeY,opacity);
      float sweep=smoothstep(.0,.16,opacity);
      float atRest=smoothstep(.70,.83,opacity);
      float area=1.-smoothstep(33.,49.,abs(q.x));
      float bottom=stack?(upper?467.:524.):(fixedEye?504.:495.);
      float lower=mix(bottom-10.*x*x,closeY-3.,opacity);
      float limit=1.-smoothstep(line+2.,line+4.5,art.y);
      float underneath=smoothstep(lower-3.,lower+.5,art.y);
      // The closed drawing supplies skin and lashes. Only the mobile rim changes UVs.
      float shift=(closeY-line)*smoothstep(line-(stack?14.:23.),line-2.,art.y)*area;
      float skin=max(0.,closeY+6.-art.y)*area;
      coord+=delta*vec2(0.,mix(shift,skin,underneath)*(1.-atRest));
      float border=smoothstep(41.,58.,abs(q.x));
      float sides=mix(max(limit,underneath),1.,border);
      alpha=sweep*mix(sides,1.,atRest);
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
  const textures=await Promise.all(files.Textures.map(async file=>{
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
  const kinds={Eye_Normal:1,Eye_Fixed:2,Eye_Split:3,Lid_Right:4,Lid_Left:5,Lid_Twin:6};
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
  const meshes=d.ids.map((id,i)=>{
    const art=d.vertexPositions[i].map((value,k)=>k%2?ci.CanvasOriginY-value*units:ci.CanvasOriginX+value*units);
    return {pos:buffer(d.vertexPositions[i]),uv:buffer(d.vertexUvs[i]),rest:buffer(art),
      kind:kinds[id]||0,delta:kinds[id]?atlasTransform(art,d.vertexUvs[i]):null,
      index:buffer(d.indices[i],gl.ELEMENT_ARRAY_BUFFER)};
  });
  const gazeX=p.ids.indexOf('ParamEyeBallX'),gazeY=p.ids.indexOf('ParamEyeBallY');
  let zoom=0;
  function draw(){
    model.update();
    const ratio=Math.min(2.5,Math.max(1.6,devicePixelRatio),1800/Math.max(canvas.clientWidth,canvas.clientHeight)),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(!w||!h)return;
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
    const s=zoom?Math.min(w/850,h/860):Math.min(w/(ci.CanvasWidth+50),h/(ci.CanvasHeight+72));
    gl.uniform2f(scale,2*s*units/w,2*s*units/h);
    gl.uniform2f(center,zoom?(666-ci.CanvasOriginX)/units:0,zoom?(ci.CanvasOriginY-403)/units:(h/s-ci.CanvasHeight+36)/(2*units));
    gl.uniform2f(gaze,p.values[gazeX],p.values[gazeY]);
    const order=model.getRenderOrders();
    for(const i of d.ids.map((_,i)=>i).sort((a,b)=>order[a]-order[b])){
      if(d.opacities[i]<=0)continue;
      const b=meshes[i];
      gl.uniform1f(part,b.kind);
      if(b.delta)gl.uniformMatrix2fv(delta,false,b.delta);
      gl.bindBuffer(gl.ARRAY_BUFFER,b.rest);gl.vertexAttribPointer(rest,2,gl.FLOAT,false,0,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,b.pos);gl.bufferSubData(gl.ARRAY_BUFFER,0,d.vertexPositions[i]);
      gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,b.uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.index);
      gl.bindTexture(gl.TEXTURE_2D,textures[d.textureIndices[i]]);
      gl.uniform1f(opacity,d.opacities[i]);gl.drawElements(gl.TRIANGLES,d.indices[i].length,gl.UNSIGNED_SHORT,0);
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
        mark(value);draw();
      };
    }
  }
  const player=createPlayer(model,clips,draw);
  new ResizeObserver(draw).observe(canvas);
  window.tlipoca={model,moc,player,draw,snapshot:()=>({
    params:Object.fromEntries(p.ids.map((id,i)=>[id,p.values[i]])),
    meshes:d.ids.map((id,i)=>({id,opacity:d.opacities[i],vertices:Array.from(d.vertexPositions[i])}))
  })};
  status.textContent='Cubism Core　·　'+d.count+' 网格　·　5 段动作';
  status.classList.add('ready');
}
start().catch(e=>{status.textContent=e.message;console.error(e)});
