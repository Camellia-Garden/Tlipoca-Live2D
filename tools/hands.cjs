// Matched close-ups of the live mesh. Supply the locally built v21 page
// in the same environment variable as the paired recording.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs'),path=require('node:path');
const {output}=require('../production/preview/build-offline.cjs');
async function capture(){
  if(!process.env.TLIPOCA_V21_HTML)throw Error('Set TLIPOCA_V21_HTML to a v21 offline preview');
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const page=await browser.newPage({viewport:{width:1140,height:900},deviceScaleFactor:2,offline:true});
    await page.goto(pathToFileURL(output).href);
    await page.waitForFunction(()=>window.tlipoca);
    await page.evaluate(html=>{
      const frame=document.createElement('iframe');
      frame.style.cssText='position:absolute;left:-1200px;width:1140px;height:900px';
      frame.srcdoc=html;document.body.append(frame);
    },fs.readFileSync(process.env.TLIPOCA_V21_HTML,'utf8'));
    await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.tlipoca);
    const image=await page.evaluate(()=>{
      // Centres in the 640 x 842 audit frame. Match the same camera
      // and live spring trajectory in both revisions, including release.
      const poses=[['Fluster',38,378,670],['Pat',110,476,344],['Sulky',79,312,521],
        ['Shy',433,352,542],['Happy',810,445,576]];
      const sheet=document.createElement('canvas');
      sheet.width=1820;sheet.height=650;
      const g=sheet.getContext('2d');
      g.fillStyle='#25232c';g.fillRect(0,0,sheet.width,sheet.height);
      g.textAlign='center';g.textBaseline='middle';
      for(const [j,view] of [document.querySelector('iframe').contentWindow,window].entries()){
        const c=view.document.querySelector('canvas'),p=view.tlipoca.player;
        c.style.cssText='width:680px;height:894px';p.stop();p.state.auto=false;p.state.follow=false;
        const y=68+290*j;
        g.fillStyle=j?'#ffc7cb':'#dad3df';g.font='bold 28px sans-serif';
        g.fillText(j?'v22':'v21',52,y+145);
        for(const [i,[id,frame,x,cy]] of poses.entries()){
          const x0=110+342*i;
          p.sample(0);p.play(id);p.tick(0);
          for(let k=1;k<=frame;k++)p.tick(k*1000/60);
          if(Math.abs(p.state.elapsed-frame/60)>.0001)throw Error('Frame mismatch '+id);
          const scale=c.width/640,bg=g.createLinearGradient(0,y,0,y+288);
          bg.addColorStop(0,'#aca5b1');bg.addColorStop(1,'#817b8d');
          g.fillStyle=bg;g.fillRect(x0,y,340,288);
          g.drawImage(c,(x-85)*scale,(cy-72)*scale,170*scale,144*scale,x0,y,340,288);
          if(!j){
            g.fillStyle='#faecee';g.font='500 24px Microsoft YaHei,sans-serif';
            g.fillText(tlipoca.reactions[id].label+'   ·   '+(frame/60).toFixed(2)+' s',x0+170,34);
          }
        }
      }
      return sheet.toDataURL().split(',')[1];
    });
    fs.writeFileSync(path.resolve(__dirname,'../production/preview/Hands.png'),Buffer.from(image,'base64'));
  }finally{await browser.close()}
}
capture().catch(e=>{console.error(e);process.exitCode=1});
