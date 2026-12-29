// Deterministic capture of the actual preview. Requires Playwright, Edge and FFmpeg.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {build,output}=require('../production/preview/build-offline.cjs');
// Optional paired comparison. Supply an offline page built at the previous revision.
const compare=process.env.TLIPOCA_V21_HTML;
// Optional slow-motion details. Keep each crop fixed across both versions.
const detail=process.argv.includes('--detail');
if(detail&&!compare)throw Error('--detail requires TLIPOCA_V21_HTML');
const file=path.join(__dirname,'../production/preview',detail?'Wrists-v21-v22.mp4':compare?'Gestures-v21-v22.mp4':'Tlipoca-v22.mp4');
async function record(){
  build();
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  const ffmpeg=spawn(process.env.FFMPEG||'ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','60',
    '-vcodec','mjpeg','-i','pipe:0','-an','-c:v',process.env.VIDEO_CODEC||'libx264','-b:v','4300k',
    '-pix_fmt','yuv420p','-movflags','+faststart',file],{windowsHide:true,stdio:['pipe','ignore','inherit']});
  const end=once(ffmpeg,'close');
  let failed;
  end.catch(e=>{failed=e});
  ffmpeg.stdin.on('error',e=>{failed=e});
  try{
    const page=await browser.newPage({viewport:{width:960,height:880},offline:true});
    await page.goto(pathToFileURL(output).href);
    await page.waitForFunction(()=>window.tlipoca);
    if(compare){
      await page.evaluate(async html=>{
        const frame=document.createElement('iframe');
        frame.style.cssText='position:absolute;left:-1100px;top:0;width:960px;height:880px';
        frame.srcdoc=html;document.body.append(frame);
      },require('node:fs').readFileSync(compare,'utf8'));
      await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.tlipoca);
    }
    await page.exposeFunction('sendFrame',async data=>{
      if(failed)throw failed;
      if(ffmpeg.exitCode!==null)throw Error('FFmpeg stopped');
      if(!ffmpeg.stdin.write(Buffer.from(data,'base64')))await once(ffmpeg.stdin,'drain');
    });
    const frames=await page.evaluate(async detail=>{
      const {player,model,reactions}=window.tlipoca;
      player.stop();
      const src=document.querySelector('canvas');
      src.style.cssText='width:540px;height:720px';
      const dst=document.createElement('canvas');
      const before=document.querySelector('iframe')?.contentWindow;
      // The standalone reel uses one portrait canvas. Only revision
      // comparisons need two side-by-side views.
      dst.width=before?1080:810;
      const height=before?720:1080;
      dst.height=height+80;
      const ctx=dst.getContext('2d'),p=model.parameters;
      const mode=p.ids.indexOf('ParamEyeMode');
      const old=before?.document.querySelector('canvas');
      if(before){
        before.tlipoca.player.stop();
        src.style.cssText=old.style.cssText=detail?'width:850px;height:1130px':'width:544px;height:724px';
      }
      const panels=['Happy','Reap'];
      const bg=ctx.createLinearGradient(0,0,dst.width,height);
      bg.addColorStop(0,'#b2a7b1');bg.addColorStop(1,'#746e84');
      const durations={};
      for(const [id,[ref]] of Object.entries(tlipocaFiles.Motions))
        durations[id]=(await (await fetch(ref.File)).json()).Meta.Duration;
      const previous={};
      if(before)for(const id of panels){
        const [ref]=before.tlipocaFiles.Motions[id];
        previous[id]=(await (await before.fetch(ref.File)).json()).Meta.Duration;
      }
      const counts=panels.map(id=>Math.round(durations[id]*60)+18);
      // Record the real live hand-off while switching grips and reaching for the companion.
      if(detail){
        // Show the reverse hand-off separately at the same half speed.
        panels.push('Happy');counts.splice(0,2,528,408,288);
      }
      else{panels.push('Hold');counts.push(1284)}
      const transition=new Map([[0,'Happy'],[395,'Reap'],[800,'Happy']]);
      const total=counts.reduce((sum,n)=>sum+n,0);
      let frame=0;
      for(const [pair,id] of panels.entries())for(let n=0;n<counts[pair];n++,frame++){
        const at=detail?[1,1.25,11.3][pair]+n/120:n/60,t=detail?at:frame/60;
        ctx.fillStyle=bg;ctx.fillRect(0,0,dst.width,height);
        ctx.fillStyle='#24222b';ctx.fillRect(0,height,dst.width,80);
        p.values[mode]=Number(!before&&id==='Reap');
        if(id==='Hold')for(const view of before?[before,window]:[window]){
          const actor=view.tlipoca.player;
          if(!n){
            actor.sample(t);actor.state.hold=true;actor.state.auto=false;
          }
          if(transition.has(n))actor.play(transition.get(n));
          if(n===1080)view.document.querySelector('#reset').click();
          actor.tick(t*1000);
        }
        const length=durations[id],time=at;
        if(before){
          for(const i of [0,1]){
            const c=i?src:old;
            const actor=i?player:before.tlipoca.player;
            // Integrate sleeve motion at the same timestep in both versions.
            const view=i?window:before,key=id;
            if(id!=='Hold')actor.sample(t,time<(i?length:previous[id])?key:'',time,detail?1/120:1/60);
            ctx.save();ctx.beginPath();ctx.rect(i*540,0,540,720);ctx.clip();
            if(detail){
              const unit=c.width/1402;
              const [x,y,w]=[[175,470,1020],[156,526,990],[208,560,952]][pair];
              ctx.drawImage(c,x*unit,y*unit,w*unit,w*unit*4/3,540*i,0,540,720);
            }else ctx.drawImage(c,540*i,0,540,720);
            ctx.restore();
            ctx.textAlign='center';ctx.textBaseline='middle';
            ctx.font='600 27px Microsoft YaHei';ctx.fillStyle=i?'#ffced1':'#e1dde4';
            ctx.fillText((i?'v22':'v21')+'   /   '+(id==='Hold'?'连续换动作':detail&&pair===2?'放回黑猫':view.tlipoca.reactions[key].label)+(detail?'   ·   0.5×':''),270+i*540,760);
          }
          ctx.fillStyle='#ffffff44';ctx.fillRect(539,0,2,dst.height);
        }else{
          if(id!=='Hold')player.sample(t,time<length?id:'',time,1/60);
          if(tlipoca.scene.reaper)throw Error('Unexpected costume');
          ctx.drawImage(src,0,0,dst.width,height);
          ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.font='600 29px Microsoft YaHei';ctx.fillStyle='#fff6f3';
          ctx.fillText('特莉波卡  ·  '+(id==='Hold'?'连续换动作':reactions[id].label),dst.width/2,height+38);
        }
        ctx.fillStyle='#eebabe';ctx.fillRect(0,dst.height-5,dst.width*(frame+1)/total,5);
        await window.sendFrame(dst.toDataURL('image/jpeg',.94).split(',')[1]);
      }
      return total;
    },detail);
    ffmpeg.stdin.end();
    if((await end)[0]!==0)throw Error('Encoding failed');
    await page.goto(pathToFileURL(file).href,{waitUntil:'commit'});
    await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
    const info=await page.evaluate(async()=>{
      const v=document.querySelector('video');v.pause();
      await new Promise(resolve=>{v.onseeked=resolve;v.currentTime=v.duration-.1});
      return [v.videoWidth,v.videoHeight,v.duration];
    });
    if(info[0]!==(compare?1080:810)||info[1]!==(compare?800:1160)||Math.round(info[2]*60)!==frames)throw Error('Unexpected output '+info);
    console.log(file,info);
  }finally{ffmpeg.stdin.end();await browser.close()}
}
record().catch(e=>{console.error(e);process.exitCode=1});
