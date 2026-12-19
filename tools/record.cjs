// Deterministic capture of the actual preview. Requires Playwright, Edge and FFmpeg.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {build,output}=require('../production/preview/build-offline.cjs');
const file=path.join(__dirname,'../production/preview/Tlipoca-v03.mp4');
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
      select('zoom',1);
      const actions=[[5.1,'Listen',4.6],[10,'Wink',3.4],[13.7,'Look',6.5]];
      for(let i=0;i<630;i++){
        const t=i/30;
        if(i===150)select('zoom',0);
        if(i===106||i===344)select('ParamOutfit',+(i===106));
        if([26,81,120,211,284,443,536,584].includes(i)){
          player.pause(false);
          select('ParamEyeMode',+[26,120,284,536].includes(i));
        }
        const [start,act]=actions.find(([at,,duration])=>t>=at&&t<at+duration)||[t,''];
        player.sample(t,act,t-start,1/30);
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
      await new Promise(resolve=>{v.onseeked=resolve;v.currentTime=20.9});
      return [v.videoWidth,v.videoHeight,v.duration];
    });
    if(info.join(',')!=='720,960,21')throw Error('Unexpected output '+info);
    console.log(file,info);
  }finally{ffmpeg.stdin.end();await browser.close()}
}
record().catch(e=>{console.error(e);process.exitCode=1});
