import * as THREE from 'three';
import { coastalSurfaceMap } from './surfWater';

type Water = (x: number, z: number, t: number) => number;
export function makeBreachSpray() {
  const group = new THREE.Group();
  const sides = 64,
    rows = 9,
    points = new Float32Array((sides + 1) * rows * 3),
    params: number[] = [],
    idx: number[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i <= sides; i++) {
      params.push(i / sides, j / (rows - 1));
      if (i < sides && j < rows - 1) {
        const a = j * (sides + 1) + i;
        idx.push(a, a + 1, a + sides + 2, a, a + sides + 2, a + sides + 1);
      }
    }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute(
    'position',
    new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage),
  );
  surface.setAttribute('uv', new THREE.Float32BufferAttribute(params, 2));
  surface.setIndex(idx);
  const curtain = new THREE.Mesh(
    surface,
    new THREE.ShaderMaterial({
      uniforms: { age: { value: 0 }, detail: { value: coastalSurfaceMap() } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float age;uniform sampler2D detail;varying vec2 v;void main(){
      float ripple=.5+.5*sin(v.x*119.+4.3*sin(v.x*40.)+v.y*8.-age*5.);
      float foam=smoothstep(.21,.66,v.y*.67+ripple*.39)*(.78+.22*ripple);
      float spread=smoothstep(0.,.09,age)*(1.-smoothstep(.44,1.19,age));
      vec4 cells=texture2D(detail,vec2(v.x*4.7+.09*age,.46*v.y-.17*age));
      float tear=smoothstep(.13,.56,cells.r+.16*sin(v.x*57.+cells.g*4.));
      float edge=smoothstep(.01,.17,v.y)*(1.-smoothstep(.55,1.,v.y))*tear;
      gl_FragColor=vec4(mix(vec3(.025,.22,.22),vec3(.83,.94,.90),foam),spread*(.12+.59*foam)*edge);
      #include <colorspace_fragment>
    }`,
    }),
  );
  curtain.name = 'Water displaced by the breach';
  curtain.frustumCulled = false;
  curtain.renderOrder = 3;
  group.add(curtain);
  const count = 76,
    geometry = new THREE.BufferGeometry(),
    drops = new Float32Array(count * 3),
    amount = new Float32Array(count),
    seeds: number[] = [];
  for (let i = 0; i < count; i++)
    seeds.push(((43 * i + 17) % 79) / 79, ((37 * i) % 83) / 83, ((31 * i + 9) % 89) / 89);
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(drops, 3).setUsage(THREE.DynamicDrawUsage),
  );
  geometry.setAttribute(
    'amount',
    new THREE.BufferAttribute(amount, 1).setUsage(THREE.DynamicDrawUsage),
  );
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 3));
  const ribbons = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { pixels: { value: 640 } },
      vertexShader: `attribute vec3 seed;attribute float amount;uniform float pixels;varying float a,v;
    void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(pixels*(.021+.062*seed.z)/max(1.,-mv.z),1.,8.);a=amount;v=seed.y;}
    `,
      fragmentShader: `varying float a,v;void main(){vec2 p=gl_PointCoord-.5;p.x=(p.x+p.y*(.18+v*.24))*1.61;
      gl_FragColor=vec4(.87,.96,1.,a*(1.-smoothstep(.09,.5,length(p))));
      #include <colorspace_fragment>
    }`,
    }),
  );
  ribbons.name = 'Water shedding from the flukes';
  ribbons.frustumCulled = false;
  ribbons.renderOrder = 4;
  const res = new THREE.Vector2();
  ribbons.onBeforeRender = (r) =>
    (ribbons.material.uniforms.pixels.value = r.getDrawingBufferSize(res).y);
  group.add(ribbons);

  function crown(
    x: number,
    z: number,
    age: number,
    heading: number,
    size: number,
    t: number,
    water: Water,
  ) {
    curtain.visible = age > 0 && age < 1.2;
    if (!curtain.visible) return;
    const curl = Math.sin(Math.PI * Math.min(1, age / 0.96)) ** 0.75;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i <= sides; i++) {
        const u = j / (rows - 1),
          a = (Math.PI * 2 * i) / sides;
        const asym = 0.94 + 0.13 * Math.sin(5 * a + 0.44) + 0.075 * Math.sin(11 * a - 0.61);
        const r = size * (0.24 + 0.95 * Math.sqrt(age + 0.01) + 0.31 * u) * asym;
        const px = x + heading * (r * Math.cos(a) * 1.13 + age * 0.38),
          pz = z + r * Math.sin(a) * 0.78;
        const ridge =
          Math.sin(Math.PI * u) * (0.38 + 0.12 * Math.sin(4 * a + 0.075) + 0.082 * Math.sin(9 * a));
        const k = (j * (sides + 1) + i) * 3;
        points[k] = px;
        points[k + 1] = water(px, pz, t) + 0.046 + curl * size * ridge;
        points[k + 2] = pz;
      }
    curtain.material.uniforms.age.value = age;
    surface.getAttribute('position').needsUpdate = true;
  }
  function tail(
    age: number,
    flight: number,
    arcHeight: number,
    speed: number,
    size: number,
    heading: number,
    xAt: (s: number) => number,
    zAt: (s: number) => number,
    t: number,
    water: Water,
  ) {
    ribbons.visible = age >= 0.1 && age < flight + 0.15;
    if (!ribbons.visible) return;
    for (let i = 0; i < count; i++) {
      const k = i * 3,
        f = seeds[k],
        side = seeds[k + 1] * 2 - 1,
        grain = seeds[k + 2];
      const emitted = flight * (0.1 + 0.48 * f),
        dt = age - emitted,
        u = emitted / flight;
      const pitch = Math.atan2((4 * arcHeight * (1 - 2 * u)) / flight, speed);
      const trailing = 0.74 + 0.58 * grain;
      const x0 = xAt(emitted) - heading * size * Math.cos(pitch) * trailing,
        z0 = zAt(emitted) + side * 0.31 * size;
      const start =
        water(x0, z0, t) + size * (4 * arcHeight * u * (1 - u) - 0.76 - Math.sin(pitch) * trailing);
      const airborne = Math.max(0, dt);
      const px = x0 + heading * speed * (0.4 + 0.32 * grain) * airborne,
        pz = z0 + side * 0.52 * airborne;
      const lift = 0.31 * Math.max(0, (4 * arcHeight * (1 - 2 * u)) / flight) + 0.2 + grain * 0.24;
      const y = start + size * (lift * airborne - 4.9 * airborne * airborne);
      drops[k] = px;
      drops[k + 1] = y;
      drops[k + 2] = pz;
      amount[i] =
        dt > 0 && dt < 0.94 && y > water(px, pz, t) + 0.018
          ? Math.min(0.86, 0.21 + dt * 6) * (1 - THREE.MathUtils.smoothstep(dt, 0.42, 0.94))
          : 0;
    }
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('amount').needsUpdate = true;
  }
  function hide() {
    curtain.visible = ribbons.visible = false;
  }
  hide();
  return { group, crown, tail, hide };
}
