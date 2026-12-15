/** Assemble a Cubism import PSD from locally supplied, registered portraits.
 * All coordinates are on the 2106_17 canvas. Screen left/right are viewer-relative.
 * The PSD contains cut layers only, without separate full reference images.
 */
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {PNG} = require('pngjs');
const {writePsdBuffer,readPsd,initializeCanvas} = require('ag-psd');
const root = path.resolve(__dirname,'..');
const W=1352, H=1770;
const pixels=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)});
initializeCanvas(()=>{throw Error('Unexpected canvas access')},pixels);
function source(name,w,h){
  const im=PNG.sync.read(fs.readFileSync(path.join(root,'image/Game original image',name+'.png')));
  assert.deepEqual([im.width,im.height],[w,h],name);
  // Ignore disconnected packing debris. Keep the companion, floating wisp and hood drop.
  const visited=new Uint8Array(w*h), queue=new Int32Array(w*h);
  for(let start=0;start<visited.length;start++){
    if(visited[start]||!im.data[4*start+3])continue;
    visited[start]=1;queue[0]=start;let size=1;
    for(let i=0;i<size;i++){
      const p=queue[i];
      for(const q of [p-w,p+w,p-1,p+1]){
        if(q<0||q>=w*h||visited[q]||!im.data[4*q+3]||Math.abs(p%w-q%w)>1)continue;
        visited[q]=1;queue[size++]=q;
      }
    }
    if(size<150)for(let i=0;i<size;i++)im.data[queue[i]*4+3]=0;
  }
  return im;
}
function register(im,getPixel){
  const out=pixels(W,H), {width:w,height:h,data}=im;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const [u,v]=getPixel(x,y),x0=Math.floor(u),y0=Math.floor(v);
    if(x0<0||x0>=w-1||y0<0||y0>=h-1)continue;
    const fx=u-x0,fy=v-y0,p=(x0+w*y0)*4,q=(x+W*y)*4;
    const a=(1-fx)*(1-fy)*data[p+3],b=fx*(1-fy)*data[p+7];
    const c=(1-fx)*fy*data[p+4*w+3],d=fx*fy*data[p+4*w+7],sum=a+b+c+d;
    if(sum<1)continue;
    for(let k=0;k<3;k++)out.data[q+k]=(data[p+k]*a+data[p+k+4]*b+data[p+k+w*4]*c+data[p+k+w*4+4]*d)/sum;
    out.data[q+3]=sum;
  }
  return out;
}
function polygon(points){
  const mask=new Uint8Array(W*H);
  for(let y=0;y<H;y++){
    const cross=[];
    for(let i=0;i<points.length;i++){
      const [x1,y1]=points[i], [x2,y2]=points[(i+1)%points.length];
      if((y1>y)!==(y2>y))cross.push(x1+(x2-x1)*(y-y1)/(y2-y1));
    }
    cross.sort((a,b)=>a-b);
    for(let j=0;j<cross.length;j+=2)mask.fill(1,y*W+Math.max(0,Math.ceil(cross[j])),y*W+Math.min(W,Math.ceil(cross[j+1])));
  }
  return mask;
}
const rect=(l,t,r,b)=>polygon([[l,t],[r,t],[r,b],[l,b]]);
function inset(mask,pad=2){
  return mask.map((v,i)=>v&&mask[i-pad]&&mask[i+pad]&&mask[i-pad*W]&&mask[i+pad*W]?1:0);
}
function part(name,im,mask,hidden=false){
  let left=W,top=H,right=0,bottom=0;
  for(let i=0;i<W*H;i++)if(mask[i]&&im.data[i*4+3]){
    const x=i%W,y=Math.floor(i/W);
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1);
  }
  assert(right>left&&bottom>top,name);
  const imageData=pixels(right-left,bottom-top);
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=x+y*W,j=(x-left+(y-top)*imageData.width)*4;
    if(mask[i]&&im.data[i*4+3])imageData.data.set(im.data.subarray(4*i,4*i+4),j);
  }
  return {name,left,top,right,bottom,hidden,imageData};
}
function layers(){
  const master=source('maid outfit/3457_2106_17',1351,1834);
  const maid=pixels(W,H);
  for(let y=0;y<H;y++)maid.data.set(master.data.subarray(y*1351*4,(y+1)*1351*4),y*W*4);
  const normal=register(source('maid outfit/3555_2106_9',988,1557),(x,y)=>
    [(.9999986*(x+.338)-.00167*(y-.878))/1.366452,(.00167*(x+.338)+.9999986*(y-.878))/1.366452]);
  const hood=register(source('Reaper outfit/2935_2106_14',1259,1681),(x,y)=>{
    const k=Math.max(0,Math.min(1,(1100-y)/500));
    return [.916432*x-.03060*(y-475)*k+27.15,.916432*y+.03060*(x-667)*k+1.245];
  });
  const face=polygon([[550,365],[588,325],[626,301],[690,284],[785,302],[841,336],[860,420],[853,514],[803,560],[764,576],[730,601],[672,621],[653,621],[592,589],[538,552],[510,512],[496,444],[518,402]]);
  const inner=inset(face,10);
  const variant=polygon([[514,438],[543,409],[575,396],[614,404],[637,452],[657,493],[626,536],[572,543],[532,518]]);
  const eyeR=polygon([[708,460],[735,428],[784,424],[837,465],[811,506],[764,516],[727,502]]);
  const browL=rect(545,365,623,393),browR=rect(732,375,809,410);
  const mark=rect(756,515,777,545),mouth=rect(646,561,687,590);
  const features=[variant,eyeR,browL,browR,mark,mouth].map(m=>inset(m));
  const ghost=rect(1100,580,1352,1090),wisp=rect(0,1150,149,1500);
  const groups=[];
  function group(name,children,hidden=false){groups.push({name,children,hidden,opened:false})}
  const sleeves=polygon([[459,1045],[559,1042],[589,1141],[654,1366],[714,1126],[745,1033],[847,1044],[911,1549],[925,1620],[880,1652],[846,1675],[801,1695],[736,1678],[704,1725],[643,1734],[550,1721],[504,1689],[424,1647],[399,1535]]);
  const bow=polygon([[557,673],[645,716],[669,717],[773,680],[783,726],[764,803],[722,802],[768,855],[709,933],[661,786],[648,785],[598,923],[542,848],[592,806],[549,811]]);
  const head=polygon([[0,0],[1352,0],[1352,754],[1002,758],[933,748],[872,744],[813,703],[774,697],[734,663],[714,634],[708,645],[660,654],[604,643],[570,633],[578,667],[518,711],[468,742],[373,742],[0,740]]);
  const curlL=polygon([[247,377],[371,379],[396,447],[452,533],[479,645],[517,683],[532,718],[497,752],[530,807],[536,884],[451,899],[394,794],[383,735],[259,662]]);
  const curlR=polygon([[981,420],[1085,440],[1089,745],[899,742],[866,810],[829,857],[839,886],[790,912],[750,888],[788,833],[786,741],[815,688],[858,614],[887,543]]);
  const cut=[sleeves,bow,curlL,curlR,head].map(m=>inset(m));
  const useMaid=i=>!inner[i]&&!ghost[i]&&!wisp[i]&&i>=W*65;
  const layerMask=(predicate)=>Uint8Array.from({length:W*H},(_,i)=>predicate(i)?1:0);
  group('01_Maid',[
    part('Maid_Dress',maid,layerMask(i=>useMaid(i)&&!cut.some(m=>m[i]))),
    part('Maid_Sleeves',maid,sleeves),
    part('Maid_Hair',maid,layerMask(i=>useMaid(i)&&head[i]&&!cut[2][i]&&!cut[3][i]&&!cut[1][i])),
    part('Maid_Bow',maid,bow),
    part('Maid_CurlA',maid,curlL),part('Maid_CurlB',maid,curlR)
  ]);
  const hoodTop=polygon([[0,0],[W,0],[W,800],[916,802],[844,815],[831,914],[736,926],[708,859],[652,831],[609,845],[610,939],[469,923],[416,798],[0,797]]);
  const ties=polygon([[616,847],[657,846],[710,843],[769,954],[745,1011],[727,1029],[723,1344],[666,1337],[651,1210],[610,1178],[592,1017],[587,956]]);
  const near=inset(hoodTop),tieInner=inset(ties);
  const useHood=i=>!inner[i]&&i>=W*16&&!(i%W>1080&&i/W<1100)&&!(i%W<116&&i/W>1100);
  group('02_Reaper',[
    part('Reaper_Cape',hood,layerMask(i=>useHood(i)&&!near[i]&&!tieInner[i])),
    part('Reaper_Hood',hood,layerMask(i=>useHood(i)&&hoodTop[i]&&!tieInner[i])),
    part('Reaper_Ties',hood,ties)
  ],true);
  group('03_Shared',[
    part('Face_Base',maid,layerMask(i=>face[i]&&!features.some(m=>m[i]))),
    part('Brow_A',maid,browL),part('Brow_B',maid,browR),
    part('Eye_Fixed',maid,eyeR),part('Cheek_Mark',maid,mark),part('Mouth',maid,mouth)
  ]);
  // At the edge of the hood shadow only, soften the transition into the white fringe.
  const base=groups[2].children[0];
  for(let y=base.top;y<380;y++)for(let x=base.left;x<base.right;x++){
    const p=x+y*W,q=4*((y-base.top)*base.imageData.width+x-base.left)+3;
    for(let d=1;d<=9;d++)if(!face[p-d*W]||!face[p-d]||!face[p+d]){
      base.imageData.data[q]*=Math.max(d/10,(y-350)/30);break;
    }
  }
  group('04_EyeMode',[part('Eye_Normal',normal,variant),part('Eye_Split',maid,variant,true)]);
  group('05_Companion',[part('Wisp',maid,wisp),part('Ghost',maid,ghost)]);
  return groups;
}
function composite(groups,outfit,eye){
  const out=pixels(W,H),buf=out.data;
  for(const [index,g] of groups.entries()){
    if(index<2&&index!==outfit)continue;
    for(const [j,l] of g.children.entries()){
      if(index===3&&j!==eye)continue;
      const {width,height,data}=l.imageData;
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const p=4*(x+y*width),q=4*(x+l.left+(y+l.top)*W);
        if(!data[p+3])continue;
        const a=data[p+3]/255,b=buf[q+3]/255*(1-a);
        for(let k=0;k<3;k++)buf[q+k]=(a*data[p+k]+b*buf[q+k])/(a+b);
        buf[q+3]=255*(a+b);
      }
    }
  }
  return out;
}
const file=path.join(root,'production/psd/Tlipoca_v01.psd');
fs.mkdirSync(path.dirname(file),{recursive:true});
if(fs.existsSync(file)&&!process.argv.includes('--replace'))throw Error('PSD already exists. Back it up before using --replace.');
const groups=layers();
const bytes=writePsdBuffer({width:W,height:H,children:groups,imageData:composite(groups,0,0)});
const saved=readPsd(bytes,{useImageData:true});
assert.deepEqual(saved.children.map(g=>g.children.map(l=>l.name)),groups.map(g=>g.children.map(l=>l.name)));
const proof=path.join(root,'reports/proof');
fs.mkdirSync(proof,{recursive:true});
const cases=[];
for(const outfit of [0,1])for(const eye of [0,1]){
  const im=composite(saved.children,outfit,eye);
  if(!outfit&&!eye){ // Photoshop whites out semi-transparent pixels in its merged preview only.
    assert(!im.data.some((v,i)=>v!==saved.imageData.data[i]&&(i%4===3||im.data[i-i%4+3]===255)));
  }
  cases.push(im.data);
  fs.writeFileSync(path.join(proof,'state-'+outfit+eye+'.png'),PNG.sync.write(im));
}
function compare(a,b,mask){
  let diff=0,outside=0;
  for(let i=0;i<W*H;i++){
    const p=i*4;
    if([0,1,2,3].some(k=>cases[a][p+k]!==cases[b][p+k])){diff++;if(!mask[i])outside++}
  }
  assert(diff>0);assert.equal(outside,0);
  console.log('states',a,b,'changed pixels',diff,'outside allowed area',outside);
}
const eyeMask=saved.children[3].children[0];
const permitted=rect(eyeMask.left,eyeMask.top,eyeMask.right,eyeMask.bottom);
compare(0,1,permitted);compare(2,3,permitted);
const locked=rect(540,393,809,548);
const mouth=rect(646,561,687,590);
const allowed=locked.map((v,i)=>!(v||mouth[i])?1:0);
compare(0,2,allowed);compare(1,3,allowed);
fs.writeFileSync(file,bytes);
console.log('PSD',W,H,saved.children.flatMap(g=>g.children).length,'layers',bytes.length,'bytes');
