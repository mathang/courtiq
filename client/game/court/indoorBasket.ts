import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function paddedVinyl(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 768;
  const ctx = c.getContext('2d')!;
  const shade = ctx.createLinearGradient(0, 0, c.width, 0);
  shade.addColorStop(0, '#142939');
  shade.addColorStop(0.1, '#224753');
  shade.addColorStop(0.57, '#234854');
  shade.addColorStop(0.98, '#142d3b');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#1c3844';
  for (let y = 4; y < c.height; y += 5)
    for (let x = (y % 2) * 2; x < c.width; x += 5) ctx.fillRect(x, y, 1.5, 1.5);
  for (const side of [17, 367]) {
    ctx.fillStyle = '#152e3b';
    ctx.fillRect(side - 4, 0, 8, 768);
    ctx.fillStyle = '#557678';
    for (let y = 0; y < 768; y += 11) ctx.fillRect(side, y, 1.7, 5);
  }
  ctx.fillStyle = '#85aaa2';
  ctx.textAlign = 'center';
  ctx.font = 'bold 23px Arial,sans-serif';
  ctx.fillText('S P X 1 0 1', 192, 144);
  ctx.save();
  ctx.translate(192, 336);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === 1 ? '#eac282' : '#bd965e';
    ctx.fill(
      new Path2D(
        'M-83 ' +
          (-74 + i * 39) +
          ' L-7 ' +
          (-29 + i * 39) +
          ' L82 ' +
          (-79 + i * 39) +
          ' L82 ' +
          (-62 + i * 39) +
          ' L-7 ' +
          (-9 + i * 39) +
          ' L-83 ' +
          (-54 + i * 39) +
          ' Z'
      )
    );
  }
  ctx.restore();
  ctx.fillStyle = '#f2dfb8';
  ctx.font = 'bold 41px Arial,sans-serif';
  ctx.fillText('FIELDHOUSE', 192, 470, 290);
  for (const y of [55, 661]) {
    ctx.fillStyle = '#152c36';
    ctx.fillRect(0, y, 384, 15);
    ctx.fillStyle = '#526467';
    ctx.fillRect(0, y, 384, 1.5);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** One draw for twelve hanging loops, tied intersections and the tapered cotton cord diamond net. */
export function createIndoorBasket(radius: number) {
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  function cord(a: THREE.Vector3, b: THREE.Vector3, width: number) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const geom = new THREE.CylinderGeometry(width, width, dir.length(), 6, 1, true);
    geom.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()));
    geom.translate((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
    parts.push(geom);
  }
  const radii = [1, 0.95, 0.86, 0.76, 0.65, 0.58, 0.59, 0.6];
  const depths = [0, 0.074, 0.146, 0.217, 0.288, 0.361, 0.414, 0.455];
  function node(row: number, strand: number) {
    const angle = ((strand + (row % 2) * 0.5) * Math.PI) / 6;
    return new THREE.Vector3(
      Math.sin(angle) * radius * radii[row],
      -depths[row],
      Math.cos(angle) * radius * radii[row]
    );
  }
  for (let i = 0; i < 12; i++) {
    for (let row = 0; row < depths.length - 1; row++) {
      const a = node(row, i);
      cord(a, node(row + 1, i), 0.005);
      cord(a, node(row + 1, i + (row % 2 ? 1 : -1)), 0.005);
      if (row > 0) {
        const knot = new THREE.SphereGeometry(0.009, 6, 3);
        knot.scale(1, 1.23, 1);
        knot.translate(a.x, a.y, a.z);
        parts.push(knot);
      }
    }
    cord(node(7, i), node(7, i + 1), 0.0045);
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  const pulse = { value: 0 };
  const material = new THREE.MeshStandardMaterial({
    color: 0xfff4d9,
    roughness: 0.89,
    emissive: 0x65584c,
    emissiveIntensity: 0.24,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.swish = pulse;
    shader.vertexShader =
      'uniform float swish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float weight=clamp(-position.y/.455,0.,1.);
      float travel=18.*(1.-swish)-5.*weight;
      float kick=swish*weight*sin(travel);
      transformed.xz*=1.+.41*kick;
      transformed.y+=.083*max(0.,kick);
      transformed.z+=.034*kick*weight;`
      );
  };
  const net = new THREE.Mesh(geometry, material);
  net.name = 'Knotted competition net';
  return { pad: paddedVinyl(), net, pulse };
}

/** Competition warm-up balls in a wheeled two-tier equipment cart outside the apron. */
export function buildWarmupCart() {
  const group = new THREE.Group();
  group.name = 'Fieldhouse warmup ball cart';
  group.position.set(-2.16, -0.02, -8.34);
  const bars: THREE.BufferGeometry[] = [];
  const vertical = new THREE.Vector3(0, 1, 0);
  function tube(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, radius = 0.022) {
    const direction = new THREE.Vector3(x2 - x1, y2 - y1, z2 - z1);
    const bar = new THREE.CylinderGeometry(radius, radius, direction.length(), 8, 1);
    bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vertical, direction.normalize()));
    bar.translate((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    bars.push(bar);
  }
  for (const x of [-0.63, 0.63]) {
    for (const z of [-0.17, 0.17]) tube(x, 0.105, z, x, 0.88, z);
    tube(x, 0.865, -0.17, x, 0.865, 0.17);
    tube(x, 0.17, -0.17, x, 0.17, 0.17);
  }
  for (const y of [0.25, 0.65])
    for (const z of [-0.085, 0.085]) {
      tube(-0.63, y, z, 0.63, y, z);
      for (const x of [-0.63, 0.63]) tube(x, y, z, x, y, z * 2, 0.016);
    }
  const rails = new THREE.Mesh(
    mergeGeometries(bars),
    new THREE.MeshStandardMaterial({ color: 0xaeb6b5, roughness: 0.45, metalness: 0.54 })
  );
  bars.forEach((b) => b.dispose());
  rails.castShadow = true;
  group.add(rails);
  const wheelGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.051, 12);
  wheelGeo.rotateZ(Math.PI * 0.5);
  const wheels = new THREE.InstancedMesh(
    wheelGeo,
    new THREE.MeshStandardMaterial({ color: 0x252d30, roughness: 0.92 }),
    4
  );
  const pose = new THREE.Object3D();
  let n = 0;
  for (const x of [-0.63, 0.63])
    for (const z of [-0.17, 0.17]) {
      pose.position.set(x, 0.065, z);
      pose.updateMatrix();
      wheels.setMatrixAt(n++, pose.matrix);
    }
  group.add(wheels);
  const leather = new THREE.TextureLoader().load('/assets/equipment/streetball.webp');
  leather.colorSpace = THREE.SRGBColorSpace;
  const ballMaterial = new THREE.MeshStandardMaterial({ map: leather, color: 0xc6a88e, roughness: 0.76 });
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 18, 14), ballMaterial, 8);
  n = 0;
  for (const y of [0.352, 0.752]) {
    const xs = y > 0.5 ? [-0.44, -0.17, 0.21] : [-0.49, -0.245, 0, 0.245, 0.49];
    for (const x of xs) {
      pose.position.set(x, y, 0);
      pose.rotation.set(n * 0.47, n * 1.12, n * 0.31);
      pose.updateMatrix();
      balls.setMatrixAt(n++, pose.matrix);
    }
  }
  balls.castShadow = true;
  group.add(balls);
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(96, 96);
  ctx.translate(1, 0.5);
  function blot(x: number, z: number, w: number, d: number, strength: number) {
    ctx.save();
    ctx.translate(x, z);
    ctx.scale(w, d);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(1,7,12,' + strength + ')');
    g.addColorStop(1, 'rgba(1,7,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  blot(0, 0, 0.91, 0.38, 0.56);
  for (const x of [-0.63, 0.63]) for (const z of [-0.17, 0.17]) blot(x, z, 0.13, 0.09, 0.9);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.006;
  group.add(shadow);
  return group;
}
