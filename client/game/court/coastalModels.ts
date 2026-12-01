import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Point = [number, number, number];
const ball = new THREE.SphereGeometry(1, 12, 8);
const box = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
const axis = new THREE.Vector3(0, 1, 0);
const finish = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.82,
  side: THREE.DoubleSide,
});

/** Bakes original coloured model parts into one draw per moving assembly. */
export class CoastalModel {
  private parts: THREE.BufferGeometry[] = [];
  private faces: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private tint = new THREE.Color();
  private edge = new THREE.Vector3();
  private normal = new THREE.Vector3();
  part(
    shape: THREE.BufferGeometry,
    color: number,
    at: Point,
    scale: Point = [1, 1, 1],
    rotation: Point = [0, 0, 0],
  ) {
    const geometry = shape.index ? shape.toNonIndexed() : shape.clone();
    geometry.deleteAttribute('uv');
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...scale),
      ),
    );
    const tint = new THREE.Color(color),
      count = geometry.getAttribute('position').count;
    const rgb = new Float32Array(count * 3);
    const paint = geometry.getAttribute('color');
    for (let i = 0; i < count; i++) {
      rgb[3 * i] = tint.r * (paint ? paint.getX(i) : 1);
      rgb[3 * i + 1] = tint.g * (paint ? paint.getY(i) : 1);
      rgb[3 * i + 2] = tint.b * (paint ? paint.getZ(i) : 1);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    this.parts.push(geometry);
  }
  ellipsoid(color: number, at: Point, radii: Point, rotation: Point = [0, 0, 0]) {
    this.part(ball, color, at, radii, rotation);
  }
  block(color: number, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    this.part(box, color, at, size, rotation);
  }
  rod(color: number, a: Point, b: Point, radius: number) {
    const vector = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const length = vector.length();
    const angle = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(axis, vector.normalize()),
    );
    this.part(
      cylinder,
      color,
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [radius, length, radius],
      [angle.x, angle.y, angle.z],
    );
  }
  face(color: number, a: Point, b: Point, c: Point) {
    this.edge.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.normal
      .set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
      .cross(this.edge)
      .negate()
      .normalize();
    this.faces.push(...a, ...b, ...c);
    this.tint.setHex(color);
    for (let i = 0; i < 3; i++) {
      this.normals.push(this.normal.x, this.normal.y, this.normal.z);
      this.colors.push(this.tint.r, this.tint.g, this.tint.b);
    }
  }
  mesh(name: string) {
    if (this.faces.length) {
      const triangles = new THREE.BufferGeometry();
      triangles.setAttribute('position', new THREE.Float32BufferAttribute(this.faces, 3));
      triangles.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
      triangles.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
      this.parts.push(triangles);
      this.faces.length = this.normals.length = this.colors.length = 0;
    }
    const geo = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    this.parts.length = 0;
    const mesh = new THREE.Mesh(geo, finish);
    mesh.name = name;
    return mesh;
  }
}

export function makeSurfer(skin: number, jersey: number, deck: number) {
  const tan=skin===0xae593c ? 0xb78367 : 0x946e56;
  const board = new CoastalModel();
  // A tapered outline and lifted nose are legible even at the broadcast distance.
  const rings = 13,
    sides = 10,
    verts: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings,
      x = (u - 0.5) * 2.45;
    const width = 0.003 + 0.325 * Math.pow(Math.sin(Math.PI * u), 0.61) * (1.16 - 0.30 * u);
    for (let j = 0; j < sides; j++) {
      const angle = (2 * Math.PI * j) / sides;
      verts.push(x, 0.04 + 0.12 * Math.pow(u, 5) + (0.004 + 0.049 * Math.pow(Math.sin(Math.PI*u),0.58)) * Math.sin(angle), width * Math.cos(angle));
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides);
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  board.part(shape, deck, [0, 0, 0]);
  shape.dispose();
  board.block(0xfaf2d6, [0, 0.103, 0], [1.85, 0.015, 0.06]);
  board.block(0x263b42, [-0.58, 0.103, 0], [0.4, 0.016, 0.36]);
  for(const side of [-1,1]) {
    board.face(0x29414d,[-.79,.04,side*.15],[-.66,.03,side*.15],[-.82,-.12,side*.18]);
  }
  const suit=0x203847, seam=0x9acbc7;
  const boardMesh=board.mesh('Railed shortboard');
  const root=new THREE.Group();
  const pieces:THREE.BufferGeometry[]=[], bones:THREE.Bone[]=[];
  // Each rigid bone part is modelled in local coordinates. One weighted draw
  // handles the rider, including the two feet which remain planted on the deck.
  function joint(name:string,build:(model:CoastalModel)=>void) {
    const model=new CoastalModel();build(model);
    const geo=model.mesh(name).geometry;
    const count=geo.getAttribute('position').count;
    const indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
    const index=bones.length;
    for(let i=0;i<count;i++){indices[i*4]=index;weights[i*4]=1;}
    geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));
    geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    pieces.push(geo);
    const bone=new THREE.Bone();bone.name=name;bones.push(bone);return bone;
  }
  // Local anatomical cross sections avoid a row of intersecting spheres at the
  // shoulders, hips and jaw. The long axis is local Y for all the rigid parts.
  type BodyRing=[number,number,number,number?];
  function loft(m:CoastalModel,color:number,profile:BodyRing[]) {
    const verts:number[]=[],idx:number[]=[];const sides=22;
    for(let j=0;j<profile.length;j++){
      const [y,rx,rz,forward=0]=profile[j];
      for(let k=0;k<sides;k++) {
        const a=k*2*Math.PI/sides;verts.push(rx*Math.cos(a),y,forward+rz*Math.sin(a));
        if(j===profile.length-1)continue;
        const v=j*sides+k,n=j*sides+(k+1)%sides;idx.push(v,v+sides,n+sides,v,n+sides,n);
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();
    m.part(g,color,[0,0,0]);g.dispose();
  }
  const torso=joint('Ribcage and hips',m=>{
    loft(m,suit,[[-.11,.11,.071],[-.06,.185,.112],[.01,.208,.134],[.08,.184,.123],[.13,.135,.11]]);
    loft(m,jersey,[[.045,.184,.12],[.095,.182,.129],[.18,.168,.122],[.29,.203,.142],[.36,.222,.146],[.40,.212,.125],[.433,.164,.091],[.451,.079,.067]]);
    m.ellipsoid(0xf3e1b8,[.086,.349,.138],[.026,.029,.006]);
    m.ellipsoid(0x344957,[-.085,.34,-.135],[.029,.043,.007]);
    loft(m,tan,[[.432,.079,.067],[.475,.063,.064],[.52,.074,.076],[.542,.081,.080]]);
  });
  const head=joint('Head tracking the line',m=>{
    loft(m,tan,[[-.006,.037,.049,.034],[.017,.071,.074,.025],[.048,.089,.086,.010],
      [.09,.102,.102],[.13,.106,.111],[.172,.098,.104],[.197,.075,.082],[.211,.036,.046]]);
    // Subtle brow, bridge, nostrils and ears remain flush with the head.
    m.ellipsoid(tan,[.0,.080,.101],[.019,.027,.021],[.29,0,0]);
    m.ellipsoid(tan,[.0,.064,.115],[.024,.013,.015]);
    for(const side of [-1,1]){
      m.ellipsoid(tan,[side*.095,.090,-.008],[.020,.032,.018]);
      m.ellipsoid(0x382c24,[side*.045,.118,.099],[.022,.006,.006]);
      m.ellipsoid(0x302822,[side*.045,.105,.102],[.012,.005,.005]);
    }
    m.ellipsoid(0x845341,[0,.042,.099],[.032,.003,.003]);
    loft(m,0x392b23,[[.138,.108,.110,-.005],[.166,.110,.118,-.007],[.198,.092,.110,-.012],
      [.223,.067,.082,-.019],[.235,.028,.045,-.02]]);
    m.ellipsoid(0x3d3026,[.039,.166,.061],[.069,.047,.058]);
    if(skin===0x985436) m.ellipsoid(0x392a24,[-.03,.177,-.119],[.055,.064,.066]);
  });
  const legs=[-1,1].map(sign=>{
    const thigh=joint('Boardshorts and upper leg',m=>{
      loft(m,tan,[[.13,.079,.08],[.20,.097,.089],[.27,.084,.086],[.34,.067,.069],[.4,.060,.063],[.424,.04,.046]]);
      loft(m,suit,[[-.045,.074,.083],[.02,.097,.098],[.103,.104,.106],[.20,.099,.102],[.234,.092,.096],[.240,.087,.089]]);
      m.ellipsoid(seam,[sign*.076,.17,.054],[.014,.145,.014]);

    });
    const shin=joint('Calf and ankle',m=>{
      loft(m,tan,[[-.032,.046,.051],[.004,.058,.057],[.065,.062,.069],[.128,.065,.071],
        [.186,.057,.058],[.274,.040,.044],[.351,.032,.039],[.38,.038,.036]]);
    });
    const foot=joint('Planted bare foot',m=>{
      m.ellipsoid(tan,[.034,-.014,.043],[.076,.042,.108]);
      m.ellipsoid(tan,[.042,-.029,.119],[.073,.027,.057]);
      if(sign<0)m.ellipsoid(suit,[0,.037,0],[.047,.032,.047]);
    });
    return {sign,thigh,shin,foot};
  });
  const arms=[-1,1].map(sign=>{
    const upper=joint('Shoulder and upper arm',m=>{
      loft(m,jersey,[[-.041,.041,.047],[-.013,.067,.075],[.043,.082,.075],[.079,.073,.068],[.119,.062,.061]]);
      // A single loft runs from sleeve to wrist. Weights below span the elbow so the bend
      // deforms a continuous skin instead of leaving two uncapped segment rims.
      loft(m,tan,[[.102,.061,.061],[.146,.064,.061],[.192,.058,.056],[.225,.050,.052],
        [.250,.046,.047],[.270,.045,.048],[.287,.045,.047],[.311,.047,.047],
        [.345,.052,.047],[.389,.046,.041],[.440,.034,.032],[.483,.027,.028],[.510,.029,.029]]);
    });
    const lower=joint('Forearm and hand',m=>{
      m.ellipsoid(tan,[.004,.255,.009],[.035,.050,.018]);
      m.ellipsoid(tan,[sign*.024,.238,.014],[.013,.026,.012]);
    });
    const upperIndex=bones.indexOf(upper), lowerIndex=bones.indexOf(lower);
    const armGeometry=pieces[upperIndex], p=armGeometry.getAttribute('position');
    const influences=armGeometry.getAttribute('skinIndex'), weights=armGeometry.getAttribute('skinWeight');
    for(let i=0;i<p.count;i++){
      const w=THREE.MathUtils.smoothstep(p.getY(i),.215,.323);
      influences.setXYZW(i,upperIndex,lowerIndex,0,0); weights.setXYZW(i,1-w,w,0,0);
    }
    // The lower arm's inverse bind translates the common rest-space loft to its elbow.
    lower.position.y=.27;
    pieces[lowerIndex].translate(0,.27,0);
    return {sign,upper,lower};
  });
  const geometry=mergeGeometries(pieces);pieces.forEach(piece=>piece.dispose());
  const rider=new THREE.SkinnedMesh(geometry,finish);
  rider.name='Surfer carving the face';rider.frustumCulled=false;rider.add(...bones);
  rider.bind(new THREE.Skeleton(bones));
  root.add(boardMesh,rider);
  const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
  const hip=v(0,0,0), knee=v(0,0,0), ankle=v(0,0,0), shoulder=v(0,0,0), elbow=v(0,0,0), hand=v(0,0,0);
  const dir=v(0,0,0), perpendicular=v(0,0,0), swing=v(0,0,0), spine=v(0,0,0);
  const up=v(0,1,0);
  function align(bone:THREE.Bone,a:THREE.Vector3,b:THREE.Vector3,restLength:number) {
    const length=swing.subVectors(b,a).length();
    bone.position.copy(a);bone.quaternion.setFromUnitVectors(up,swing.normalize());
    bone.scale.y=length/restLength;
  }
  function pose(crouch:number,carve:number,phase:number) {
    const compression=THREE.MathUtils.clamp(crouch,0,1);
    const lead=.05+.075*carve;
    torso.position.set(lead,.804-.168*compression,.005-.10*carve);
    torso.rotation.set(.16+.15*compression+.05*carve,.37+.23*carve,-.16-.075*carve);
    head.position.copy(torso.position).add(spine.set(.013,.506,.016).applyQuaternion(torso.quaternion));
    head.rotation.set(.04+.08*compression,.99+.2*carve,-.06);
    for(const l of legs) {
      hip.copy(torso.position).add(spine.set(l.sign*.104,.003,0).applyQuaternion(torso.quaternion));
      ankle.set(l.sign*.43,.141,l.sign*.057);
      const length=dir.subVectors(ankle,hip).length();dir.normalize();
      const along=(.40**2-.37**2+length**2)/(2*length);
      const bend=Math.sqrt(Math.max(.001,.40**2-along**2));
      perpendicular.set(.32*l.sign,.06,1);
      perpendicular.addScaledVector(dir,-perpendicular.dot(dir)).normalize();
      knee.copy(hip).addScaledVector(dir,along).addScaledVector(perpendicular,bend);
      align(l.thigh,hip,knee,.4);align(l.shin,knee,ankle,.37);
      l.foot.position.copy(ankle);l.foot.rotation.y=.30+l.sign*.23;
    }
    for(const arm of arms) {
      const sign=arm.sign, front=sign===1;
      shoulder.copy(torso.position).add(spine.set(sign*.185,.38,0).applyQuaternion(torso.quaternion));
      elbow.set(shoulder.x+sign*(front?.23:.20),shoulder.y+(front?.04:-.09)-sign*.11*carve,
        shoulder.z+.105+.045*Math.sin(phase+sign));
      hand.set(elbow.x+sign*(front?.26:.22),elbow.y+sign*.16*Math.cos(phase+.44)+.085*carve,
        elbow.z+(front?.075:.145)+sign*.08*carve);
      align(arm.upper,shoulder,elbow,.27);align(arm.lower,elbow,hand,.29);
    }
  }
  pose(.46,.22,0);
  return {root,rider,pose};
}

// Low, ridged carapace with raised eye stalks and hinged chelae, observed from the promenade.
export function makeCrab(variant: number) {
  const body = new CoastalModel(), legs = [new CoastalModel(), new CoastalModel()];
  const shell = [0xb66141, 0xb6814d, 0xaa684c][variant % 3], edge = 0xdfa877;
  const back = new THREE.SphereGeometry(1, 20, 11);
  const vertices = back.getAttribute('position'), colors: number[] = [];
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const grooves = .5 + .5 * Math.cos(21 * (Math.abs(x) + .24 * z));
    const fleck = .5 + .5 * Math.cos(67*x + 31*z) * Math.sin(53*z-11*y);
    const value = .65 + .21 * grooves + .22 * fleck;
    vertices.setXYZ(i, x * (1 + .20*z), Math.max(-.56, y) + .045*grooves, z);
    colors.push(value, value * .96, value * .91);
  }
  back.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  back.computeVertexNormals();
  body.part(back, shell, [0,.158,0], [.247,.13,.184]);
  back.dispose();
  body.ellipsoid(0xffd4a3, [0,.146,.135], [.186,.037,.047]);
  const pincers = [-1,1].map(side => {
    const claw = new CoastalModel(), size = side === (variant === 1 ? -1 : 1) ? 1.16 : .91;
    claw.rod(shell,[0,0,0],[side*.105,.076,.076],.036);
    claw.ellipsoid(edge, [side*.12,.092,.09], [.10,.069,.066], [0,-side*.28,side*.21]);
    claw.rod(0xd69664, [side*.112,.089,.10], [side*.046,.12,.177],.032);
    claw.rod(0xf2c796, [side*.046,.12,.177], [side*.036,.126,.192],.018);
    claw.rod(shell, [side*.144,.127,.100], [side*.091,.178,.16],.029);
    claw.rod(0xffdbad, [side*.091,.178,.16], [side*.056,.171,.188],.015);
    const mesh = claw.mesh('Jointed claw');
    mesh.position.set(side*.181,.137,.072);mesh.scale.setScalar(size);
    return mesh;
  });
  for (const side of [-1,1]) {
    body.rod(edge, [side*.10,.21,.118],[side*.128,.318,.143],.024);
    body.ellipsoid(0x332721,[side*.128,.323,.146],[.032,.042,.028]);
    for(let j=0;j<4;j++) {
      const z=.066-j*.059, reach=.36+.035*Math.sin((j+.35)*.98);
      const foot = legs[(j+(side+1)/2)%2], knee: Point = [side*reach,.148,z-.055*j];
      foot.rod(shell, [side*.147,.144,z],knee,.027);
      foot.rod(edge,knee,[side*(reach+.054),.049,z-.061*j],.018);
      foot.rod(0x695743,[side*(reach+.054),.049,z-.061*j],[side*(reach+.081),.011,z-.065*j],.010);
    }
  }
  const root = new THREE.Group(), carapace = body.mesh('Sand crab'), feet = legs.map(l=>l.mesh('Walking legs'));
  root.add(carapace,...pincers,...feet);
  return {root,pose(stride:number,moving:number,t:number) {
    const swing=Math.sin(stride);
    feet.forEach((mes,i)=>{
      const opposing=i===0?1:-1;
      mes.rotation.z=opposing*.17*swing*moving;
      mes.position.x=opposing*.045*Math.cos(stride)*moving;
    });
    carapace.position.y=.012*moving*Math.abs(swing);
    pincers.forEach((claw,i)=>{claw.rotation.x=-.13+.12*Math.sin(.94*t+i*2.0)+moving*.048*swing;});
  }};
}
