// Local-only single file. Includes the user's Cubism Core, never commit the result.
const fs=require('node:fs');
const path=require('node:path');
const dir=__dirname;
const model=path.resolve(dir,'../model/export');
const output=path.resolve(dir,'../../Tlipoca.html');
const core=process.env.CUBISM_CORE || path.join(dir,'vendor/live2dcubismcore.min.js');
const text=file=>fs.readFileSync(file,'utf8');
const inline=file=>text(file).replace(/<\/script/gi,'<\\/script');
function asset(name,type){
  const file=path.resolve(model,name);
  if(!file.startsWith(model+path.sep))throw Error('模型引用超出 export 目录');
  return 'data:'+type+';base64,'+fs.readFileSync(file).toString('base64');
}
function build(){
  if(!fs.existsSync(core))throw Error('请将 live2dcubismcore.min.js 放入 production/preview/vendor/ 后再试。');
  const refs=JSON.parse(text(path.join(model,'Tlipoca.model3.json'))).FileReferences;
  const files={Moc:asset(refs.Moc,'application/octet-stream'),Textures:refs.Textures.map(name=>asset(name,'image/png'))};
  files.Motions=Object.fromEntries(Object.entries(refs.Motions).map(([name,[clip]])=>
    [name,[{File:asset(clip.File,'application/json')}]]));
  for(const key of ['cast','reactions'])files[key]=JSON.parse(text(path.join(model,'../ensemble',key+'.json')));
  files.rig=JSON.parse(text(path.join(model,'../ensemble/Arms.gltf')));
  files.sheet='data:image/png;base64,'+fs.readFileSync(path.join(model,'../ensemble/cast.png')).toString('base64');
  const garden='data:image/png;base64,'+fs.readFileSync(path.join(dir,'Garden.png')).toString('base64');
  const css=text(path.join(dir,'stage.css')).replace('Garden.png',garden);
  const html=text(path.join(dir,'index.html')).replace('<link rel="stylesheet" href="stage.css">',()=>'<style>'+css+'</style>');
  const loader=/<!-- preview-loader -->[\s\S]*?<!-- \/preview-loader -->/;
  if(!loader.test(html))throw Error('预览模板缺少加载入口');
  const bundle='<script>'+inline(core)+'\n</script>\n<script type="module">\nwindow.tlipocaFiles='+
    JSON.stringify(files)+';\n'+inline(path.join(dir,'animation.js'))+'\n'+
    inline(path.join(dir,'armature.js'))+'\n'+inline(path.join(dir,'spirit.js'))+'\n'+inline(path.join(dir,'ensemble.js')).replace("import {spiritPose} from './spirit.js';",'')+'\n'+
    inline(path.join(dir,'stage.js'))+'\n'+inline(path.join(dir,'viewer.js')).replace("import {setupStage} from './stage.js';",'').replace("import {spiritSurface} from './spirit.js';",'').replace("import {loadArms,armPainter} from './armature.js';","").replace("import {createCast} from './ensemble.js';",'').replace("import {createPlayer} from './animation.js';",'')+'\n</script>';
  fs.writeFileSync(output,html.replace(loader,()=>bundle));
  fs.mkdirSync(path.join(dir,'vendor'),{recursive:true});
  fs.writeFileSync(path.join(dir,'vendor/offline-ready.js'),"location.replace('../../Tlipoca.html');\n");
  console.log(output);
}
if(require.main===module){
  try{build()}catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={build,output};
