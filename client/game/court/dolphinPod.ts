import * as THREE from 'three';
import { makeBreachSpray } from './breachSpray';

type Water = (x: number, z: number, seconds: number) => number;
type Point = [number, number, number];
const TAU = Math.PI * 2;
const smooth = THREE.MathUtils.smoothstep;
const dark = new THREE.Color(0x38586a),
  flank = new THREE.Color(0x76919a),
  pearl = new THREE.Color(0xc7d4cc);
const finColor = new THREE.Color(0x486a79);
const jointX = [0, -0.45, -0.86, -1.23];
const surface = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.36,
  metalness: 0.07,
  fog: false,
  side: THREE.DoubleSide,
});
type Section = readonly [number, number, number, number];

// Tailstock, torso, melon and rostrum form one continuous skin. The upper head
// profile drops sharply to the beak while the lower jaw continues forward.
const sections: Section[] = [
  [-1.56, 0.012, 0.013, 0.014],
  [-1.45, 0.081, 0.077, 0.012],
  [-1.28, 0.105, 0.119, 0.023],
  [-1.1, 0.124, 0.154, 0.032],
  [-0.86, 0.156, 0.212, 0.049],
  [-0.61, 0.204, 0.26, 0.055],
  [-0.31, 0.251, 0.306, 0.045],
  [0.03, 0.29, 0.337, 0.028],
  [0.35, 0.285, 0.322, 0.018],
  [0.57, 0.255, 0.297, 0.016],
  [0.73, 0.214, 0.247, 0.013],
  [0.86, 0.183, 0.175, -0.01],
  [0.96, 0.126, 0.087, -0.074],
  [1.13, 0.089, 0.062, -0.098],
  [1.28, 0.065, 0.047, -0.093],
  [1.37, 0.028, 0.024, -0.082],
  [1.39, 0.002, 0.003, -0.079],
];
function profile(x: number, field: 1 | 2 | 3) {
  let i = 0;
  while (i < sections.length - 2 && sections[i + 1][0] < x) i++;
  const p = sections[Math.max(i - 1, 0)],
    a = sections[i],
    b = sections[i + 1],
    n = sections[Math.min(i + 2, sections.length - 1)];
  const span = b[0] - a[0],
    t = THREE.MathUtils.clamp((x - a[0]) / span, 0, 1);
  const m0 = (span * (b[field] - p[field])) / (b[0] - p[0]);
  const m1 = (span * (n[field] - a[field])) / (n[0] - a[0]);
  return (
    (2 * t * t * t - 3 * t * t + 1) * a[field] +
    (t * t * t - 2 * t * t + t) * m0 +
    (-2 * t * t * t + 3 * t * t) * b[field] +
    (t * t * t - t * t) * m1
  );
}

function sculpt() {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  function vertex(x: number, y: number, z: number, c: THREE.Color) {
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
  }
  function rings(
    count: number,
    sides: number,
    sample: (span: number, angle: number) => void,
    reverse = false,
  ) {
    const base = positions.length / 3;
    for (let i = 0; i <= count; i++) {
      for (let k = 0; k < sides; k++) {
        sample(i / count, (k * TAU) / sides);
        if (i === count) continue;
        const a = base + i * sides + k,
          b = base + i * sides + ((k + 1) % sides);
        const p = [a, a + sides, b + sides, a, b + sides, b];
        if (reverse) p.reverse();
        indices.push(...p);
      }
    }
  }
  const paint = new THREE.Color();
  rings(85, 32, (u, angle) => {
    const x = -1.56 + 2.95 * u,
      up = Math.sin(angle),
      side = Math.cos(angle);
    const h = profile(x, 2),
      w = profile(x, 1);
    const bellyBoundary = -0.38 + 0.18 * Math.sin((x + 0.45) * 3.0) - 0.17 * smooth(x, 0.45, 0.91);
    paint
      .copy(pearl)
      .lerp(flank, smooth(up, bellyBoundary - 0.24, bellyBoundary + 0.22))
      .lerp(dark, smooth(up, 0.08, 0.94));
    // Dark eye-to-flipper band follows the contour of the flank.
    const band = Math.exp(-(((up + 0.04 - 0.2 * (x - 0.51)) / 0.17) ** 2 + ((x - 0.65) / 0.42) ** 2));
    paint.multiplyScalar(1 - 0.19 * band);
    vertex(x, profile(x, 3) + h * up, w * side, paint);
  });

  const axisColor = (light: number) => paint.copy(finColor).multiplyScalar(light);
  // A falcate dorsal fin. Elliptical cross sections give it a full leading edge
  // and a thin swept trailing edge rather than the face of a flat triangle.
  rings(
    18,
    16,
    (u, angle) => {
      const leading = 0.19 - 0.24 * u - 0.35 * u * u;
      const trailing = -0.5 + 0.21 * Math.sin(Math.PI * u) - 0.1 * u + 0.19 * u * u;
      const mid = (leading + trailing) / 2;
      vertex(
        mid + ((leading - trailing) * Math.cos(angle)) / 2,
        0.25 + 0.55 * u,
        (0.056 * (1 - u) ** 0.65 + 0.001) * Math.sin(angle),
        axisColor(1.04 - 0.23 * u),
      );
    },
    true,
  );
  for (const sign of [-1, 1]) {
    // Pectoral blades leave the chest, sweep back, and dip at the tips.
    rings(
      25,
      22,
      (u, a) => {
        const taper = Math.sqrt(Math.max(0, 1 - u * u)),
          chord = 0.42 * taper + 0.004;
        const sweep = 0.41 - 0.475 * u - 0.105 * u * u,
          rib = 0.073 * taper + 0.002;
        const across = 0.5 * chord * Math.cos(a),
          camber = 0.13 + 0.28 * u;
        vertex(
          sweep + across,
          -0.076 - 0.245 * u + 0.036 * Math.sin(Math.PI * u) + across * camber + rib * Math.sin(a),
          sign * (0.174 + 0.478 * u + 0.018 * Math.sin(a) * taper),
          axisColor(0.99 - 0.13 * u),
        );
      },
      sign > 0,
    );
    // Each horizontal fluke has a recurved tip, a leading shoulder, and the
    // notched trailing edge where the two lobes meet the narrow peduncle.
    rings(
      22,
      16,
      (u, a) => {
        const leading = -1.26 - 0.12 * u - 0.32 * u * u;
        const trailing = -1.51 - 0.21 * Math.sin(Math.PI * u) - 0.19 * u;
        const mid = (leading + trailing) * 0.5;
        vertex(
          mid + (leading - trailing) * 0.5 * Math.cos(a),
          0.006 +
            0.042 * Math.sin(Math.PI * u) -
            0.036 * u +
            (0.043 * (1 - u) ** 0.64 + 0.001) * Math.sin(a),
          sign * (0.014 + 0.57 * u),
          axisColor(1.04 - 0.16 * u),
        );
      },
      sign > 0,
    );
  }

  function ellipsoid(center: Point, radius: Point, color: THREE.Color) {
    rings(
      8,
      14,
      (u, a) => {
        const phi = 0.002 + (Math.PI - 0.004) * u;
        vertex(
          center[0] + radius[0] * Math.cos(phi),
          center[1] + radius[1] * Math.sin(phi) * Math.sin(a),
          center[2] + radius[2] * Math.sin(phi) * Math.cos(a),
          color,
        );
      },
      true,
    );
  }
  const ink = new THREE.Color(0x1b333d),
    highlight = new THREE.Color(0xe7f6f0);
  for (const sign of [-1, 1]) {
    ellipsoid([0.758, 0.04, sign * 0.215], [0.048, 0.027, 0.016], ink);
    ellipsoid([0.775, 0.048, sign * 0.228], [0.009, 0.008, 0.004], highlight);
    // The mouth line follows the rostrum into the characteristic upturned gape.
    rings(
      20,
      6,
      (u, a) => {
        const x = 0.81 + u * 0.53,
          center = profile(x, 3);
        const y = center - 0.018 + 0.034 * Math.exp(-u * 12);
        const r = profile(x, 1) * Math.sqrt(Math.max(0, 1 - ((y - center) / profile(x, 2)) ** 2));
        vertex(x, y + 0.006 * Math.sin(a), sign * (r + 0.0015 + 0.003 * Math.cos(a)), ink);
      },
      sign < 0,
    );
  }
  ellipsoid([0.47, 0.324, -0.003], [0.048, 0.005, 0.025], ink);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const bones: number[] = [],
    weights: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    let joint = 0;
    while (joint < jointX.length - 2 && x < jointX[joint + 1]) joint++;
    const blend = smooth(-x, -jointX[joint], -jointX[joint + 1]);
    bones.push(joint, joint + 1, 0, 0);
    weights.push(1 - blend, blend, 0, 0);
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  return geometry;
}

let shape: THREE.BufferGeometry | undefined;
function swimmer() {
  shape ??= sculpt();
  const skin = new THREE.SkinnedMesh(shape, surface);
  const chain = jointX.map(() => new THREE.Bone());
  for (let j = 1; j < chain.length; j++) {
    chain[j].position.x = jointX[j] - jointX[j - 1];
    chain[j - 1].add(chain[j]);
  }
  skin.add(chain[0]);
  skin.bind(new THREE.Skeleton(chain));
  // The skin's computed bounds vary during a stroke; only three swimmers exist.
  skin.frustumCulled = false;
  skin.rotation.order = 'YXZ';
  return { skin, chain };
}

function waterMark(mode: 'wake' | 'splash' | 'shadow') {
  const geometry = new THREE.PlaneGeometry(1, 1, 10, 7);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { age: { value: 0 }, strength: { value: 1 } },
    vertexShader: `varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float age,strength;varying vec2 p;
      float hash(vec2 v){return fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5453);}
      void main(){float ripple=sin(p.x*23.+p.y*12.-age*5.)*sin(p.y*17.+age*3.);
        ${
          mode === 'wake'
            ? `float q=.5-.5*p.x;float edge=abs(abs(p.y)-(.04+.70*q));
        float mask=(1.-smoothstep(.025,.17,edge))*(1.-smoothstep(.65,1.,q))*(.62+.34*ripple);`
            : mode === 'shadow'
              ? `float mask=(1.-smoothstep(.12,1.,length(p*vec2(1.0,1.08))))*(.85+.12*ripple);`
              : `float radius=length(vec2(p.x,p.y*.95));float ang=atan(p.y,p.x);
        float arc=.22+.56*age+.046*sin(ang*7.+age*3.)+.021*sin(ang*13.);
        float churn=.5+.5*sin(12.*p.x+sin(p.y*9.+ang*4.+age)*3.)*sin(15.*p.y-age*3.);
        float mask=(1.-smoothstep(.019,.20,abs(radius-arc)))*(.49+.28*ripple+.24*churn);
        mask+=.84*(1.-smoothstep(.10,.64,radius))*(1.-age)*(.55+.45*churn);`
        }
        gl_FragColor=vec4(${mode === 'shadow' ? 'vec3(.032,.17,.20)' : 'vec3(.84,.98,1.)'},clamp(mask*strength,0.,1.));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = mode === 'shadow' ? 1 : 2;
  const pos = geometry.getAttribute('position'),
    uv = geometry.getAttribute('uv');
  function draw(
    x: number,
    z: number,
    len: number,
    width: number,
    heading: number,
    age: number,
    opacity: number,
    t: number,
    water: Water,
  ) {
    mesh.visible = opacity > 0.012;
    if (!mesh.visible) return;
    for (let i = 0; i < uv.count; i++) {
      const px = x + heading * (uv.getX(i) - 0.5) * len,
        pz = z + (0.5 - uv.getY(i)) * width;
      pos.setXYZ(i, px, water(px, pz, t) + 0.034, pz);
    }
    pos.needsUpdate = true;
    material.uniforms.age.value = age;
    material.uniforms.strength.value = opacity;
  }
  return { mesh, draw };
}

function droplets() {
  const total = 58,
    geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(new Float32Array(total * 3), 3);
  const opacity = new THREE.Float32BufferAttribute(new Float32Array(total), 1);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('amount', opacity);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float amount;varying float a;void main(){a=amount;vec4 eye=modelViewMatrix*vec4(position,1.);
       gl_PointSize=clamp(65.*amount/(-eye.z),1.,4.);gl_Position=projectionMatrix*eye;}`,
    fragmentShader: `varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.91,.98,1.,a*(1.-smoothstep(.32,1.,r)));
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Points(geometry, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const drops = Array.from({ length: total }, (_, i) => {
    const a = 2.39996 * i;
    return {
      x: Math.cos(a) * (0.35 + (0.95 * ((i * 11) % 29)) / 29),
      z: Math.sin(a) * (0.35 + (0.95 * ((i * 11) % 29)) / 29),
      y: 1.4 + (2.6 * ((i * 7) % 31)) / 31,
      delay: (0.055 * (i % 7)) / 7,
    };
  });
  function draw(x: number, y: number, z: number, age: number, dir: number, scale: number) {
    mesh.visible = age > 0 && age < 0.86;
    if (!mesh.visible) return;
    drops.forEach((d, i) => {
      const a = Math.max(0, age - d.delay);
      const h = d.y * a - 4.6 * a * a;
      positions.setXYZ(i, x + (d.x + 0.42 * dir) * scale * a, y + h * scale, z + d.z * scale * a);
      opacity.setX(i, h > 0 ? Math.min(1, Math.max(0, (0.86 - a) * 1.7)) : 0);
    });
    opacity.needsUpdate = positions.needsUpdate = true;
  }
  return { mesh, draw };
}

export function makeDolphinPod(waterAt: Water) {
  const group = new THREE.Group();
  group.name = 'Bottlenose pod';
  const animals = [1, 0.78, 0.94].map((size, index) => {
    const animal = swimmer(),
      wake = waterMark('wake'),
      ring = waterMark('splash'),
      shade = waterMark('shadow'),
      spray = droplets(),
      breach = makeBreachSpray();
    animal.skin.name = ['Adult bottlenose', 'Calf bottlenose', 'Trailing bottlenose'][index];
    animal.skin.scale.setScalar(size);
    group.add(animal.skin, wake.mesh, ring.mesh, shade.mesh, spray.mesh, breach.group);
    return { ...animal, wake, ring, shade, spray, breach, size };
  });
  function update(elapsed: number, t: number, quiet: boolean) {
    const event = Math.floor(elapsed / 32),
      cycle = elapsed - event * 32;
    const heading = event % 2 === 0 ? 1 : -1;
    animals.forEach(({ skin, chain, wake, ring, shade, spray, breach, size }, i) => {
      const launch = 5.45 + [0, 0.88, 2.36][i] + 0.32 * Math.sin(event * 0.92 + i);
      const age = cycle - launch,
        fullBreach = i === event % 3 || i === 0;
      const flight = fullBreach ? 1.52 - 0.08 * i : 1.08 + 0.08 * i;
      const height = fullBreach ? 2.34 - 0.12 * i : 1.16 + 0.12 * i;
      const speed = fullBreach ? 3.93 : 4.28;
      const below = 0.76,
        start = heading === 1 ? -16.4 : 7.4;
      const beginX = start + heading * (i * 1.8 + Math.sin(event * 1.7) * 1.1);
      const beginZ = -34.2 - i * 1.75 + Math.sin(event * 1.2) * 0.8;
      const xAt = (s: number) => beginX + heading * speed * s;
      const zAt = (s: number) => beginZ + s * (i === 0 ? -0.48 : 0.3);
      const x = xAt(age),
        z = zAt(age);
      const phase = THREE.MathUtils.clamp(age / flight, 0, 1);
      const tailBeat = elapsed * (i === 1 ? 8.3 : 6.9) + i * 1.22;
      const approach = age < 0,
        post = age - flight;
      const diving = post > 0;
      const roll = approach ? Math.exp(-(((age + 1.45) / 0.46) ** 2)) : 0;
      const inView = !quiet && age > -2.65 && age < flight + 1.48;
      skin.visible = inView;
      if (inView) {
        const arc = 4 * height * phase * (1 - phase);
        let y = arc - below;
        let pitch = Math.atan2((4 * height * (1 - 2 * phase)) / flight, speed);
        if (approach) {
          const lift = 1 - smooth(-age, 0.0, 0.52);
          y = -1.24 + 0.48 * lift + 0.99 * roll;
          pitch = pitch * lift - 0.13 * roll * (age + 1.45) * 4;
        } else if (diving) {
          y = -below - Math.min(1.55, 3.5 * post);
          pitch *= 1 - 0.76 * smooth(post, 0, 0.95);
        }
        const air = Math.sin(Math.PI * phase);
        skin.position.set(x, waterAt(x, z, t) + y * size, z);
        skin.userData.breachHeight = y * size;
        skin.rotation.y = heading === 1 ? 0.09 : Math.PI - 0.09;
        skin.rotation.z = pitch;
        skin.rotation.x =
          heading * (0.1 * Math.sin(tailBeat * 0.38) + air * (i === 1 ? -0.56 : 0.52) + 0.15 * roll);
        const beat = (1 - 0.68 * air) * Math.sin(tailBeat);
        chain[1].rotation.z = 0.055 * beat + 0.1 * air;
        chain[2].rotation.z = 0.13 * (1 - 0.68 * air) * Math.sin(tailBeat - 0.55) + 0.065 * air;
        chain[3].rotation.z = 0.205 * (1 - 0.66 * air) * Math.sin(tailBeat - 1.15) - 0.092 * air;
        chain[2].rotation.y = 0.045 * Math.sin(tailBeat * 0.47);
        chain[3].rotation.x = 0.075 * Math.sin(tailBeat * 0.56 - 0.5);
      }
      const airborne = inView && !approach && !diving ? Math.sin(Math.PI * phase) : 0;
      shade.draw(
        x + 0.33 * airborne,
        z - 0.38 * airborne,
        3.16 * size,
        1.3 * size,
        heading,
        t,
        0.47 * airborne,
        t,
        waterAt,
      );
      const wakeStrength = inView
        ? roll * 0.81 +
          0.57 * (1 - smooth(Math.abs(age - 0.07), 0.04, 0.4)) +
          0.58 * (1 - smooth(Math.abs(post + 0.03), 0, 0.4))
        : 0;
      wake.draw(
        x - heading * 1.3,
        z,
        3.1 * size,
        1.1 * size,
        heading,
        elapsed,
        wakeStrength,
        t,
        waterAt,
      );
      const exitAge = age - 0.2,
        entryAge = age - (flight - 0.09);
      const landing = entryAge >= 0;
      const hitAge = landing ? entryAge : exitAge,
        hitAt = landing ? flight - 0.09 : 0.2;
      const hitX = xAt(hitAt) + heading * (landing ? 0.48 : -0.48),
        hitZ = zAt(hitAt);
      const active = !quiet && hitAge >= 0 && hitAge < 1.63;
      ring.draw(
        hitX,
        hitZ,
        4.55 * size,
        3.34 * size,
        heading,
        hitAge / 1.63,
        active ? (1 - smooth(hitAge, 0.67, 1.63)) * (landing ? 1 : 0.99) : 0,
        t,
        waterAt,
      );
      spray.draw(
        hitX,
        waterAt(hitX, hitZ, t) + 0.12,
        hitZ,
        active ? hitAge : -1,
        heading,
        (landing ? 1.13 : 1.02) * size,
      );
      if (quiet) breach.hide();
      else {
        breach.crown(
          hitX,
          hitZ,
          active ? hitAge : -1,
          heading,
          (landing ? 1.16 : 1.03) * size,
          t,
          waterAt,
        );
        breach.tail(age, flight, height, speed, size, heading, xAt, zAt, t, waterAt);
      }
    });
  }
  update(0, 0, false);
  return { group, update };
}
