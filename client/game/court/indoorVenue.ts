import * as THREE from 'three';
import {buildBaselineCamera} from './fieldhouseBroadcast';

/** The bowl, concourse, roof, lighting fixtures and artwork of the Sunshine Coast Fieldhouse. */
export function createIndoorVenue() {
  const group = new THREE.Group();
  group.name = 'Sunshine Coast Fieldhouse';
  const detail = new THREE.Group();
  group.add(detail);
  const unit = new THREE.BoxGeometry();
  const pose = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const vector = new THREE.Vector3();
  const batches = new Map<THREE.Material, THREE.Matrix4[]>();
  const fineBatches = new Map<THREE.Material, THREE.Matrix4[]>();
  const metal = (color: number, roughness = .72, metalness = .14) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const basic = (color: number) => new THREE.MeshBasicMaterial({color});
  const concrete = metal(0x27333b), riser = metal(0x415461), timber = metal(0x98603d);
  const rafters = metal(0x576a79,.53,.45), chords = metal(0x879296,.45,.52);
  const roof = metal(0x27343f), night = basic(0x111d27), recess = basic(0x07111b);
  const brass = metal(0xb48240,.5,.35), door = metal(0x204f55), aisle = basic(0xfbc687);
  const fixture = basic(0xffe3bd), cool = basic(0x78c5c7);
  const record = (mat: THREE.Material, fine: boolean) => {
    const bucket = fine ? fineBatches : batches;
    let transforms = bucket.get(mat);
    if (!transforms) { transforms=[]; bucket.set(mat,transforms); }
    pose.updateMatrix();
    transforms.push(pose.matrix.clone());
  };
  function box(mat: THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number, fine=false) {
    pose.position.set(x,y,z); pose.rotation.set(0,0,0); pose.scale.set(w,h,d);
    record(mat,fine);
  }
  function bar(mat: THREE.Material, x1:number,y1:number,z1:number,x2:number,y2:number,z2:number,width:number,depth=width,fine=false) {
    vector.set(x2-x1,y2-y1,z2-z1);
    pose.position.set((x1+x2)*.5,(y1+y2)*.5,(z1+z2)*.5);
    pose.scale.set(width,vector.length(),depth); pose.quaternion.setFromUnitVectors(up,vector.normalize());
    record(mat,fine);
  }

  // Enclosing shell. The clear central entry is a visual rest immediately behind the backboard.
  box(roof,0,5.3,-17.5,40,10.6,.45);
  for (const side of [-1,1]) {
    box(roof,side*19.8,5.4,-.5,.36,10.8,34);
    box(night,side*19.53,2,-.5,.12,4.1,34);
    for(let col=-16;col<15;col+=4) {
      box(timber,side*19.3,5.75,col,.24,5.4,.22);
      box(cool,side*19.16,5.75,col,.045,3.7,.046,true);
    }
    for (let row=0;row<4;row++) {
      const z=-9.7-row*1.02;
      const h=.10+row*.57;
      box(riser,side*6.28,h*.5-.08,z,9.34,h,1.04);
      box(timber,side*6.28,h-.085,z+.486,9.34,.063,.052);
      // Two half steps per bank along the inside and outside edges of the stand.
      for(const x of [1.29,11.29]) {
        for(let half=0;half<2;half++) {
          const stepH=Math.max(.045,h-.285+half*.285);
          const stepZ=z+.253-half*.51;
          box(concrete,side*x,stepH*.5-.075,stepZ,.65,stepH,.52);
          box(aisle,side*x,stepH-.055,stepZ+.233,.27,.025,.035);
        }
      }
    }
    for (let row=0;row<3;row++) {
      const h=.10+row*.57, x=side*(10+row*.95);
      box(riser,x,h*.5-.085,.65,.96,h,15.9);
      box(timber,x-side*.46,h-.078,.65,.055,.067,15.9);
    }
    box(concrete,side*7.0,1.22,-13.8,11.4,2.46,.65);
    box(brass,side*7.0,2.49,-13.35,11.4,.055,.065);
    for(let x=2;x<13;x+=1.8) box(rafters,side*x,2.17,-13.35,.045,.65,.05);
    box(night,side*2.07,1.28,-13.98,.42,2.6,1.85);
    box(timber,side*1.81,1.35,-13.25,.17,2.7,.14);
    box(door,side*.66,1.1,-15.21,1.27,2.2,.12);
    box(chords,side*.32,1.03,-15.11,.26,.047,.05);
    box(night,side*.64,1.49,-15.12,.5,.36,.04);
    box(cool,side*1.4,2.4,-14.21,.08,.11,1.4);
  }
  box(recess,0,2.77,-14.20,4.3,.41,2.25);
  box(timber,0,2.73,-13.0,3.97,.23,.12);

  // Recessed concourse galleries flank the play floor. The glazing reveals real depth:
  // each bay has a distant back wall, a doorway, a sill and a lit ceiling beyond its mullions.
  const lounge = metal(0x735740), ceiling = basic(0xffd9ac);
  const turquoise = basic(0x88c4bd), glassTint = basic(0x172e39);
  for(const side of [-1,1]) {
    const near=side*14.15, far=side*16.15;
    box(concrete,side*15.05,2.13,-1.25,2.0,.31,24.2);
    box(roof,side*15.06,5.49,-1.25,2.14,.23,24.2);
    box(timber,near-side*.12,2.31,-1.25,.16,.29,24.1);
    box(timber,near-side*.12,5.56,-1.25,.16,.20,24.1);
    box(lounge,far,3.9,-1.25,.15,3.15,24.2);
    for(let bay=0;bay<6;bay++) {
      const z=-11.2+bay*4.0;
      box(rafters,near,3.9,z-1.85,.16,3.0,.15);
      box(rafters,near,3.22,z,.10,.072,3.68);
      box(roof,near,2.70,z,.095,.63,3.68);
      box(glassTint,side*15.78,3.49,z-.19,.14,2.28,1.42);
      box(turquoise,side*15.69,4.14,z-.19,.03,.41,.90,true);
      box(ceiling,side*15.66,5.25,z,.54,.06,2.0);
      if(bay%2===0) {
        box(night,side*15.17,3.05,z+.34,.9,.11,2.4);
        box(rafters,side*15.36,2.73,z+.34,.09,.66,1.72);
        box(night,side*15.1,3.43,z+.34,.08,.55,.77);
        box(turquoise,side*15.05,3.43,z+.34,.02,.43,.65);
      }
      for(let panel=0;panel<7;panel++) {
        box(timber,side*14.08,5.89,z-1.45+panel*.47,.17,.48,.11,true);
      }
    }
  }

  // The opposite end of the half court opens into the public entry hall.
  // A recessed door lobby sits under a timber acoustic wall and glazed clerestory.
  box(roof,0,5.45,16.4,39.5,10.9,.38);
  box(night,0,2.04,14.5,36.5,4.08,.27);
  box(concrete,0,.13,13.67,36.5,.26,1.8);
  box(timber,0,3.42,14.1,36.7,.35,.72);
  box(brass,0,3.30,13.72,36.5,.052,.05,true);
  const glazing = basic(0x365459), northTimber = metal(0x865f47);
  for(let i=0;i<7;i++){
    const x=-15+i*5;
    box(door,x,1.53,14.27,2.11,2.76,.18);
    for(const dx of [-.48,.48]){
      box(glazing,x+dx,1.89,14.16,.83,1.03,.035);
      box(chords,x+dx*.57,1.37,14.06,.30,.043,.05);
    }
    box(rafters,x,1.55,14.12,.07,2.75,.05);
    box(concrete,x-2.40,1.66,13.63,.35,3.35,.60);
    box(ceiling,x+.04,2.99,14.00,.83,.047,.14);
    box(glazing,x,7.89,16.18,4.77,1.16,.12);
    for(const d of [-1.6,0,1.6]) box(rafters,x+d,7.89,16.08,.038,1.16,.08);
  }
  box(northTimber,0,5.46,15.86,37.6,3.91,.17);
  for(let x=-18.6;x<=18.6;x+=.33) {
    box(timber,x,5.50,15.70,.11,3.78,.19,true);
  }
  // Pitch the fieldhouse high enough for the 9.2 m Meteor rise, including its rotating arms.
  const halfSpan = 18.25, eaveHeight = 8, ridgeHeight = 15.8;
  const pitch = (ridgeHeight - eaveHeight) / halfSpan;
  const roofHeight = (x: number) => ridgeHeight - Math.abs(x) * pitch;
  // A hanging pitched truss on each transverse bay. The structural members share one draw per finish.
  for (const z of [-14.9,-7.1,.7,8.5,15.2]) {
    for(const s of [-1,1]) {
      bar(rafters,s*18.25,0,z,s*18.25,7.96,z,.38,.35);
      bar(timber,s*18.05,6.55,z,s*14.2,8.65,z,.36,.36);
      bar(rafters,s*18.25,8.0,z,0,ridgeHeight,z,.24,.35);
      bar(chords,s*18.25,7.04,z,0,ridgeHeight-.96,z,.15,.18);
      for(let j=0;j<7;j++) {
        const a=j/7,b=(j+1)/7;
        bar(chords,s*18.25*(1-a),7.10+(ridgeHeight-eaveHeight)*a,z,s*18.25*(1-b),7.96+(ridgeHeight-eaveHeight)*b,z,.077,.075,true);
        if(j%2===0) bar(rafters,s*18.25*(1-a),7.08+(ridgeHeight-eaveHeight)*a,z,s*18.25*(1-a),7.96+(ridgeHeight-eaveHeight)*a,z,.08,.08,true);
      }
    }
  }
  for (const side of [-1, 1]) {
    // A single continuous sheet on each slope avoids daylight between ceiling panels.
    pose.position.set(side*halfSpan/2,roofHeight(halfSpan/2)+.2,.1);
    pose.rotation.set(0,0,-side*Math.atan(pitch));
    pose.scale.set(Math.hypot(halfSpan,ridgeHeight-eaveHeight)+.06,.19,35.4);
    record(roof,false);
    for (let x=.75; x<halfSpan; x+=1.5) {
      const y=roofHeight(x);
      box(rafters,side*x,y+.04,.1,.08,.13,35,true);
      for (const [z, wallTop] of [[-17.5,10.6],[16.4,10.9]]) {
        if (y+.35 > wallTop) box(roof,side*x,(wallTop+y+.35)/2,z,1.51,y+.35-wallTop,.36);
      }
    }
  }
  for(const s of [-1,1]) for(const z of [-13.2,-6.0,1.5,9.0]) {
    const x=s*12.15, y=8.73;
    bar(chords,x,roofHeight(x)-.1,z,x,y,z,.06);
    box(night,x,y-.01,z,1.36,.25,.61);
    for(let i=0;i<3;i++) {
      box(fixture,x+(i-1)*.43,y-.14,z,.35,.04,.46);
      box(fixture,x+(i-1)*.43,y-.08,z+.31,.34,.095,.025);
    }
  }
  for(const x of [-9.32,-5.52]) {
    const chord=roofHeight(x)-.96;
    bar(rafters,x,chord,-14.9,x,chord,-7.1,.12,.16);
    bar(rafters,x,4.45,-11.64,x,chord,-11.64,.095,.1);
    bar(chords,x,4.75,-11.64,x,chord-.06,-13.65,.055,.065,true);
  }
  // The overhead fixtures light the players and cast overlapping ellipses on the varnish.
  // Keep the existing shadow-casting key as the only generator of dynamic shadows.
  for (const side of [-1,1]) {
    const lamp=new THREE.SpotLight(side<0?0xffdbb7:0xc4ecff,side<0?275:235,25,.64,.65,2);
    const z=side<0?-3.4:2.1;
    lamp.position.set(side*6.4,9.8,z);
    bar(chords,side*6.4,roofHeight(6.4)-.1,z,side*6.4,9.96,z,.07);
    box(night,side*6.4,9.92,z,1.57,.20,.64);
    for(const i of [-1,0,1]) box(fixture,side*6.4+i*.49,9.81,z,.43,.04,.55);
    lamp.target.position.set(side*2.0,0,side<0?-1.3:2.1);
    group.add(lamp,lamp.target);
  }
  for(const [bucket,parent] of [[batches,group],[fineBatches,detail]] as const) {
    for(const [material,matrices] of bucket) {
      const mesh=new THREE.InstancedMesh(unit,material,matrices.length);
      matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.computeBoundingSphere();
      parent.add(mesh);
    }
  }

  // A single uninterrupted print across the rear wall. Load the illustration only for this course.
  const muralMaterial = new THREE.MeshBasicMaterial({color:0xdce8e6});
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(34.6,6.9),muralMaterial);
  mural.name='Glass House Mountains mural'; mural.position.set(0,6.11,-17.23);
  group.add(mural);
  const loadMural=()=>{
    if(muralMaterial.map) return;
    const map = new THREE.TextureLoader().load('/assets/courts/fieldhouse/range-mural.webp');
    map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=4;
    muralMaterial.map=map; muralMaterial.needsUpdate=true;
  };

  // Original signage uses the same painted inks and civic identity as the hardwood.
  const ribbonArt=document.createElement('canvas'); ribbonArt.width=1024; ribbonArt.height=128;
  const ink=ribbonArt.getContext('2d')!;
  ink.fillStyle='#072936';ink.fillRect(0,0,1024,128);
  ink.fillStyle='#103b44';
  for(let x=-90;x<1080;x+=82) {
    ink.beginPath();ink.moveTo(x,128);ink.lineTo(x+66,0);ink.lineTo(x+109,0);ink.lineTo(x+43,128);ink.fill();
  }
  ink.fillStyle='#e0a650';
  ink.fillRect(0,0,1024,4);
  ink.font='italic 900 64px Helvetica Neue,Arial,sans-serif';
  ink.textAlign='center';ink.textBaseline='middle';
  ink.fillStyle='#f9edcb'; ink.fillText('SUNSHINE COAST',512,65);
  for(const x of [76,922]) {
    for(let i=0;i<3;i++) {
      ink.fillStyle=['#de9857','#ece0be','#56a2a3'][i];
      const off=x+i*11;
      ink.beginPath();ink.moveTo(off-30,82);ink.lineTo(off-2,42);ink.lineTo(off+7,42);ink.lineTo(off-21,82);ink.fill();
    }
  }
  const map=new THREE.CanvasTexture(ribbonArt);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const ribbonMaterial=new THREE.MeshBasicMaterial({map,color:0xd7e0d9});
  const panelGeo=new THREE.BoxGeometry(5.92,.73,.17);
  const panelMat=metal(0x1d3138);
  for(const signX of [-5.95,5.10]) {
    const panel=new THREE.Mesh(panelGeo,panelMat);panel.position.set(signX,.44,-8.63);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(5.75,.62),ribbonMaterial);
    face.position.z=.092; panel.add(face);group.add(panel);
  }
  // Cloth pennants preserve the course's measurement concepts around the upper galleries.
  const pennants=[['VALIDITY','TRUE SCORE'],['RELIABILITY','CONSISTENCY'],['SPECIFICITY','TASK DEMANDS'],['SENSITIVITY','DETECT CHANGE']];
  for(let n=0;n<pennants.length;n++) {
    const c=document.createElement('canvas');c.width=256;c.height=384;
    const g=c.getContext('2d')!;
    g.fillStyle=n%2?'#a55e36':'#174c54';g.beginPath();
    g.moveTo(0,0);g.lineTo(256,0);g.lineTo(256,319);g.lineTo(128,384);g.lineTo(0,319);g.fill();
    g.strokeStyle='#e4b66d';g.lineWidth=4;g.beginPath();g.moveTo(11,10);g.lineTo(245,10);g.lineTo(245,310);g.lineTo(128,369);g.lineTo(11,310);g.closePath();g.stroke();
    g.fillStyle='#edc681';g.fillRect(25,159,206,4);
    g.textAlign='center';g.fillStyle='#f4ead7';g.font='italic 900 79px Helvetica Neue,Arial,sans-serif';
    g.fillText('101',128,121);
    g.font='900 27px Helvetica Neue,Arial,sans-serif';g.fillText(pennants[n][0],128,219,218);
    g.font='bold 15px Helvetica Neue,Arial,sans-serif';g.fillText(pennants[n][1],128,252);
    const pt=new THREE.CanvasTexture(c);pt.colorSpace=THREE.SRGBColorSpace;pt.anisotropy=4;
    const cloth=new THREE.MeshStandardMaterial({map:pt,roughness:.94,alphaTest:.4,side:THREE.DoubleSide});
    const geometry=new THREE.PlaneGeometry(1.84,2.72,12,6);
    const attr=geometry.getAttribute('position');
    for(let i=0;i<attr.count;i++){
      const x=attr.getX(i),y=attr.getY(i);attr.setZ(i,.045*Math.cos(x*9.4)*(1.35-y)+.045*Math.sin(y*2.4));
    }
    geometry.computeVertexNormals();
    for(const side of [-1,1]) {
      const flag=new THREE.Mesh(geometry,cloth);
      flag.position.set(side*14.00,6.07,-9.2+n*5.0);flag.rotation.y=-side*Math.PI*.5;group.add(flag);
    }
  }
  const baselineCamera=buildBaselineCamera();group.add(baselineCamera.group);
  const sign=document.createElement('canvas');sign.width=1536;sign.height=384;
  const paint=sign.getContext('2d')!;
  paint.fillStyle='#17393f';paint.fillRect(0,0,1536,384);
  paint.strokeStyle='#b1885d';paint.lineWidth=3;paint.strokeRect(19,19,1498,346);
  paint.save();paint.translate(175,190);
  paint.strokeStyle='#e3bc79';paint.lineWidth=15;
  for(let line=0;line<3;line++){
    paint.beginPath();paint.moveTo(-78,-58+line*46);paint.lineTo(-8,-10+line*46);
    paint.lineTo(71,-68+line*46);paint.stroke();
  }
  paint.restore();
  paint.fillStyle='#d3ab6f';paint.font='bold 49px Helvetica Neue,Arial,sans-serif';paint.fillText('S U N S H I N E   C O A S T',337,112);
  paint.fillStyle='#f1e8d3';paint.font='italic 900 151px Helvetica Neue,Arial,sans-serif';
  paint.fillText('FIELDHOUSE',315,269,1110);
  const northMap=new THREE.CanvasTexture(sign);northMap.colorSpace=THREE.SRGBColorSpace;northMap.anisotropy=4;
  const signMesh=new THREE.Mesh(new THREE.PlaneGeometry(12.8,3.02),new THREE.MeshBasicMaterial({map:northMap}));
  signMesh.rotation.y=Math.PI;signMesh.position.set(-6.7,5.48,15.53);group.add(signMesh);
  const normalColor=new THREE.Color(0xd7e0d9), cheerColor=new THREE.Color(0xfff4ce);
  function update(cheer:number,reducedMotion:boolean,dt:number,x:number,z:number) {
    baselineCamera.follow(x,z,dt,reducedMotion);
    ribbonMaterial.color.copy(normalColor).lerp(cheerColor,reducedMotion?0:Math.min(1,cheer/.9));
  }
  return {group,loadMural,update,setLowQuality:(low:boolean)=>{detail.visible=!low;}};
}


/** A regulation-style two-face clock mounted above the backboard. Each digit is drawn once per tick. */
export function createBackboardClock() {
  const group = new THREE.Group();
  group.name = 'Backboard shot clock';
  const caseMaterial = new THREE.MeshStandardMaterial({color:0x142327,roughness:.58,metalness:.38});
  const body = new THREE.Mesh(new THREE.BoxGeometry(.94,.50,.17),caseMaterial);
  body.position.set(0,.92,-.065);group.add(body);
  for(const x of [-.29,.29]){
    const foot=new THREE.Mesh(new THREE.BoxGeometry(.047,.18,.055),caseMaterial);
    foot.position.set(x,.61,-.07);group.add(foot);
  }
  const canvas = document.createElement('canvas');canvas.width=192;canvas.height=96;
  const ctx=canvas.getContext('2d')!;
  const map = new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  const screenMaterial = new THREE.MeshBasicMaterial({map,toneMapped:false});
  const screenGeometry = new THREE.PlaneGeometry(.84,.414);
  for(const face of [-1,1]){
    const faceMesh=new THREE.Mesh(screenGeometry,screenMaterial);
    faceMesh.position.set(0,.92,-.065+face*.086);faceMesh.rotation.y=face>0?0:Math.PI;group.add(faceMesh);
  }
  const digital = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
  const bars = [
    [13,9,43,9],[49,14,49,35],[49,48,49,70],[13,76,43,76],
    [7,48,7,70],[7,14,7,35],[13,42,43,42],
  ];
  let last=-1;
  const setSeconds = (value:number) => {
    const seconds=Math.max(0,Math.min(99,Math.ceil(value)));
    if(last===seconds) return;
    last=seconds;
    ctx.fillStyle='#0b0e10';ctx.fillRect(0,0,192,96);
    const numerals=String(seconds).padStart(2,'0');
    for(let col=0;col<2;col++){
      const on=digital[Number(numerals[col])];
      ctx.save();ctx.translate(35+col*65,5);
      for(let i=0;i<bars.length;i++){
        const [x1,y1,x2,y2]=bars[i],horizontal=y1===y2;
        const dx=horizontal?1:0,dy=horizontal?0:1;
        ctx.fillStyle=on.includes('abcdefg'[i])?'#ffbc52':'#261e16';
        ctx.beginPath();ctx.moveTo(x1-dx*3,y1-dy*3);
        ctx.lineTo(x1+dy*4,y1-dx*4);ctx.lineTo(x2+dy*4,y2-dx*4);
        ctx.lineTo(x2+dx*3,y2+dy*3);ctx.lineTo(x2-dy*4,y2+dx*4);
        ctx.lineTo(x1-dy*4,y1+dx*4);ctx.closePath();ctx.fill();
      }
      ctx.restore();
    }
    map.needsUpdate=true;
  };
  setSeconds(15);
  return {group,setSeconds};
}
