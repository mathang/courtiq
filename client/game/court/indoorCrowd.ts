import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Four rear rows and three side rows share their riser positions with the arena bowl. */
function seatsInBowl() {
  const seats: Array<{ x: number; y: number; z: number; yaw: number; id: number }> = [];
  const seat = (x: number, y: number, z: number, yaw: number) =>
    seats.push({ x, y, z, yaw, id: seats.length });
  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 12; i++) {
        const x = side * (1.94 + i * .77);
        seat(x, row * .57, -9.7 - row * 1.02, -x * .011);
      }
    }
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 18; i++) {
        const z = -6.6 + .78 * i + (i >= 9 ? .68 : 0);
        seat(side * (10 + row * .95), row * .57, z, -side * (Math.PI / 2 + z * .013));
      }
    }
  }
  return seats;
}

function noise(value: number): number {
  const n = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return n - Math.floor(n);
}

type Point = [number, number, number];
type Finish = 'fixed'|'shirt'|'skin'|'hair'|'denim'|'accent'|'face'|'jersey';
const finishes: Finish[] = ['fixed','shirt','skin','hair','denim','accent','face','jersey'];
interface Piece { geometry: THREE.BufferGeometry; color: number; finish: Finish; bone: number }

/** Oval horizontal rings produce a jaw, a nipped-in waist and a shoulder yoke at game scale. */
function rings(profile: Array<[number, number, number, number]>, segments = 10): THREE.BufferGeometry {
  const p: number[] = [], indices: number[] = [];
  profile.forEach(([y,rx,rz,z]) => {
    for (let i = 0; i < segments; i++) {
      const a = i * 2 * Math.PI / segments;
      p.push(rx * Math.cos(a), y, z + rz * Math.sin(a));
    }
  });
  for (let j = 1; j < profile.length; j++) for (let i = 0; i < segments; i++) {
    const a = (j-1)*segments+i, b=(j-1)*segments+(i+1)%segments;
    indices.push(a,a+segments,b,b,a+segments,b+segments);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
function shape(simple=false) {
  const pieces: Piece[] = [];
  const add = (g: THREE.BufferGeometry, color: number, finish: Finish, bone: number) =>
    pieces.push({geometry:g,color,finish,bone});
  const link = (a: Point,b: Point,ra: number,rb: number,color: number,finish: Finish,bone: number) => {
    const from = new THREE.Vector3(...a), to=new THREE.Vector3(...b), axis = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(rb,ra,axis.length(),simple?5:7);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()));
    const mid = from.add(to).multiplyScalar(.5);
    add(g.translate(mid.x,mid.y,mid.z),color,finish,bone);
  };
  const blob = (a: Point,size: Point,color:number,finish:Finish,bone:number) => {
    const g=new THREE.SphereGeometry(1,simple?5:7,simple?3:4).scale(...size).translate(...a);
    add(g,color,finish,bone);
  };
  const box = (a:Point,size:Point,color:number,finish:Finish,bone:number,rot=0) => {
    add(new THREE.BoxGeometry(...size).rotateZ(rot).translate(...a),color,finish,bone);
  };
  const finish = () => {
    const geos = pieces.map(({geometry:g,color,finish,bone}) => {
      if (g.index === null) throw new Error('Expected indexed spectator geometry');
      g.deleteAttribute('uv');
      const n = g.getAttribute('position').count, tint = new THREE.Color(color);
      const paint = new Float32Array(n*3), parts = new Float32Array(n*2);
      for (let i=0;i<n;i++) {
        tint.toArray(paint,i*3);
        parts[i*2] = finishes.indexOf(finish);
        parts[i*2+1] = bone;
      }
      g.setAttribute('color',new THREE.BufferAttribute(paint,3));
      g.setAttribute('fanPart',new THREE.BufferAttribute(parts,2));
      return g;
    });
    const merged = mergeGeometries(geos);
    geos.forEach(g=>g.dispose());
    return merged;
  };
  return {add,link,blob,box,finish};
}

const shoulderY = 1.07;
const elbowY = .80;
/** The seated hip stays planted while the torso leans and two-joint arms rise or clap. */
function spectator(style: number, simple: boolean) {
  const s=shape(simple), white=0xffffff, sole=0xe2ddd1;
  const chest = style === 1 || style === 3 ? .193 : .218;
  s.add(rings([[.46,.125,.105,0],[.51,.174,.135,0],[.71,.158,.122,.016],
    [.91,chest,.142,.032],[1.014,chest*.94,.125,.023],[1.055,.135,.096,.023],[1.085,.075,.080,.022]],simple?6:10),white,style===1||style===4?'jersey':'shirt',1);
  s.link([0,1.048,.023],[0,1.18,.036],.066,.058,white,'skin',1);
  // The face, ears, hair and cap share a separate neck pivot for glances into the lane.
  const head=6;
  s.add(rings([[1.112,.032,.036,.065],[1.138,.067,.079,.057],[1.173,.090,.099,.045],
    [1.228,.108,.103,.035],[1.278,.109,.103,.029],[1.326,.089,.089,.024],
    [1.357,.038,.053,.024]],simple?7:12),white,'face',head);
  const cap = style===0 || style===5;
  if (cap) {
    s.add(rings([[1.265,.109,.106,.016],[1.293,.109,.105,.016],[1.31,.079,.078,.015]],
      simple?7:12),white,'hair',head);
  } else {
    s.add(rings([[1.275,.111,.108,.019],[1.323,.111,.106,.017],
      [1.363,.081,.084,.017],[1.383,.006,.012,.014]],simple?7:12),white,'hair',head);
  }
  if (!simple) {
    s.blob([0,1.217,.132],[.017,.022,.017],0xf5e5d9,'skin',head);
    for (const side of [-1,1]) s.blob([.106*side,1.224,.022],[.018,.029,.018],white,'skin',head);
  }
  if (cap) {
    s.add(rings([[1.283,.119,.117,.024],[1.331,.111,.107,.018],
      [1.372,.081,.082,.018],[1.387,.003,.013,.02]],simple?7:11),0xe0e5e7,'shirt',head);
    s.blob([0,1.285,.146],[.100,.010,.090],white,'shirt',head);

  } else if (style===1) {
    s.blob([0,1.345,-.083],[.076,.081,.074],white,'hair',head);
    s.blob([-.064,1.294,.075],[.054,.025,.038],white,'hair',head);
  } else if (style===2) {
    if(simple) s.blob([0,1.329,.015],[.125,.092,.115],white,'hair',head);
    else for(let i=0;i<8;i++) {
      const angle=i*Math.PI/4;
      s.blob([.081*Math.cos(angle),1.321+.012*Math.cos(angle*3),.02+.077*Math.sin(angle)],
        [.052,.065,.054],white,'hair',head);
    }
  } else if (style===3) {
    s.blob([0,1.20,-.051],[.113,.164,.076],white,'hair',head);
    s.blob([-.090,1.239,.013],[.038,.110,.049],white,'hair',head);
  } else {
    s.blob([-.035,1.339,.061],[.095,.045,.063],white,'hair',head);
  }
  for (const side of [-1,1]) {
    const x=side*.112, d=style%3===0 && side===1?.045:0;
    // The upper leg rests on the seat pan, the lower leg drops to the tread.
    s.link([x,.48,0],[side*.16,.468,.345+d],.107,.08,white,'denim',8);
    s.link([side*.16,.468,.345+d],[side*.165,.102,.314+d],.078,.045,white,'denim',0);
    s.blob([side*.165,.078,.371+d],[.066,.054,.12],0xdddfd6,'fixed',0);
    if (!simple) s.box([side*.165,.037,.378+d],[.127,.025,.185],sole,'fixed',0);
    const upper=side<0?2:4, fore=upper+1;
    s.blob([side*.196,1.006,.043],[.078,.080,.084],white,'shirt',upper);
    s.link([side*.201,1.012,.042],[side*.233,.917,.085],.073,.062,white,'shirt',upper);
    s.link([side*.232,.917,.085],[side*.247,elbowY,.14],.054,.049,
      white,style===0||style===3?'shirt':'skin',upper);
    s.link([side*.247,elbowY,.14],[side*.182,.754,.343],.050,.034,white,
      style===0||style===3?'shirt':'skin',fore);
    s.blob([side*.167,.748,.351],[.043,.036,.061],white,'skin',fore);
    if (!simple) {
      s.link([side*.088,1.058,.111],[side*.011,1.006,.166],.012,.012,white,'accent',1);
    }
  }
  if (style===2||style===5) {
    // A knitted home scarf drapes down the chest, with contrasting woven end stripes.
    s.link([-.065,1.074,.128],[-.104,.791,.171],.033,.031,white,'accent',1);
    s.link([.065,1.074,.128],[.107,.85,.185],.033,.03,white,'accent',1);
    if (!simple) for (const y of [.80,.82,.864,.886])
      s.box([y<.84?-.105:.107,y,y<.84?.198:.211],[.053,.012,.012],0xd8ece1,'fixed',1);
  }
  if(style===5){
    // Felt pennants use the right hand's transform. Only a few holders bring one into each bay.
    s.link([.167,.744,.355],[.30,1.13,.36],.007,.006,0xd7b080,'fixed',7);
    // Sewn strips follow the felt all the way out to the tip. Separate reverse faces keep
    // the normal continuous when the supporter turns the pennant toward the other stand.
    const edge=(u:number,v:number):Point=>[
      .247+v*.053+(.716-.247-v*.053)*u, .99+v*.14+(1.069-.99-v*.14)*u,
      .36+.010*Math.sin(u*5.4),
    ];
    for(let i=0;i<6;i++){
      const a=i/6,b=(i+1)/6,tl=edge(a,1),bl=edge(a,0),tr=edge(b,1),br=edge(b,0);
      const points=[...tl,...bl,...tr,...br,...tl,...bl,...tr,...br];
      const cloth=new THREE.BufferGeometry();
      cloth.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
      cloth.setIndex([0,1,2,2,1,3,6,5,4,7,5,6]);cloth.computeVertexNormals();
      s.add(cloth,i===1||i===3?0x29696b:0xf0c06f,'fixed',7);
    }
  }
  return s.finish();
}

function seating() {
  const s = shape(true);
  // Stadium bucket seats with contoured backs, a lip and steel cantilever brackets.
  s.blob([0,.46,-.025],[.263,.046,.215],0x235164,'fixed',0);
  s.add(rings([[.44,.214,.041,-.180],[.56,.248,.043,-.212],[.79,.259,.042,-.254],
    [.842,.227,.044,-.259],[.85,.17,.033,-.258]],10),0x345c69,'fixed',0);
  s.box([0,.30,-.117],[.19,.29,.08],0x14252c,'fixed',0);
  return s.finish();
}

const shirts = [0x155269,0x185a64,0x283842,0xfbcd65,0xb6863e,0xe4ddcc,
  0x585d62,0x425970,0x753f45,0x718580,0x218484,0x8e6153,0xdbb76e];
const skins = [0x6e432f,0x86533a,0xa66b4c,0xbd8261,0xcb926c,0xdaa57e,0xe8b296,0xf1c6a6];
const hair = [0x29221f,0x211e1d,0x46332a,0x5e4738,0x846042,0xb5996d,0x959998];
const jeans = [0x25323e,0x343d4e,0x414b50,0x645844,0x2e3435];
function crowdFaces() {
  const size=128,count=6,canvas=document.createElement('canvas');
  canvas.width=size*count;canvas.height=size*2;
  const ctx=canvas.getContext('2d')!;
  for (const cheering of [false,true]) for(let i=0;i<count;i++){
    ctx.save();ctx.translate(i*size,cheering?size:0);
    for(const side of [-1,1]){
      const x=64+side*24, y=53+(i%3===0?2:0)+side*(i%3-1);
      ctx.save();ctx.translate(x,y);ctx.scale(side,1);
      ctx.lineCap='round';ctx.lineJoin='round';
      ctx.strokeStyle='rgba(51,34,30,.84)';ctx.lineWidth=3.7;
      ctx.beginPath();ctx.moveTo(-8,-8);ctx.quadraticCurveTo(1,-12-(i%2)*2-(cheering?3:0),12,-8-(cheering?2:0));ctx.stroke();
      ctx.beginPath();ctx.moveTo(-7,0);ctx.quadraticCurveTo(1,-5.5,10,-.3);
      ctx.quadraticCurveTo(2,5,-7,0);ctx.fillStyle='#c4b6a5';ctx.fill();
      ctx.beginPath();ctx.arc(1,.1,2.8,0,2*Math.PI);ctx.fillStyle='#392c22';ctx.fill();
      ctx.beginPath();ctx.moveTo(-7,0);ctx.quadraticCurveTo(1,-5.0,10,-.3);
      ctx.strokeStyle='#47312a';ctx.lineWidth=2.4;ctx.stroke();
      ctx.fillStyle='rgba(255,250,229,.85)';ctx.fillRect(0,-1.3,1.4,1.4);
      ctx.restore();
    }
    ctx.lineWidth=2.8;ctx.lineCap='round';ctx.strokeStyle='rgba(91,48,42,.77)';
    const y=90+(i%2)*2,smile=[3,5,1,-1,6,2][i];
    ctx.beginPath();ctx.moveTo(52,y);ctx.quadraticCurveTo(64,y+smile,75,y-1);ctx.stroke();
    if(cheering){
      ctx.fillStyle='#623e36';ctx.beginPath();
      ctx.moveTo(52,y-2);ctx.quadraticCurveTo(64,y-6,75,y-3);
      ctx.quadraticCurveTo(66,y+19-(i%3)*2,56,y+7);ctx.closePath();ctx.fill();
      ctx.fillStyle='#d4c3ac';ctx.beginPath();ctx.moveTo(54,y-2);
      ctx.quadraticCurveTo(64,y-5,73,y-3);ctx.quadraticCurveTo(65,y+2,55,y+1);ctx.closePath();ctx.fill();
    }else if(i===1||i===4){
      ctx.beginPath();ctx.moveTo(54,y+1);ctx.quadraticCurveTo(64,y+9,73,y);
      ctx.closePath();ctx.fillStyle='#784b48';ctx.fill();
    }
    ctx.restore();
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}
function jerseyNumbers() {
  const tile=96, numbers=['3','12','17','24','32','41','6','9'];
  const c=document.createElement('canvas');c.width=tile*numbers.length;c.height=tile;
  const ctx=c.getContext('2d')!;
  ctx.fillStyle='#e3decc';ctx.textAlign='center';ctx.textBaseline='middle';
  numbers.forEach((n,i)=>{
    ctx.save();ctx.translate(tile*(i+.5),tile/2);
    ctx.font='bold 12px Arial, sans-serif';ctx.fillText('COAST',0,-24);
    ctx.font='bold 45px Arial, sans-serif';ctx.fillText(n,0,4);ctx.restore();
  });
  const texture=new THREE.CanvasTexture(c); texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
function fanMaterial() {
  const uniforms={uCrowdTime:{value:0},uCrowdResponse:{value:0},uCrowdMotion:{value:1},uCrowdFire:{value:0},uCrowdCalm:{value:0},uFanFace:{value:crowdFaces()},uFanJersey:{value:jerseyNumbers()}};
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91,metalness:0});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
attribute vec2 fanPart;
attribute vec3 fanTop;
attribute vec3 fanSkin;
attribute vec3 fanHair;
attribute vec3 fanPants;
attribute vec2 fanSeed;
uniform float uCrowdTime, uCrowdResponse, uCrowdMotion, uCrowdFire, uCrowdCalm;
varying vec3 vFanFace;
varying vec3 vFanChest;
varying float vCheerFace;
mat2 fanRot(float a) { float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
`).replace('#include <color_vertex>',`#include <color_vertex>
float cloth=fanPart.x;
if((cloth>.5 && cloth<1.5)||cloth>6.5) vColor.xyz*=fanTop;
else if(cloth<2.5 && cloth>1.5) vColor.xyz*=fanSkin;
else if(cloth<3.5 && cloth>2.5) vColor.xyz*=fanHair;
else if(cloth<4.5 && cloth>3.5) vColor.xyz*=fanPants;
else if(cloth>5.5) vColor.xyz*=fanSkin;
else if(cloth>4.5) vColor.xyz*=mix(vec3(.07,.40,.42),vec3(.95,.62,.14),step(.45,fanSeed.y));
float depthFalloff=smoothstep(-.1,1.8,instanceMatrix[3].y);
float pool=.97+.045*sin(instanceMatrix[3].x*.72+instanceMatrix[3].z*.34);
vColor.xyz*=pool*mix(vec3(.72,.76,.78),vec3(.37,.42,.46),depthFalloff);
`).replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
float bone=fanPart.y==7.?5.:fanPart.y;
vec2 faceUv=clamp(vec2(position.x/.218+.5,(position.y-1.109)/.245),.005,.995);
vFanFace=vec3((faceUv.x+floor(fanSeed.y*6.))/6.,faceUv.y,
  abs(fanPart.x-6.)<.1?smoothstep(.03,.72,normal.z):0.);
vec2 chestUv=vec2(position.x/.26+.5,(position.y-.75)/.27);
vFanChest=vec3((clamp(chestUv.x,.005,.995)+floor(fract(fanSeed.y*2.73)*8.))/8.,clamp(chestUv.y,.005,.995),
 fanPart.x>6.5&&all(greaterThan(chestUv,vec2(0.)))&&all(lessThan(chestUv,vec2(1.)))?smoothstep(.25,.8,normal.z):0.);
float side=bone<3.5?-1.:1.;
float phase=fanSeed.x*6.28318;
float beat=uCrowdTime*(1.6+fanSeed.y*.8)+phase;
float lag=.08+.45*fanSeed.x;
float response=smoothstep(lag,lag+.34,uCrowdResponse)*(1.-smoothstep(1.05+lag,2.2+lag,uCrowdResponse));
// The score cue fires on Feedback entry. Spectators finish that reaction while conversations quieten.
float cheer=response * uCrowdMotion;
// The first rows rise in pairs on alternating beats; knees pivot above planted shoes.
vec3 seatAnchor=instanceMatrix[3].xyz;
float frontRow=1.-smoothstep(.14,.47,seatAnchor.y);
float pair=floor((abs(seatAnchor.x)+abs(seatAnchor.z))/.77+.5);
float alternating=mod(pair,2.);
float bankLag=.10+.16*(.5+.5*sin(seatAnchor.x*.54+seatAnchor.z*.22));
float clock=uCrowdResponse-bankLag-.18*alternating;
float rowBeat=smoothstep(0.,.26,clock)*(1.-smoothstep(.62,1.28,clock))*frontRow*uCrowdMotion;
float standAngle=rowBeat*(.58-.20*alternating);
vCheerFace=cheer;
float home=fanSeed.y;
float clap=sin(beat*3.1);
float individual=(side<0.?home:fract(home*3.73));
float rise=max(cheer*mix(.42,2.62,smoothstep(.18,.76,individual)),rowBeat*(side>.0?2.62:1.18));
float idle=sin(beat*.76)*.030*uCrowdMotion;
float profile=floor(fanSeed.x*5.);
float favored=step(.5,individual);
float think=step(abs(profile-1.),.1)*favored;
float crossed=step(abs(profile-2.),.1);
float chat=step(abs(profile-3.),.1);
float ready=step(abs(profile-4.),.1);
float bodyMotion=(1.-uCrowdCalm)*uCrowdMotion;
float gesture=chat*favored*(.12+.35*(.5+.5*sin(beat*.54)))*bodyMotion;
float upperX=mix(-.18*home-.18*crossed-.69*think-gesture-.12*ready,-rise,cheer)
      + idle - uCrowdFire*.17*individual*bodyMotion;
float upperZ=side*(cheer*(.21+.14*individual)+idle+.05*favored);
float foreX=mix(-.15*home-.83*crossed-1.20*think-.28*chat*favored,-.30-(.5+.5*clap)*.24,cheer)-idle;
float foreZ=-side*cheer*(1.-smoothstep(.18,.76,individual))*(.68+.35*clap);
float foreYaw=side*(.40*home+1.23*crossed+.30*think+.53*chat*favored)*(1.-cheer);
float torsoTurn=(fanSeed.x-.5)*.14+chat*(home-.5)*.33+idle*chat;
float headTurn=(home-.5)*.70 + chat*(home>.5?1.:-1.)*(.28+.23*sin(beat*.31)*bodyMotion);
float headNod= .09*think-.09*ready +.042*sin(beat*.79)*bodyMotion;
float lean=(idle*.8+cheer*.09)+.035*home+.19*ready+.12*think;
if(bone==6.) { objectNormal.xz=fanRot(headTurn)*objectNormal.xz;objectNormal.yz=fanRot(headNod)*objectNormal.yz; }
if(bone>1.5 && bone<5.5){
  if(bone==3. || bone==5.) objectNormal.xz=fanRot(foreYaw)*objectNormal.xz;
  if(bone==3. || bone==5.) {objectNormal.yz=fanRot(foreX)*objectNormal.yz;objectNormal.xy=fanRot(foreZ)*objectNormal.xy;}
  objectNormal.yz=fanRot(upperX)*objectNormal.yz;
  objectNormal.xy=fanRot(upperZ)*objectNormal.xy;
}
if(bone==8.) objectNormal.yz=fanRot(standAngle)*objectNormal.yz;
if(bone>.5 && bone<7.) { objectNormal.yz=fanRot(lean)*objectNormal.yz;objectNormal.xz=fanRot(torsoTurn)*objectNormal.xz; }
`).replace('#include <begin_vertex>',`#include <begin_vertex>
if(fanPart.y==7.) {
  float clothTip=smoothstep(.30,.72,position.x);
  transformed.z+=clothTip*(.011+.022*cheer)*sin(beat*3.1-position.x*11.)*uCrowdMotion;
}
if(bone==6.) {
  vec3 neck=vec3(0.,1.129,.035);
  transformed-=neck;transformed.xz=fanRot(headTurn)*transformed.xz;transformed.yz=fanRot(headNod)*transformed.yz;transformed+=neck;
}
if(bone>1.5 && bone<5.5){
  if(bone==3. || bone==5.) {
    vec3 elbow=vec3(side*.247,.80,.14);
    transformed-=elbow; transformed.xz=fanRot(foreYaw)*transformed.xz; transformed.yz=fanRot(foreX)*transformed.yz; transformed.xy=fanRot(foreZ)*transformed.xy; transformed+=elbow;
  }
  vec3 shoulder=vec3(side*.205,1.07,.03);
  transformed-=shoulder; transformed.yz=fanRot(upperX)*transformed.yz; transformed.xy=fanRot(upperZ)*transformed.xy; transformed+=shoulder;
}
if(bone==8.) {
  vec2 knee=vec2(.468,.355);
  transformed.yz=knee+fanRot(standAngle)*(transformed.yz-knee);
}
if(bone>.5 && bone<7.){ transformed.y-=.48; transformed.yz=fanRot(lean)*transformed.yz; transformed.y+=.48;transformed.xz=fanRot(torsoTurn)*transformed.xz;
  transformed.yz+=vec2(.355*sin(standAngle),.355*(1.-cos(standAngle)));
}
if(fanPart.y==7. && fanSeed.y<.54) transformed=vec3(0.);
`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
uniform sampler2D uFanFace;
uniform sampler2D uFanJersey;
varying vec3 vFanFace;
varying vec3 vFanChest;
varying float vCheerFace;
`).replace('#include <color_fragment>',`#include <color_fragment>
if(vFanFace.z>.001){
 vec2 uv=vec2(vFanFace.x,vFanFace.y*.5);
 vec4 attentive=texture2D(uFanFace,uv+vec2(0.,.5));
 vec4 scoring=texture2D(uFanFace,uv);
 vec4 details=mix(attentive,scoring,vCheerFace);
 diffuseColor.rgb=mix(diffuseColor.rgb,details.rgb,details.a*vFanFace.z);
}
if(vFanChest.z>.001){vec4 ink=texture2D(uFanJersey,vFanChest.xy);diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb*.66,ink.a*vFanChest.z);}
`);
  };
  return {material,uniforms};
}

export function createIndoorCrowd(lowQuality: boolean) {
  const group=new THREE.Group();
  group.name='Home supporters and moulded stadium seats';
  const seats=seatsInBowl();
  const chair=new THREE.InstancedMesh(seating(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78}),seats.length);
  const transform=new THREE.Object3D();
  const paintMatrix=(x:number,y:number,z:number,yaw:number,w:number,h:number)=>{
    transform.position.set(x,y,z); transform.rotation.y=yaw; transform.scale.set(w,h,w); transform.updateMatrix();
    return transform.matrix;
  };
  seats.forEach(({x,y,z,yaw,id})=>chair.setMatrixAt(id,paintMatrix(x,y,z,yaw,1,1)));
  chair.computeBoundingSphere();
  group.add(chair);
  const {material,uniforms}=fanMaterial();
  const levels=[new THREE.Group(),new THREE.Group()];
  for (const [index,level] of levels.entries()) {
    const simple=index===1;
    for (let style=0;style<(simple?4:6);style++) {
      const people=seats.filter(({id})=>{
        const seatHash=noise(id+171);
        return seatHash>(simple?.30:.14) && Math.floor(noise(id+44)*(simple?4:6))===style;
      });
      const geometry=spectator(style,simple);
      const mesh=new THREE.InstancedMesh(geometry,material,people.length);
      for (const [name,palette,seed] of [['fanTop',shirts,13],['fanSkin',skins,63],['fanHair',hair,74],['fanPants',jeans,86]] as const) {
        const data=new Float32Array(people.length*3);
        people.forEach(({id},i)=>new THREE.Color(palette[Math.floor(noise(id+seed)*palette.length)]).toArray(data,i*3));
        geometry.setAttribute(name,new THREE.InstancedBufferAttribute(data,3));
      }
      const seeds=new Float32Array(people.length*2);
      people.forEach(({x,y,z,yaw,id},i)=>{
        seeds[i*2]=noise(id+10);
        seeds[i*2+1]=noise(id+90);
        const height=.93+noise(id+72)*.15, width=.90+noise(id+23)*.19;
        const towardCourt=Math.atan2(-x,-2.5-z);
        const signedDifference=Math.atan2(Math.sin(towardCourt-yaw),Math.cos(towardCourt-yaw));
        const heading=yaw+signedDifference*.69 + (noise(id+80)-.5)*.34;
        mesh.setMatrixAt(i,paintMatrix(x,y+.46*(1-height),z,heading,width,height));
      });
      geometry.setAttribute('fanSeed',new THREE.InstancedBufferAttribute(seeds,2));
      mesh.computeBoundingSphere();
      level.add(mesh);
    }
    group.add(level);
  }
  const setLowQuality=(low:boolean)=>{
    levels[0].visible=!low;
    levels[1].visible=low;
  };
  setLowQuality(lowQuality);
  let previousCheer=0, since=-100;
  return {group,setLowQuality,update(nowSec:number,reducedMotion:boolean,cheerTime:number,onFire:boolean,settled=false) {
    if (cheerTime > previousCheer + .05) since=nowSec;
    previousCheer=cheerTime;
    uniforms.uCrowdTime.value=nowSec;
    uniforms.uCrowdResponse.value=Math.min(4,nowSec-since);
    uniforms.uCrowdFire.value=onFire?1:0;
    uniforms.uCrowdMotion.value=reducedMotion?0:1;
    uniforms.uCrowdCalm.value=settled?1:0;
  }};
}
