import * as THREE from 'three';
import { CoastalModel } from './coastalModels';
import { buildPointBreak } from './pointBreak';

function sunriseSky() {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(89, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec3 ray;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.17,73.51)))*976.54);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
      void main(){
        vec3 d=normalize(ray);
        float altitude=max(0.,d.y);
        vec3 c=mix(vec3(.79,.84,.74),vec3(.13,.49,.71),pow(min(altitude*2.1,1.),.65));
        vec2 uv=d.xz/(.11+altitude)*vec2(1.3,2.8);
        float clouds=.54*n(uv)+.27*n(uv*2.18)+.13*n(uv*4.13);
        c=mix(c,vec3(.98,.94,.81),smoothstep(.49,.68,clouds)*smoothstep(-.02,.09,d.y)*.77);
        float sun=max(0.,dot(d,normalize(vec3(-.51,.18,-.84))));
        c+=vec3(.28,.18,.076)*pow(sun,12.)+vec3(.8,.72,.47)*smoothstep(.9992,.9997,sun);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  return sky;
}

function foreshoreSign() {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 280;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#194849';
  ctx.fillRect(0, 0, 1200, 280);
  ctx.fillStyle = '#0f3538';
  ctx.fillRect(0, 201, 1200, 79);
  ctx.fillStyle = '#ffcf63';
  ctx.fillRect(0, 0, 13, 280);
  ctx.fillStyle = '#ffb453';
  ctx.beginPath();
  ctx.arc(122, 111, 61, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#194849';
  ctx.fillRect(48, 136, 151, 45);
  for (let row = 0; row < 3; row++) {
    ctx.strokeStyle = ['#fff3c2', '#8fd0bb', '#60a89a'][row];
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(43, 142 + row * 15);
    ctx.bezierCurveTo(84, 121 + row * 15, 122, 161 + row * 15, 191, 141 + row * 15);
    ctx.stroke();
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8f2d9';
  ctx.font = '900 103px Helvetica Neue,Arial,sans-serif';
  ctx.fillText('ALEX HEADLAND', 223, 158, 925);
  ctx.font = 'bold 32px Helvetica Neue,Arial,sans-serif';
  ctx.fillStyle = '#a8d6bf';
  ctx.fillText('B L A C K T O P', 225, 252);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f6cc77';
  ctx.fillText('S P X 1 0 0', 1140, 252);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.28, 1.0),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
  );
  mesh.position.set(-5.68, 1.12, -9.75);
  return mesh;
}

function rescueChair(m: CoastalModel, x: number, z: number) {
  const timber = 0xb58a56,
    coral = 0xb44732;
  for (const dx of [-0.55, 0.55])
    for (const dz of [-0.41, 0.41])
      m.rod(timber, [x + dx * 1.35, -0.27, z + dz * 1.3], [x + dx, 1.61, z + dz], 0.052);
  m.block(0xe2c78b, [x, 1.31, z], [1.4, 0.11, 1]);
  m.block(coral, [x, 1.65, z], [1.15, 0.09, 0.53]);
  m.block(coral, [x, 1.87, z - 0.25], [1.16, 0.42, 0.072], [-0.12, 0, 0]);
  for (let i = 0; i < 4; i++)
    m.rod(
      timber,
      [x - 0.53, 0.04 + i * 0.31, z + 0.56 - i * 0.025],
      [x + 0.53, 0.04 + i * 0.31, z + 0.56 - i * 0.025],
      0.032,
    );
  for (const dx of [-0.57, 0.57])
    m.rod(timber, [x + dx, 1.35, z - 0.4], [x + dx, 2.59, z - 0.4], 0.045);
  m.block(0xf2c861, [x, 2.6, z], [1.72, 0.075, 1.3], [-0.09, 0, 0]);
  m.block(coral, [x, 2.53, z + 0.63], [1.72, 0.11, 0.041], [-0.09, 0, 0]);
  // Two rescue boards lean against the station, with distinct rail and deck stripes.
  for (let i = 0; i < 2; i++) {
    const px = x - 0.98 - i * 0.38,
      angle = 0.17 + i * 0.09;
    m.ellipsoid(i ? 0xe9af22 : 0xcd4a35, [px, 0.71, z + 0.02], [0.225, 1.04, 0.075], [0.1, 0, angle]);
    m.ellipsoid(0xf8dfb0, [px, 0.77, z + 0.085], [0.039, 0.84, 0.011], [0.1, 0, angle]);
  }
}

function umbrella(m: CoastalModel, x: number, z: number, color: number) {
  const y = -0.53,
    h = y + 1.77;
  m.rod(0xaa8254, [x, y, z], [x, h + 0.12, z], 0.026);
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6,
      b = ((k + 1) * Math.PI) / 6,
      mid = (a + b) / 2;
    const hue = k % 2 ? 0xf5dfaf : color;
    const p: [number, number, number] = [x + Math.cos(a) * 1.04, h - 0.35, z + Math.sin(a) * 1.04];
    const q: [number, number, number] = [x + Math.cos(b) * 1.04, h - 0.35, z + Math.sin(b) * 1.04];
    m.face(hue, [x, h + 0.065, z], p, q);
    m.face(hue, p, q, [x + Math.cos(mid) * 1.08, h - 0.44, z + Math.sin(mid) * 1.08]);
  }
  m.block(color, [x + 0.4, y + 0.04, z + 0.68], [0.55, 0.025, 1.29], [0, 0.28, 0]);
}

/** Original coastal set. The beach is constructed on first SPX100 entry and reused across matches. */
export function buildAlexHeadland(lowQuality: boolean) {
  const group = new THREE.Group();
  group.name = 'Alex Headland foreshore';
  let seed = 9124;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const water = buildPointBreak(lowQuality);
  group.add(sunriseSky(), water.group);
  const props = new CoastalModel();
  props.block(0x7b8250, [0, -0.16, 2.4], [61, 0.16, 27]);
  props.block(0xb5a185, [0, -0.062, 0.05], [22, 0.095, 18.8]);

  // Sun-worn timber rail, with shadows painted into the verge at broadcast distance.
  props.block(0x77734e, [0, -0.067, -9.55], [38, 0.008, 0.16]);
  for (let i = -8; i <= 8; i++) {
    const x = i * 2.63;
    props.block(0xa3987d, [x, 0.39, -9.9], [0.115, 1.05, 0.12]);
    props.block(0xc0ad8b, [x, 0.94, -9.9], [0.13, 0.14, 0.145]);
  }
  for (const y of [0.38, 0.77]) props.block(0xb7aa88, [0, y, -9.91], [42, 0.074, 0.11]);
  for (const x of [-7.35, -4.01]) {
    props.block(0x614e3a, [x, 0.65, -9.84], [0.12, 1.5, 0.16]);
  }
  const rockShape = new THREE.IcosahedronGeometry(1, 1);
  const vertices = rockShape.getAttribute('position'),
    minerals: number[] = [];
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i);
    const seam = Math.sin(x * 13 + z * 7) * Math.sin(y * 14 + z * 3);
    const size = 1 + 0.13 * Math.sin(6 * x + z * 1.4) + 0.06 * seam;
    vertices.setXYZ(i, x * size, Math.min(0.76, y * size), z * size);
    const weather = 0.62 + 0.29 * THREE.MathUtils.smoothstep(y, -0.45, 0.75) + 0.07 * seam;
    minerals.push(weather, weather * 0.99, weather * 0.95);
  }
  rockShape.setAttribute('color', new THREE.Float32BufferAttribute(minerals, 3));
  rockShape.computeVertexNormals();
  for (let i = 0; i < 52; i++) {
    const x = 12 + i * 0.4 + rand() * 2.4,
      z = -15.5 - i * 0.37 - rand() * 2;
    const size = 0.45 + rand() * 1.85;
    props.part(
      rockShape,
      [0x8a7c68, 0xab9374, 0x796c60, 0x9d866c][i % 4],
      [x, -0.52 + rand() * 0.18, z],
      [size * 1.6, size * 0.64, size * 1.2],
      [rand() * 0.4, rand() * 3, rand() * 0.25],
    );
  }
  for (let i = 0; i < 48; i++) {
    const x = (rand() - 0.5) * 44,
      z = -32 - i * 0.32;
    if (x < 11) continue;
    props.part(
      rockShape,
      0x698174,
      [x + 12, rand() * 0.45 - 0.5, z],
      [2.5, 1 + rand() * 1.8, 2.9],
      [0.03, rand() * 6, 0.07],
    );
  }
  rockShape.dispose();

  // Norfolk Island pines have tiered horizontal whorls and tapered clumps of needles.
  const canopy = [0x315744, 0x3b654c, 0x4c7153, 0x637e56];
  for (const [x, z, h] of [
    [-13.8, -6.3, 8.7],
    [-10.65, -11.8, 7.7],
    [-18.8, -9.5, 9.5],
    [13.4, -8.4, 8.4],
    [19.8, -13.3, 7.5],
    [23, -13.4, 8.1],
  ]) {
    props.rod(0x77664f, [x, -0.23, z], [x, h, z], 0.12);
    for (let tier = 0; tier < 11; tier++) {
      const y = h * (0.25 + tier * 0.071),
        spread = h * (0.24 - tier * 0.019);
      for (let k = 0; k < 12; k++) {
        const a = (k * 2 * Math.PI) / 12 + tier * 0.69 + 0.16 * rand(),
          length = spread * (0.76 + 0.34 * rand());
        const dx = Math.cos(a),
          dz = Math.sin(a);
        const point = (along: number, side: number, rise: number): [number, number, number] => [
          x + dx * length * along - dz * length * side,
          y + length * (0.48 * (1 - along) * (1 - along) - 0.12 * along + 0.19 * along * along + rise),
          z + dz * length * along + dx * length * side,
        ];
        const green = canopy[Math.floor(rand() * 3)];
        // Layered sprays of needles split to each side of the central stem.
        for (const side of [-1, 1]) {
          for (let j = 0; j < 6; j++) {
            const f = j * 0.135,
              width = (0.155 + 0.105 * Math.sin(f * 3)) * (1 - f * 0.7);
            const stem = point(f, 0, 0.055),
              next = point(f + 0.24, 0, 0);
            const shoulder = point(f + 0.09, width * side * 0.63, -0.008);
            const tip = point(f + 0.265, width * side, -0.03 + rand() * 0.105);
            props.face(green, stem, shoulder, next);
            props.face(canopy[(k + j) % 4], shoulder, tip, next);
            props.face(green, point(f + 0.015, 0, -0.055), tip, shoulder);
          }
          props.face(green, point(0.7, 0, 0.05), point(0.85, 0.095 * side, -0.025), point(1, 0, 0.015));
        }
      }
    }
  }

  // Small drifts of dune grass keep the open sand and patrol flags visible.
  for (let i = 0; i < 90; i++) {
    const x = rand() * 43 - 21.5,
      z = -10.3 - rand() * 1.4;
    for (let k = 0; k < 8; k++) {
      const a = rand() * Math.PI * 2,
        len = 0.16 + rand() * 0.4,
        dx = Math.cos(a),
        dz = Math.sin(a);
      const p = x + (rand() - 0.5) * 0.32,
        q = z + (rand() - 0.5) * 0.32;
      props.face(
        [0x7d803f, 0x939a55, 0xb19f5d][k % 3],
        [p - 0.033 * dz, -0.2, q + 0.033 * dx],
        [p + 0.033 * dz, -0.2, q - 0.033 * dx],
        [p + dx * len, 0.02 + 0.45 * len, q + dz * len],
      );
    }
  }
  rescueChair(props, -10.5, -13.25);
  umbrella(props, 9.6, -14.3, 0xc95f43);
  umbrella(props, -15.3, -14.5, 0x3a9292);

  // The red-over-yellow flags mark the local patrolled swim area.
  const flags: THREE.Mesh[] = [];
  for (const [x, z] of [
    [-7.8, -15.3],
    [6.3, -14.8],
  ]) {
    props.rod(0xa58664, [x, -0.62, z], [x, 1.91, z], 0.027);
    const f = new CoastalModel();
    for (let k = 0; k < 6; k++) {
      const a = k * 0.115,
        b = (k + 1) * 0.115,
        ya = Math.sin(k * 0.86) * 0.052,
        yb = Math.sin((k + 1) * 0.86) * 0.052;
      for (let stripe = 0; stripe < 2; stripe++) {
        const h = 0.48 - stripe * 0.24,
          c = stripe ? 0xf5c336 : 0xd04432;
        f.face(c, [a, h - a * 0.12, ya], [b, h - b * 0.12, yb], [b, h - 0.24 - b * 0.12, yb]);
        f.face(c, [a, h - a * 0.12, ya], [b, h - 0.24 - b * 0.12, yb], [a, h - 0.24 - a * 0.12, ya]);
      }
    }
    const flag = f.mesh('Surf patrol flag');
    flag.position.set(x, 1.39, z);
    flags.push(flag);
    group.add(flag);
  }

  const scenery = props.mesh('Foreshore rail, pines, dunes and surf patrol');
  group.add(scenery, foreshoreSign());
  let breeze = 0;
  return {
    group,
    setLowQuality: water.setLowQuality,
    update(delta: number, quiet: boolean) {
      water.update(delta, quiet);
      if (quiet) return;
      breeze += Math.min(0.1, Math.max(0, delta));
      flags.forEach((f, i) => {
        f.rotation.y = Math.sin(breeze * 2.3 + i) * 0.13;
        f.rotation.z = 0.04 * Math.sin(breeze * 3.4 + i);
      });
    },
  };
}
