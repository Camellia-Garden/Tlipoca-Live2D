// Render a reference sheet and the README screenshot from the same offline player.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs');
const {build,output}=require('../production/preview/build-offline.cjs');
const dir=path.resolve(__dirname,'../production/preview');
async function gallery(){
  build();
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const page=await browser.newPage({viewport:{width:1100,height:855},deviceScaleFactor:2,offline:true});
    await page.goto(pathToFileURL(output).href);
    await page.waitForFunction(()=>window.tlipoca);
    await page.evaluate(()=>{
      const {player}=tlipoca;
      player.stop();player.sample(2.48,'Pat',2.48);player.pause(false);
    });
    await page.screenshot({path:path.join(dir,'Tlipoca.png'),scale:'css'});
    const closeups=await page.evaluate(()=>{
      const {player}=tlipoca,c=document.querySelector('canvas');
      c.style.cssText='width:735px;height:966px';
      const sheet=document.createElement('canvas'),g=sheet.getContext('2d');
      sheet.width=1500;sheet.height=590;
      for(const [i,id] of ['Butterfly','Pat','Moved'].entries()){
        const at=[2.76,4.13,2.86][i];player.sample(at,id,at);
        const s=Math.min(c.width/1402,c.height/1842);
        const bg=g.createLinearGradient(0,0,0,590);
        bg.addColorStop(0,'#a49eae');bg.addColorStop(1,'#757184');
        g.fillStyle=bg;g.fillRect(i*500,0,500,590);
        g.drawImage(c,c.width/2-701*s,c.height-1735*s,1402*s,1654*s,i*500,0,500,590);
        if(i){g.fillStyle='#ffffff65';g.fillRect(i*500,0,1,590)}
      }
      return sheet.toDataURL().split(',')[1];
    });
    fs.writeFileSync(path.join(dir,'Actions.png'),Buffer.from(closeups,'base64'));
    for(const [name,action,times] of [
      ['Scythe','Reap',[1.89,2.64,3.18,4.98,6.6,13.0]],
      ['Kitten','Happy',[1.82,2.42,3.17,3.76,4.32,5.72]]
    ]){
      const strip=await page.evaluate(({action,times})=>{
        const {player}=tlipoca,c=document.querySelector('canvas');
        const sheet=document.createElement('canvas'),g=sheet.getContext('2d');
        const cat=action==='Happy',w=cat?468:500,h=590;
        sheet.width=w*times.length;sheet.height=h;
        for(const [i,t] of times.entries()){
          player.sample(t,action,t);
          const bg=g.createLinearGradient(0,0,0,h);
          bg.addColorStop(0,'#a49eae');bg.addColorStop(1,'#757184');
          g.fillStyle=bg;g.fillRect(i*w,0,w,h);
          const s=c.width/1402,bw=1402;
          g.drawImage(c,0,0,bw*s,bw*h/w*s,i*w,0,w,h);
          if(i){g.fillStyle='#ffffff65';g.fillRect(i*w,0,1,h)}
        }
        return sheet.toDataURL().split(',')[1];
      },{action,times});
      fs.writeFileSync(path.join(dir,name+'.png'),Buffer.from(strip,'base64'));
    }
    const samples={'':0,Reap:5.03,Vow:2.02,Happy:5.84,Grab:3.15,Pat:4.17,Butterfly:2.76,Moved:2.85,Fluster:2};
    const image=await page.evaluate(samples=>{
      const {player,reactions}=tlipoca;
      // Separate the four close hugs with clearer silhouettes. Sample
      // idle with open eyes so it is distinct from the sleeping pose.
      const rows=[
        ['','Reach','Butterfly','Happy','Reap'],
        ['Grab','Cuddle','Pat','Spin','Moved'],
        ['Dismay','Shy','Sulky','Vow','Victory'],
        ['Amazed','Fluster','Nervous','Dream','Sleep']
      ];
      const canvas=document.querySelector('canvas');
      canvas.style.cssText='width:380px;height:506px';
      const sheet=document.createElement('canvas'),g=sheet.getContext('2d');
      sheet.width=1700;sheet.height=2000;g.fillStyle='#211f27';g.fillRect(0,0,1700,2000);
      player.sample(0);
      const set=(id,v)=>document.querySelector('[data-id="'+id+'"] button[value="'+v+'"]').click();
      for(const [row,ids] of rows.entries())for(const [i,id] of ids.entries()){
        const x=i*340,y=row*500;
        const mode=+['Reap','Grab','Dream','Amazed','Dismay','Vow','Fluster'].includes(id);
        set('ParamEyeMode',mode);
        const at=samples[id]??2.24;
        player.sample(at,id,at);
        const {ids,opacities}=tlipoca.model.drawables;
        if(!(opacities[ids.indexOf('Maid_Dress')]>.99)||tlipoca.eyePhase!==mode)
          throw Error('Unexpected gallery appearance '+(id||'Idle'));
        const bg=g.createRadialGradient(x+170,y+185,1,x+170,y+220,325);
        bg.addColorStop(0,'#afa8b2');bg.addColorStop(1,'#746f81');
        g.fillStyle=bg;g.fillRect(x+1,y,338,450);
        g.drawImage(canvas,x+1,y,338,450);
        g.fillStyle='#fae9e7';g.font='500 23px Microsoft YaHei';g.textAlign='center';
        g.fillText(reactions[id]?.label||'待机',x+170,y+482);
      }
      if(new Set(rows.flat().filter(Boolean)).size!==Object.keys(reactions).length)throw Error('Incomplete gallery');
      return sheet.toDataURL('image/jpeg',.95).split(',')[1];
    },samples);
    fs.writeFileSync(path.join(dir,'Reactions.jpg'),Buffer.from(image,'base64'));
    const faces=await page.evaluate(samples=>{
      const {player,reactions}=tlipoca,c=document.querySelector('canvas');
      const dst=document.createElement('canvas'),g=dst.getContext('2d');
      dst.width=1440;dst.height=1760;
      c.style.cssText='width:640px;height:640px';
      const choose=(id,v)=>document.querySelector('[data-id="'+id+'"] button[value="'+v+'"]').click();
      // Keep the two-eye view fixed for side-by-side expression comparisons.
      choose('zoom',1);choose('ParamEyeMode',0);
      g.fillStyle='#24222b';g.fillRect(0,0,dst.width,dst.height);
      for(const [n,id] of [...Object.keys(reactions),''].entries()){
        const x=n%4*360,y=Math.floor(n/4)*352;
        const at=samples[id]??2.24;
        player.sample(at,id,at);
        g.drawImage(c,c.width*.185,c.height*.305,c.width*.63,c.height*.54,x+2,y+2,356,305);
        g.fillStyle='#fae9e7';g.font='500 22px Microsoft YaHei';g.textAlign='center';
        g.fillText(reactions[id]?.label||'待机',x+180,y+337);
      }
      return dst.toDataURL('image/png').split(',')[1];
    },samples);
    fs.writeFileSync(path.join(dir,'Faces.png'),Buffer.from(faces,'base64'));
  }finally{await browser.close()}
}
gallery().catch(e=>{console.error(e);process.exitCode=1});
