// Minimal viewer for this model's ordinary, unmasked ArtMeshes.
const canvas=document.querySelector('canvas'),status=document.querySelector('#status');
async function start(){
  const core=window.Live2DCubismCore;
  if(!core)throw Error('请将 Cubism Core 的 live2dcubismcore.min.js 放入 preview/vendor 目录。');
  const fetchOK=async file=>{
    const r=await fetch(file);
    if(!r.ok)throw Error('文件加载失败 '+file);
    return r;
  };
  const files=window.tlipocaFiles || (await (await fetchOK('Tlipoca.model3.json')).json()).FileReferences;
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
  shader(gl.VERTEX_SHADER,'attribute vec2 pos,uv;uniform vec2 scale,center;varying vec2 st;void main(){gl_Position=vec4((pos-center)*scale,0.,1.);st=vec2(uv.x,1.-uv.y);}');
  shader(gl.FRAGMENT_SHADER,'precision highp float;varying vec2 st;uniform sampler2D atlas;uniform float opacity;void main(){vec4 c=texture2D(atlas,st);gl_FragColor=vec4(c.rgb*c.a,c.a)*opacity;}');
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const u=name=>gl.getUniformLocation(program,name),scale=u('scale'),center=u('center'),opacity=u('opacity');
  const pos=gl.getAttribLocation(program,'pos'),uv=gl.getAttribLocation(program,'uv');
  gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(uv);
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
  const meshes=d.ids.map((_,i)=>({pos:buffer(d.vertexPositions[i]),uv:buffer(d.vertexUvs[i]),index:buffer(d.indices[i],gl.ELEMENT_ARRAY_BUFFER)}));
  const ci=model.canvasinfo,units=ci.PixelsPerUnit;
  let zoom=0;
  function draw(){
    model.update();
    const ratio=Math.min(3,Math.max(2.5,devicePixelRatio),4096/Math.max(canvas.clientWidth,canvas.clientHeight)),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(!w||!h)return;
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
    const s=zoom?Math.min(w/780,h/755):Math.min(w/ci.CanvasWidth,h/ci.CanvasHeight);
    gl.uniform2f(scale,2*s*units/w,2*s*units/h);
    gl.uniform2f(center,zoom?(666-ci.CanvasOriginX)/units:0,zoom?(ci.CanvasOriginY-421)/units:(h/s-ci.CanvasHeight)/(2*units));
    const order=model.getRenderOrders();
    for(const i of d.ids.map((_,i)=>i).sort((a,b)=>order[a]-order[b])){
      if(d.opacities[i]<=0)continue;
      const b=meshes[i];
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
  draw();new ResizeObserver(draw).observe(canvas);
  window.tlipoca={model,moc,snapshot:()=>({
    params:Object.fromEntries(p.ids.map((id,i)=>[id,p.values[i]])),
    meshes:d.ids.map((id,i)=>({id,opacity:d.opacities[i],vertices:Array.from(d.vertexPositions[i])}))
  })};
  status.textContent='Cubism Core　·　'+d.count+' 网格　·　2 参数';
}
start().catch(e=>{status.textContent=e.message;console.error(e)});
