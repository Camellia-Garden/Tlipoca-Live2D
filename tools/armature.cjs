// Source for the arm rig. Author in PSD coordinates (+y down, +z towards us),
// export right-handed, metre-scale glTF. Each clip goes from rest to contact.
// Playing the track in reverse gives an uninterrupted release at any point.
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../production/model/ensemble');
const g={asset:{version:'2.0',generator:'Tlipoca • armature'},scene:0,scenes:[{nodes:[0]}],
  nodes:[{name:'Chest',children:[]}],materials:[],meshes:[],skins:[],animations:[],
  accessors:[],bufferViews:[],buffers:[]};
const bytes=[];
let offset=0;
function accessor(src,type,kind=5126,range=false){
  const data=kind===5126?Float32Array.from(src):Uint16Array.from(src);
  const n={VEC2:2,VEC3:3,VEC4:4,MAT4:16,SCALAR:1}[type];
  const a={bufferView:g.bufferViews.length,componentType:kind,count:data.length/n,type};
  if(range){
    a.min=Array(n).fill(Infinity);a.max=Array(n).fill(-Infinity);
    data.forEach((x,i)=>{const k=i%n;a.min[k]=Math.min(a.min[k],x);a.max[k]=Math.max(a.max[k],x)});
  }
  if(data.some(x=>!Number.isFinite(x)))throw Error('non-finite accessor');
  g.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.byteLength});
  const pad=(4-data.byteLength%4)%4;
  bytes.push(Buffer.from(data.buffer),Buffer.alloc(pad));offset+=data.byteLength+pad;
  return g.accessors.push(a)-1;
}
const add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,s)=>a.map(v=>v*s),sub=(a,b)=>add(a,mul(b,-1));
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),unit=a=>mul(a,1/Math.hypot(...a));
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const swing=(a,b)=>unit([...cross(a,b),1+dot(a,b)]);
const id=[0,0,0,1],Y=[0,1,0];
function product([x,y,z,w],[a,b,c,d]){
  return [w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b-y*a,w*d-x*a-y*b-z*c];
}
const inv=([x,y,z,w])=>[-x,-y,-z,w];
const rotate=(q,v)=>product(product(q,[...v,0]),inv(q)).slice(0,3);
const axis=(n,r)=>[...mul(n,Math.sin(r/2)),Math.cos(r/2)];
const roll=r=>axis(Y,r),curl=r=>axis([1,0,0],-r),fan=r=>axis([0,0,1],-r);
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const xyz=([x,y,z])=>[x/1000,-y/1000,z/1000],quat=([x,y,z,w])=>[-x,y,-z,w];
const A=336,B=398,F=A+B;
const actions=[...new Set(Object.values(require('../production/model/ensemble/reactions.json')).map(r=>r.gesture).filter(Boolean))];
const samples=40;
const timelines=accessor(Array.from({length:samples+1},(_,i)=>i/samples),'SCALAR',5126,true);
for(const name of actions)g.animations.push({name,samplers:[],channels:[]});
// Contact poses: relative to the moving shoulder, with the elbow biased out
// and below the wrist. Targets sharing a prop leave clearance for both cuffs.
function target(name,s){
  const left=s<0;
  switch(name){
    case 'shy':return [-s*49,-165,359,.90,1.68];
    case 'palms':return [s*1,-155,341,.17,2.22];
    case 'hug':return left?[-18,83,394,.31,2.36]:[-111,166,470,.37,2.31];
    case 'cat':return [-s*40,155,355,.44,2.43];
    case 'grip':return left?[-157,55,332,.74,1.84]:[-57,47,293,.86,1.99];
    case 'cuff':return left?[-188,27,305,.24,1.43]:null;
    case 'wave':return left?null:[155,-94,324,.08,.18];
    case 'vow':return left?null:[-98,93,292,.2,2.41];
    case 'book':return [s*105,205,357,.32,2.24];
    case 'blade':return left?[100,400,260,.92,1.38]:[75,75,335,.92,1.42];
  }
}
function pose(name,s,t){
  const goal=target(name,s);
  if(!goal)t=0;
  const [x,y,z,grasp,twist]=goal||[0,0,0,0,0];
  const k=Math.sin(Math.PI*t);
  // A reach goes forward first. Use an anatomical elbow pole rather than
  // rotating each sleeve through the centre of the chest.
  const wrist=[-s*92*(1-t)+t*x+s*(name==='blade'&&s<0?12:36)*k,
    (651+3*s)*(1-t)+t*y+34*Math.sin(2*Math.PI*t),(222-29*s)*(1-t)+t*z+239*k];
  const radial=unit(wrist),len=Math.min(A+B-2,Math.hypot(...wrist));
  const pole=[s*(.055+.15*k+.355*t),1,-.88+.77*t];
  const down=unit(sub(pole,mul(radial,dot(radial,pole))));
  const along=(A*A-B*B+len*len)/(2*len);
  const elbow=add(mul(radial,along),mul(down,Math.sqrt(A*A-along*along)));
  const u=unit(elbow),v=unit(sub(mul(radial,len),elbow));
  const shoulder=swing(Y,u),bend=product(product(inv(shoulder),swing(u,v)),shoulder);
  const result={Upper:shoulder,Forearm:bend,offset:{}};
  const half=Math.acos(Math.min(1,bend[3])),hinge=unit(bend.slice(0,3));
  // Place the bend rings on a tangent arc. Keeping their centres at a
  // single point pinches the inside of the sleeve when the arm straightens.
  for(let i=1;i<8;i++){
    const f=i/8;
    result['Elbow'+i]=axis(hinge,2*half*f);
    const vLocal=rotate(bend,Y);
    const pos=add(mul(Y,A-86*(1-f)**2),mul(vLocal,86*f*f));
    result.offset['Elbow'+i]=xyz(pos);
  }
  const flex=.88+(grasp-.88)*ease((t-.055)/.81);
  const turn=s*(.58+(twist-.58)*ease(t));
  const wave=name==='wave'&&t>0;
  const reaching=(name==='grip'||name==='cuff')&&s<0;
  const tilt=reaching ? .59 : name==='book' ? .09 : name==='hug' ? .46 : .23;
  const hand=product(product(curl(-.16*(1-t)-.30*k),roll(turn)),product(curl(-.06-.11*k),fan(s*(wave ? .29 : tilt)*t)));
  result.Wrist=hand;
  for(let i=0;i<4;i++){
    const grip=flex*(.87+.075*i);
    const spread=(1.5-i)*s*(.045+(wave ? .125 : .057)*t)*(1-flex);
    result['Finger'+i]=product(fan(-spread),curl(grip*1.17+.035));
    result['Middle'+i]=curl(grip*1.46);
    result['Tip'+i]=curl(grip*.87);
  }
  result.Thumb=product(fan(-s*(.68-.53*flex)),curl(.28+.7*flex));
  result.ThumbTip=product(fan(s*(.28+.87*flex)),curl(.16+.34*flex));
  return result;
}
for(const [name,color] of [['Pleats',[.94,.93,.94]],['Frill',[1,.61,.66]],['Skin',[1,.91,.88]],['Lining',[.30,.15,.16]],['Piping',[.46,.26,.3]]]){
  g.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],roughnessFactor:1,metallicFactor:0},doubleSided:true});
}
function arm(s){
  const label=s<0?'R':'L',root=[664+s*166,951,0];
  const bones={},centres=[],local={},joints=[],matrices=[];
  function joint(name,parent,pos){
    const centre=add(root,pos),[x,y,z]=xyz(centre);
    const i=joints.length;
    local[name]=i;centres[i]=pos;
    const node={name:name+'.'+label,translation:xyz(parent?sub(pos,centres[local[parent]]):centre)};
    bones[name]=g.nodes.push(node)-1;
    (g.nodes[parent?bones[parent]:0].children??=[]).push(bones[name]);
    joints.push(bones[name]);
    matrices.push(1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1);
    return i;
  }
  const upper=joint('Upper',null,[0,0,0]),fore=joint('Forearm','Upper',[0,A,0]);
  for(let i=1;i<8;i++)joint('Elbow'+i,'Upper',[0,A-86+21.5*i,0]);
  const hand=joint('Wrist','Forearm',[0,F,0]);
  const neutral=pose('',s,0);
  const mesh={weights:[1],extras:{targetNames:['Drape']},name:'Sleeve & hand.'+label,primitives:[]};
  const surfaces=g.materials.map(()=>({pos:[],norm:[],drape:[],drapeNormals:[],uv:[],idx:[],bones:[],weights:[]}));
  // Invert the neutral joint transforms once. The drape is a glTF morph
  // in bind space, so it moves with the skin even during the first lift.
  const rest=Object.keys(bones).map((name,i)=>{
    const q=i===upper?neutral.Upper:product(neutral.Upper,neutral[name]);
    const offset=neutral.offset[name];
    const rel=offset?[offset[0]*1000,-offset[1]*1000,offset[2]*1000]:centres[i];
    return {q,origin:add(root,rotate(neutral.Upper,rel))};
  });
  function drape(y,r,b,a,frill){
    // Measurements of the vertical sleeves in the 1352 x 1770 portrait.
    // The near (screen-left) panel overlaps the other across the apron.
    const t=Math.min(1,Math.max(0,(y-88)/(F-95)));
    const f=crease(a),c=Math.cos(a),z=Math.sin(a);
    const hanging=frill||y>F-11;
    const width=54+103*t,mid=664+s*(154-54*t)-7*t;
    const radius=hanging?width*r/142:width;
    const edge=37*z+14*Math.abs(z)+12*f-12*s*c;
    const span=radius*(1+(.005+.018*t)*f);
    const depth=(1-t)*18+t*(253-48*s)+(55+48*t)*z*(hanging?r/142:1);
    const x=mid+span*c;
    const h=y+951-109*t*t+(edge+6)*t**4;
    const position=[root[0]+(x-root[0])*(1-depth/5600),951+(h-951)*(1-depth/5600),depth];
    const {q,origin}=rest[b];
    const bind=add(add(root,centres[b]),rotate(inv(q),sub(position,origin)));
    const normal=rotate(inv(q),unit([c,-.16*t,z*(1+.54*t)]));
    return {bind,normal};
  }
  // A ring can carry two joint weights. The uncut surface passes through
  // seven corrective rotations around the elbow, even at full flexion.
  function loft(material,N,rows){
    const m=surfaces[material],start=m.pos.length/3;
    for(const [r,ring] of rows.entries())for(let j=0;j<=N;j++){
      const a=j/N*Math.PI*2,c=Math.cos(a),sn=Math.sin(a);
      const [x,y,z,rx,rz,b,b2=b,w=0,slope=0]=ring(a,c,sn);
      const point=add(root,[x+rx*c,y,z+rz*sn]),normal=unit([c,slope,sn*rx/rz]);
      m.pos.push(...xyz(point));
      m.norm.push(...normal);
      if(material===2){
        m.drape.push(0,0,0);m.drapeNormals.push(0,0,0);
      }else{
        const shape=drape(ring.height,ring.radius,b,a,material!==0);
        m.drape.push(...xyz(sub(shape.bind,point)));
        m.drapeNormals.push(...sub([shape.normal[0],-shape.normal[1],shape.normal[2]],normal));
      }
      m.uv.push(j/N,(y-F)/400);
      const influence=b===b2?0:w;
      m.bones.push(b,influence?b2:0,0,0);m.weights.push(1-influence,influence,0,0);
      const v=start+r*(N+1)+j;
      if(r&&j)m.idx.push(v-N-2,v-N-1,v-1,v-1,v-N-1,v);
    }
  }

  const crease=a=>Math.cos(9*a+.35*Math.sin(4*a));
  function sleeve(y,r,b,slope=0,flute=0,hem=0){
    const ring=a=>{
      const f=crease(a+.026*Math.sin(y*.007)),radius=r+flute*f;
      // The forearm hangs in a broad, flattened bell. A round cylinder
      // makes the frill look like a small tight tube in a frontal view.
      const aspect=1-.25*ease((y-A)/B);
      return [0,y+hem*f,0,radius,radius*aspect,b,b,0,slope];
    };
    return Object.assign(ring,{height:y,radius:r});
  }
  const tube=[sleeve(-18,58,upper),sleeve(80,61,upper,.05,1.2),sleeve(149,72,upper,.1,2),
    sleeve(A-86,84,upper,.09,2)];
  for(let j=1;j<8;j++)tube.push(sleeve(A-86+j*21.5,84+j*.75+3*Math.sin(j*Math.PI/8),local['Elbow'+j],0,1));
  tube.push(sleeve(A+86,90,fore,.10,2),
    sleeve(A+175,103,fore,.15,3),sleeve(F-159,116,fore,.17,4,1),
    sleeve(F-96,128,fore,.18,4,3),sleeve(F-44,138,fore,.18,5,6),sleeve(F-7,142,fore,.18,5,10));
  loft(0,72,tube);
  loft(4,72,[sleeve(F-9,142.8,fore,.18,5,10),sleeve(F-6,142.8,fore,.18,5,10)]);
  loft(1,72,[sleeve(F-42,110,fore,0,5),sleeve(F-9,119,fore,.19,7,3),
    sleeve(F+20,130,fore,.20,7,7),sleeve(F+55,142,fore,.24,8,8)]);
  loft(3,72,[sleeve(F-7,142,fore,0,5,10),sleeve(F-21,106,fore,0,5,4)]);
  loft(3,72,[sleeve(F+55,142,fore,0,8,8),sleeve(F+43,120,fore,0,8,5),
    sleeve(F+22,72,fore,0,6,1),sleeve(F+17,39,fore,0,4,1),sleeve(F+6,10,fore,0,1)]);
  function skin(y,x,z,rx,rz,b,b2=b,w=0,slope=0){
    return ()=>[x,F+y,z,rx,rz,b,b2,w,slope];
  }
  loft(2,32,[skin(-65,0,0,26,24,fore),skin(-5,0,0,30,23,fore,hand,.55),
    skin(25,0,0,37,25,hand),skin(49,0,0,44,23,hand),skin(75,0,0,44,19,hand),
    skin(87,0,0,39,14,hand),skin(94,0,0,5,4,hand)]);
  for(let i=0;i<5;i++){
    const thumb=i===4,x=thumb?-s*31:(i-1.5)*s*21,y=thumb?33:[76,80,78,71][i];
    const len=[82,90,82,67,64][i],r=[11.8,11.8,11.3,10.3,14][i];
    const a=thumb?'Thumb':'Finger'+i,b=thumb?'ThumbTip':'Middle'+i;
    const j=joint(a,'Wrist',[x,F+y,0]),k=joint(b,a,[x,F+y+len*.45,0]);
    const l=thumb?k:joint('Tip'+i,b,[x,F+y+len*.76,0]);
    const ring=(t,size,h,h2=h,w=0,slope=0)=>skin(y+len*t,x,0,r*size,r*size*1.07,h,h2,w,slope);
    loft(2,12,[ring(-.16,1.15,hand,j,.52),ring(.12,1,j),ring(.38,.96,j),ring(.45,.99,j,k,.5),
      ring(.55,.92,k),ring(.76,.84,k,l,.5),ring(.87,.72,l),ring(.96,.51,l,l,0,-.45),ring(1,.035,l,l,0,-1)]);
  }
  for(const [material,m] of surfaces.entries()){
    const a={POSITION:accessor(m.pos,'VEC3',5126,true),NORMAL:accessor(m.norm,'VEC3'),
      TEXCOORD_0:accessor(m.uv,'VEC2'),JOINTS_0:accessor(m.bones,'VEC4',5123),WEIGHTS_0:accessor(m.weights,'VEC4')};
    const targets=[{POSITION:accessor(m.drape,'VEC3',5126,true),NORMAL:accessor(m.drapeNormals,'VEC3')}];
    mesh.primitives.push({material,attributes:a,indices:accessor(m.idx,'SCALAR',5123),targets});
  }
  const skinIndex=g.skins.push({joints,skeleton:bones.Upper,inverseBindMatrices:accessor(matrices,'MAT4')})-1;
  const meshNode=g.nodes.push({name:mesh.name,skin:skinIndex,mesh:g.meshes.push(mesh)-1})-1;
  g.scenes[0].nodes.push(meshNode);
  for(const name of Object.keys(bones)){
    const node=g.nodes[bones[name]];
    node.rotation=quat(neutral[name]);
    if(neutral.offset[name])node.translation=neutral.offset[name];
  }
  for(const clip of g.animations){
    const poses=Array.from({length:samples+1},(_,i)=>pose(clip.name,s,i/samples));
    const drapeKeys=poses.map((_,i)=>target(clip.name,s)?1-ease(i/samples/.55):1);
    const sampler=clip.samplers.push({input:timelines,output:accessor(drapeKeys,'SCALAR'),interpolation:'LINEAR'})-1;
    clip.channels.push({sampler,target:{path:'weights',node:meshNode}});
    for(const [key,node] of Object.entries(bones)){
      const rotations=poses.map(p=>quat(p[key]));
      for(let i=1;i<rotations.length;i++)if(dot(rotations[i],rotations[i-1])<0)rotations[i]=mul(rotations[i],-1);
      const sampler=clip.samplers.push({input:timelines,output:accessor(rotations.flat(),'VEC4'),interpolation:'LINEAR'})-1;
      clip.channels.push({sampler,target:{path:'rotation',node}});
      if(neutral.offset[key]){
        const output=accessor(poses.flatMap(p=>p.offset[key]),'VEC3');
        const k=clip.samplers.push({input:timelines,output,interpolation:'LINEAR'})-1;
        clip.channels.push({sampler:k,target:{path:'translation',node}});
      }
    }
  }
}
arm(-1);arm(1);
for(const mesh of g.meshes)for(const {attributes,indices,targets} of mesh.primitives){
  g.bufferViews[g.accessors[indices].bufferView].target=34963;
  for(const a of [...Object.values(attributes),...Object.values(targets[0])])g.bufferViews[g.accessors[a].bufferView].target=34962;
}
g.buffers.push({uri:'data:application/octet-stream;base64,'+Buffer.concat(bytes).toString('base64'),byteLength:offset});
fs.writeFileSync(path.join(dir,'Arms.gltf'),JSON.stringify(g)+'\n');
console.log(g.skins.map(s=>s.joints.length),actions,offset);
