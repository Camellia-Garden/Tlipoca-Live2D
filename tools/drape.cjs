// Measure the visible frills and fingertips after skinning, cloth physics,
// perspective and depth testing. Run on an existing offline build.
const {chromium}=require('playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

async function measure(browser,file){
  const page=await browser.newPage({offline:true,viewport:{width:1140,height:900}});
  await page.addInitScript(()=>{
    const source=WebGLRenderingContext.prototype.shaderSource;
    WebGLRenderingContext.prototype.shaderSource=function(shader,code){
      if(this.getShaderParameter(shader,this.SHADER_TYPE)===this.FRAGMENT_SHADER&&
        code.includes('varying vec2 uv;')&&/uniform float material[,;]/.test(code)){
        code=code.replace(/void\s+main\s*\(\s*\)/,'void paintArm()')+
          '\nvoid main(){paintArm();if(material==1.)gl_FragColor=vec4(0.,1.,0.,1.);'+
          'if(material==2.)gl_FragColor=vec4(1.,0.,1.,1.);}';
      }
      source.call(this,shader,code);
    };
  });
  await page.goto(pathToFileURL(path.resolve(file)).href);
  await page.waitForFunction(()=>window.tlipoca);
  const result=await page.evaluate(()=>{
    const {player}=tlipoca,c=document.querySelector('canvas'),gl=c.getContext('webgl');
    c.style.cssText='width:464px;height:610px';
    player.stop();player.state.auto=false;player.sample(0);player.pause(false);
    const width=c.width,rows=150,pixels=new Uint8Array(4*width*rows);
    const cuffs=[[],[]],hands=[[],[]];
    let margin=rows;
    function read(idle){
      gl.readPixels(0,0,width,rows,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const count=[0,0,0,0],sum=[0,0,0,0];
      for(let j=0;j<width*rows;j++){
        const r=pixels[4*j],g=pixels[4*j+1],b=pixels[4*j+2];
        const cloth=g>240&&r<12&&b<12;
        if(!cloth&&!(r>240&&b>240&&g<12))continue;
        const index=(j%width<width/2?0:1)+(cloth?0:2),y=Math.floor(j/width);
        sum[index]+=y;count[index]++;
        margin=Math.min(margin,y);
      }
      if(Math.min(...count)<30)throw Error('Missing cuff or hand '+count);
      if(idle)for(let i=0;i<4;i++)(i<2?cuffs:hands)[i%2].push(sum[i]/count[i]);
    }
    for(let i=0;i<=32*30;i++){
      player.tick(i*1000/30);
      if(i%5===0)read(true);
    }
    const box=c.getBoundingClientRect();
    for(const x of [.01,.99])for(const t of [4.2,8.9,13.35,18.45,22.55,27.3,32]){
      player.sample(t-1.5);player.pause(false);
      c.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',
        clientX:box.left+box.width*x,clientY:box.bottom-1}));
      for(let k=0;k<=30;k++)player.tick(k*50);
      read(false);
    }
    const span=values=>(Math.max(...values)-Math.min(...values))/Math.min(width/1402,c.height/1842);
    return {cuffs:cuffs.map(span),hands:hands.map(span),margin};
  });
  await page.close();
  return result;
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const old=process.env.TLIPOCA_V23_HTML;
    if(old)console.log('Previous',await measure(browser,old));
    const result=await measure(browser,path.resolve(__dirname,'../Tlipoca.html'));
    console.log('Current',result);
    assert(result.margin>0,'Clipped hand');
    for(const span of [...result.cuffs,...result.hands])assert(span>1&&span<12,'Idle excursion '+span);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
