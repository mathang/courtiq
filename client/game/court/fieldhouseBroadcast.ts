import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/** Remote baseline broadcast camera. All rigid parts in each finish share a draw. */
export function buildBaselineCamera() {
  const group=new THREE.Group(), head=new THREE.Group(), body=new THREE.Group();
  group.name='Baseline broadcast camera';
  group.position.set(8.72,0,-7.86);
  head.position.y=1.53;head.rotation.y=-.72;head.add(body);group.add(head);
  const steel=new THREE.MeshStandardMaterial({color:0x989b99,metalness:.65,roughness:.35});
  const alloy=new THREE.MeshStandardMaterial({color:0x31383a,metalness:.37,roughness:.44});
  const rubber=new THREE.MeshStandardMaterial({color:0x131c20,roughness:.88});
  const shell=new THREE.MeshStandardMaterial({color:0xacb4ab,roughness:.52,metalness:.25});
  const lens=new THREE.MeshPhysicalMaterial({color:0x28595e,roughness:.13,metalness:.46,clearcoat:.85});
  const tally=new THREE.MeshBasicMaterial({color:0xf14a39,toneMapped:false});
  const label=new THREE.MeshBasicMaterial({color:0xcb9b5c});
  const glass=new THREE.MeshBasicMaterial({color:0x689ca1});
  const rigid=new Map<THREE.Object3D,Map<THREE.Material,THREE.BufferGeometry[]>>();
  function add(owner:THREE.Object3D,material:THREE.Material,geometry:THREE.BufferGeometry) {
    let parts=rigid.get(owner); if(!parts){parts=new Map();rigid.set(owner,parts);}
    let byMaterial=parts.get(material);if(!byMaterial){byMaterial=[];parts.set(material,byMaterial);}
    const shape=geometry.index?geometry.toNonIndexed():geometry;
    // Primitives only need positions and normals; merging different UV layouts is unnecessary.
    shape.deleteAttribute('uv');byMaterial.push(shape);
    if(shape!==geometry)geometry.dispose();
  }
  function box(o:THREE.Object3D,m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    add(o,m,new THREE.BoxGeometry(w,h,d).translate(x,y,z));
  }
  function tube(o:THREE.Object3D,m:THREE.Material,from:THREE.Vector3,to:THREE.Vector3,r1:number,r2=r1) {
    const diff=to.clone().sub(from);
    const geo=new THREE.CylinderGeometry(r2,r1,diff.length(),12);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),diff.normalize()));
    const mid=from.clone().lerp(to,.5);geo.translate(mid.x,mid.y,mid.z);add(o,m,geo);
  }
  const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
  // Three braced telescopic legs, rubber shoes and a locking mid-level spreader.
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3+.24,dx=Math.cos(a),dz=Math.sin(a);
    tube(group,alloy,v(dx*.13,1.31,dz*.13),v(dx*.34,.70,dz*.34),.048,.04);
    tube(group,steel,v(dx*.34,.70,dz*.34),v(dx*.57,.09,dz*.57),.030,.022);
    tube(group,rubber,v(dx*.327,.73,dz*.327),v(dx*.357,.66,dz*.357),.046);
    tube(group,alloy,v(0,.49,0),v(dx*.43,.45,dz*.43),.018);
    add(group,rubber,new THREE.SphereGeometry(.062,10,7).scale(1,.65,1.3).translate(dx*.57,.055,dz*.57));
  }
  tube(group,rubber,v(0,1.23,0),v(0,1.33,0),.18,.16);
  tube(group,steel,v(0,1.33,0),v(0,1.41,0),.094);
  // Pan axis carries the fork. The body's pitch axis runs through the fork bearings.
  box(head,alloy,0,-.12,0,.46,.09,.24);
  for(const x of [-.21,.21]){
    box(head,alloy,x,.03,0,.065,.31,.19);
    tube(head,steel,v(x*.88,.105,0),v(x*1.22,.105,0),.066);
  }
  body.position.y=.105;
  box(body,shell,0,.06,-.03,.35,.32,.50);
  box(body,rubber,0,.02,-.33,.31,.26,.11);
  box(body,alloy,0,.20,-.07,.26,.075,.43);
  for(const x of [-.13,.13]) box(body,rubber,x,.27,-.09,.036,.11,.039);
  box(body,rubber,0,.313,-.09,.29,.032,.04);
  box(body,alloy,0,.044,.31,.38,.29,.23);
  tube(body,rubber,v(0,.043,.38),v(0,.043,.51),.166,.187);
  tube(body,steel,v(0,.043,.49),v(0,.043,.506),.19);
  tube(body,lens,v(0,.043,.505),v(0,.043,.521),.143);
  tube(body,glass,v(.04,.10,.522),v(.04,.10,.524),.032);
  for(const x of [-.18,.18]) {
    box(body,label,x,.085,-.06,.009,.032,.18);
    for(let a=0;a<4;a++)box(body,alloy,x,-.033,-.17+.039*a,.011,.039,.018);
  }
  const lensMount = new THREE.Object3D();
  lensMount.name = 'Baseline lens mount';
  lensMount.position.set(0,.043,.585);
  body.add(lensMount);
  box(body,rubber,.082,.25,.145,.103,.07,.057);
  box(body,tally,.082,.253,.177,.071,.035,.012);
  // A cable follows the inside of a tripod leg and exits along the boundary.
  const cable=new THREE.CatmullRomCurve3([v(-.12,1.28,-.055),v(-.22,.84,-.11),v(-.44,.19,-.24),
    v(-.60,.032,-.39),v(-1.0,.027,-.45),v(-1.3,.027,-.64),v(-1.56,.027,-.69)]);
  add(group,rubber,new THREE.TubeGeometry(cable,18,.015,5,false));
  for(const [owner,materials] of rigid) {
    for(const [material,parts] of materials) {
      const combined=mergeGeometries(parts)!;
      owner.add(new THREE.Mesh(combined,material));
      for(const geo of parts)geo.dispose();
    }
  }
  function follow(x:number,z:number,dt:number,quiet:boolean) {
    if(quiet) {head.rotation.y=-.72;body.rotation.x=.026;return;}
    const vx=x-group.position.x,vz=z-group.position.z, response=1-Math.exp(-3.1*Math.min(.1,dt));
    const direction=Math.atan2(vx,vz);
    head.rotation.y+=Math.atan2(Math.sin(direction-head.rotation.y),Math.cos(direction-head.rotation.y))*response;
    body.rotation.x+=(-Math.atan2(1.28-1.635,Math.hypot(vx,vz))-body.rotation.x)*response;
  }
  return {group,follow};
}
