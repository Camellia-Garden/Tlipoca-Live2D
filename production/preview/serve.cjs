const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const {spawn} = require('node:child_process');
const root = path.join(__dirname,'../model/export');
const core = process.env.CUBISM_CORE || path.join(__dirname,'vendor/live2dcubismcore.min.js');
const files = new Map([
  ['/',[path.join(__dirname,'index.html'),'text/html; charset=utf-8']],
  ['/viewer.js',[path.join(__dirname,'viewer.js'),'text/javascript; charset=utf-8']],
  ['/animation.js',[path.join(__dirname,'animation.js'),'text/javascript; charset=utf-8']],
  ['/core.js',[core,'text/javascript; charset=utf-8']],
  ['/Tlipoca.model3.json',[path.join(root,'Tlipoca.model3.json'),'application/json']],
  ['/Tlipoca.moc3',[path.join(root,'Tlipoca.moc3'),'application/octet-stream']],
  ['/Tlipoca.4096/texture_00.png',[path.join(root,'Tlipoca.4096/texture_00.png'),'image/png']]
]);
for(const name of ['Idle','Listen','Nod','Look','Wink']){
  const file='motions/'+name+'.motion3.json';
  files.set('/'+file,[path.join(root,file),'application/json']);
}
function createServer(){
  return http.createServer((req,res)=>{
    const entry=files.get(req.url);
    if(!entry||req.method!=='GET'){res.writeHead(404).end();return}
    fs.readFile(entry[0],(error,data)=>{
      if(error){res.writeHead(404).end();return}
      res.writeHead(200,{'Content-Type':entry[1],'Cache-Control':'no-store'});res.end(data);
    });
  });
}
module.exports={createServer};
if(require.main===module){
  const server=createServer();
  server.on('error',e=>{console.error(e.message);process.exitCode=1});
  server.listen(process.argv.includes('--open')?0:18753,'127.0.0.1',()=>{
    const url='http://127.0.0.1:'+server.address().port+'/';
    console.log('Tlipoca Live2D  '+url+'   (Ctrl+C to stop)');
    if(process.platform==='win32'&&process.argv.includes('--open'))spawn('explorer.exe',[url],{windowsHide:true});
  });
}
