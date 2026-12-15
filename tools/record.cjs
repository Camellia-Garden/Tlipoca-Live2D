// Deterministic capture of the actual preview. Requires Playwright, Edge and FFmpeg.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {build,output}=require('../production/preview/build-offline.cjs');
const file=path.join(__dirname,'../production/preview/Tlipoca-v02.mp4');
async function record(){
  build();
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  const ffmpeg=spawn(process.env.FFMPEG||'ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30',
    '-vcodec','mjpeg','-i','pipe:0','-an','-c:v',process.env.VIDEO_CODEC||'libx264','-b:v','4000k',
    '-pix_fmt','yuv420p','-movflags','+faststart',file],{windowsHide:true,stdio:['pipe','ignore','inherit']});
  const end=once(ffmpeg,'close');
  let failed;
  end.catch(e=>{failed=e});
  ffmpeg.stdin.on('error',e=>{failed=e});
  try{
    const page=await browser.newPage({viewport:{width:960,height:880},offline:true});
    await page.goto(pathToFileURL(output).href);
    await page.waitForFunction(()=>window.tlipoca);
    await page.exposeFunction('sendFrame',async data=>{
      if(failed)throw failed;
      if(ffmpeg.exitCode!==null)throw Error('FFmpeg stopped');
      if(!ffmpeg.stdin.write(Buffer.from(data,'base64')))await once(ffmpeg.stdin,'drain');
    });
    await page.evaluate(async()=>{
      const {player}=window.tlipoca;
      player.stop();
      const src=document.querySelector('canvas');
      src.style.cssText='width:540px;height:720px';
      const dst=document.createElement('canvas');
      dst.width=720;dst.height=960;
      const ctx=dst.getContext('2d');
      const gradient=ctx.createRadialGradient(360,390,35,360,390,655);
      gradient.addColorStop(0,'#b6b0bb');gradient.addColorStop(1,'#706d7f');
      const select=(id,value)=>document.querySelector('[data-id="'+id+'"] button[value="'+value+'"]').click();
      const actions=[[3.3,'Nod',3.6],[7,'Listen',4.6],[11.8,'Wink',3.4],[15.4,'Look',6.5]];
      for(let i=0;i<720;i++){
        const t=i/30;
        if(i===258||i===539)select('ParamOutfit',+(i===258));
        if(i===312||i===619)select('ParamEyeMode',+(i===312));
        const [start,act]=actions.find(([at,,duration])=>t>=at&&t<at+duration)||[t,''];
        player.sample(t,act,t-start);
        ctx.fillStyle=gradient;ctx.fillRect(0,0,720,960);
        ctx.drawImage(src,0,0,720,960);
        await window.sendFrame(dst.toDataURL('image/jpeg',.96).split(',')[1]);
      }
    });
    ffmpeg.stdin.end();
    if((await end)[0]!==0)throw Error('Encoding failed');
    await page.goto(pathToFileURL(file).href,{waitUntil:'commit'});
    await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
    const info=await page.evaluate(async()=>{
      const v=document.querySelector('video');v.pause();
      await new Promise(resolve=>{v.onseeked=resolve;v.currentTime=23.9});
      return [v.videoWidth,v.videoHeight,v.duration];
    });
    if(info.join(',')!=='720,960,24')throw Error('Unexpected output '+info);
    console.log(file,info);
  }finally{ffmpeg.stdin.end();await browser.close()}
}
record().catch(e=>{console.error(e);process.exitCode=1});
