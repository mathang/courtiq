import * as THREE from 'three';
import { CoastalModel, makeCrab, makeDolphin, makeSurfer } from './coastalModels';

const TAU = Math.PI * 2,
  rate = 0.92;
const phaseOffset = (x: number, z: number, t: number) =>
  0.11 * x +
  0.57 * Math.sin(0.22 * x) +
  0.21 * Math.sin(0.42 * x + 0.19 * t) +
  0.81 * Math.sin(0.12 * z + 0.097 * x - 0.14 * t) +
  0.29 * Math.sin(0.21 * z - 0.19 * x + 0.08 * t);
function peakAt(x: number, t: number, cycle: number) {
  const target = Math.PI * 0.5 + cycle * TAU + rate * t;
  let z = (target - 0.11 * x) / 0.84;
  for (let i = 0; i < 4; i++) z = (target - phaseOffset(x, z, t)) / 0.84;
  return z;
}
const sandAt = (x: number, z: number) =>
  Math.min(-0.19, -0.24 + (z + 12) * 0.092 + 0.07 * Math.sin(0.36 * x));
// Keep board and breach contact on the same swell the vertex shader draws.
function waterAt(x: number, z: number, t: number) {
  const phase = 0.84 * z + phaseOffset(x, z, t) - rate * t;
  const amplitude =
    THREE.MathUtils.smoothstep(-z, 14.8, 20.4) * (1 - THREE.MathUtils.smoothstep(-z, 27, 49));
  return (
    -0.79 +
    (0.76 * Math.pow(0.5 + 0.5 * Math.sin(phase), 3) + 0.102 * Math.sin(phase)) * amplitude +
    0.07 * Math.sin(z * 0.34 + x * 0.26 - t * 0.56)
  );
}
const waveMath = `
  float surfacePhase(vec2 p,float t){return .84*p.y+.11*p.x+.57*sin(.22*p.x)+.21*sin(.42*p.x+.19*t)
    +.81*sin(.12*p.y+.097*p.x-.14*t)+.29*sin(.21*p.y-.19*p.x+.08*t)-.92*t;}
  float waterHeight(vec2 p,float t){
    float phase=surfacePhase(p,t);
    float crest=pow(.5+.5*sin(phase),3.);
    return -.79 + (.76*crest+.102*sin(phase))*smoothstep(14.8,20.4,-p.y)*(1.-smoothstep(27.,49.,-p.y)) + .07*sin(p.y*.34+p.x*.26-t*.56);
  }
`;

function waterGeometry(low: boolean) {
  const geometry = new THREE.PlaneGeometry(153, 77, low ? 82 : 154, low ? 59 : 112);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -49.7);
  return geometry;
}

function oceanSurface(clock: { value: number }, low: boolean) {
  const material = new THREE.ShaderMaterial({
    uniforms: { t: clock },
    vertexShader: `
      uniform float t; varying vec3 w; ${waveMath}
      void main(){w=position; w.y=waterHeight(w.xz,t);gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);}
    `,
    fragmentShader: `
      uniform float t; varying vec3 w; ${waveMath}
      float hash(vec2 p){return fract(sin(dot(p,vec2(32.31,53.72)))*1254.232);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
      void main(){
        vec2 p=w.xz;
        float sand=-.24+(p.y+12.)*.092+.07*sin(.36*p.x);
        float depth=w.y-sand;
        float phase=surfacePhase(p,t);
        float r1=noise(p*vec2(2.1,3.8)+vec2(t*.31,-t*.28));
        float r2=noise(p*vec2(.59,1.4)+vec2(-t*.11,t*.14));
        float deep=smoothstep(1.,36.,-p.y-15.);
        float shelf=noise(p*vec2(.094,.20)+vec2(1.,-1.))*.53+noise(p*.28)*.23;
        vec3 c=mix(vec3(.042,.46,.39),vec3(.018,.205,.31),deep);
        c=mix(c,vec3(.012,.27,.29),.47*smoothstep(.36,.64,shelf)*(1.-deep));
        c=mix(c,vec3(.23,.68,.57),.45*(1.-smoothstep(.12,1.6,depth))+.13*r2);
        float curl=pow(.5+.5*sin(phase),3.);
        c*=.83+.38*curl+.12*r2;
        float setStrength=smoothstep(.21,.67,noise(vec2(p.x*.12,(p.y-.93*t)*.23)));
        float foamBand=smoothstep(.72,1.,.5+.5*sin(phase+.87*(r2-.5)));
        float lace=smoothstep(.30,.74,r1+.23*sin(p.x*1.7+r2*3.));
        float foam=smoothstep(.53,.95,foamBand*(.58+.45*r2)+.20*lace)*(.24+.72*lace)*(.13+.87*setStrength);
        foam*=smoothstep(15.,19.,-p.y)*(1.-smoothstep(27.,56.,-p.y));
        float wash=1.-smoothstep(.035,.36+r2*.25,abs(depth));
        foam=max(foam, wash*(.50+.49*lace));
        c=mix(c,vec3(.84,.94,.85),foam);
        float sliver=sin(p.y*13.+p.x*.65+4.*r2-t*1.7);
        float glint=smoothstep(.95,.995,sliver)*smoothstep(.55,.84,r1);
        c+=vec3(.27,.31,.22)*glint*(1.-smoothstep(.6,2.8,fwidth(p.y)*13.));
        c=mix(c,vec3(.43,.68,.72),smoothstep(40.,90.,-p.y)*.58);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Mesh(waterGeometry(low), material);
}

function beachSand() {
  const geometry = new THREE.PlaneGeometry(85, 15, 100, 12);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -14.5);
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, sandAt(pos.getX(i), pos.getZ(i)));
  const mat = new THREE.ShaderMaterial({
    vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec3 p;
      void main(){
        float wet=1.-smoothstep(-1.15,-.37,p.y+.035*sin(p.x*.8));
        float moisture=.5+.5*sin(10.*p.y + .56*sin(p.x*.72));
        float grain=fract(sin(dot(floor(p.xz*78.),vec2(56.22,41.45)))*3425.7)-.5;
        float ripple=sin(p.z*13.+sin(p.x*.83)*2.+sin(p.x*.22)*3.)*.5+.5;
        float drift=sin(p.x*.83+p.z*1.9+.46*sin(p.x*2.1))*.5+.5;
        vec3 c=mix(vec3(.79,.607,.36),vec3(.47,.37,.205),wet*.81);
        c+=.033*moisture+.024*ripple+.024*drift+.046*grain*(1.-smoothstep(.007,.04,fwidth(p.x)));
        float umbrella=length((p.xz-vec2(10.05,-14.63))/vec2(1.09,.72));
        float other=length((p.xz-vec2(-14.85,-14.83))/vec2(1.09,.72));
        vec2 hut=abs((p.xz-vec2(-10.,-13.62))/vec2(.91,.68));
        float shade=max(1.-smoothstep(.69,1.12,min(umbrella,other)),1.-smoothstep(.73,1.09,max(hut.x,hut.y)));
        c*=1.-.25*shade;
        float steps=(p.x+5.)/.66, id=floor(steps), across=fract(steps)-.5;
        float zPath=-14.3+.42*sin(id*.36)+(mod(id,2.)-.5)*.19;
        float printShape=length(vec2(across*.66, p.z-zPath)/vec2(.115,.052));
        c*=1.-.14*(1.-smoothstep(.51,1.16,printShape))*step(-7.,p.x)*step(p.x,5.6);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(geometry, mat);
}

function wake() {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { t: { value: 0 } },
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;uniform float t;void main(){float q=1.-v.x;float line=abs(abs(v.y-.5)-(.08+.35*q));
      float f=(1.-smoothstep(.014,.082,line))*(1.-q)*(.56+.38*sin(q*37.-t*5.+v.y*21.));
      gl_FragColor=vec4(.9,1.,.93,f);
      #include <colorspace_fragment>
    }`,
  });
  return new THREE.Mesh(geo, mat);
}

export function buildPointBreak(lowQuality: boolean) {
  const group = new THREE.Group(),
    clock = { value: 0 };
  const ocean = oceanSurface(clock, lowQuality);
  ocean.name = 'Peeling point-break swell';
  group.add(beachSand(), ocean);
  const surfers = [makeSurfer(0xae593c, 0xe95237, 0xf3d04a), makeSurfer(0x985436, 0x33b9be, 0xfc7554)];
  const wakes = surfers.map(() => wake());
  surfers.forEach((s, i) => {
    s.root.name = 'Surfer ' + (i + 1);
    s.root.scale.setScalar(i === 0 ? 1.03 : 0.96);
    group.add(s.root, wakes[i]);
  });
  const dolphins = [makeDolphin(), makeDolphin()];
  group.add(...dolphins);
  const sprayModel = new CoastalModel();
  for (let k = 0; k < 14; k++) {
    const a = k * 2.39,
      r = 0.27 + (0.53 * ((k * 7) % 13)) / 13;
    sprayModel.ellipsoid(
      0xedf7e1,
      [r * Math.cos(a), 0.15 + ((k * 5) % 11) / 10, r * Math.sin(a)],
      [0.032, 0.068, 0.032],
    );
  }
  const spray = sprayModel.mesh('Breach spray');
  const splashMaterial = new THREE.MeshBasicMaterial({
    color: 0xe5fff2,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const splashRing = new THREE.RingGeometry(0.82, 1, 28);
  const splashes = dolphins.map(() => {
    const ring = new THREE.Mesh(splashRing, splashMaterial.clone());
    ring.rotation.x = -Math.PI / 2;
    const drops = spray.clone();
    group.add(ring, drops);
    return { ring, drops };
  });
  const crabs = [makeCrab(), makeCrab(), makeCrab()];
  crabs.forEach((c) => {
    c.root.scale.setScalar(0.89);
    group.add(c.root);
  });
  let elapsed = 0;
  function update(delta: number, quiet: boolean) {
    if (!quiet) elapsed += Math.min(Math.max(0, delta), 0.1);
    const t = elapsed + 1.65;
    clock.value = t;
    surfers.forEach(({ root, rider }, i) => {
      const sign = i === 0 ? 1 : -1;
      const ride = (t * rate) / TAU + (i === 0 ? 0.23 : 0.77),
        lap = Math.floor(ride),
        u = ride - lap;
      const x = sign * (i === 0 ? -17 + 18 * u : -13 + 12 * u);
      const z = peakAt(x, t, -4 - lap);
      const carving = Math.sin(TAU * u);
      root.position.set(x, waterAt(x, z, t) + 0.035, z);
      root.rotation.set(
        0.085 * carving,
        (i === 0 ? 0 : Math.PI) - sign * (0.22 + 0.24 * carving),
        sign * (0.04 + 0.09 * Math.sin(TAU * u * 2)),
      );
      const emerge =
        THREE.MathUtils.smoothstep(u, 0, 0.09) * (1 - THREE.MathUtils.smoothstep(u, 0.85, 1));
      root.position.y -= (1 - emerge) * 1.9;
      root.visible = emerge > 0.005;
      const crouch = (i === 0 ? 0.95 : 0.79) + 0.07 * Math.sin(TAU * u * 2 + i);
      rider.scale.y = crouch;
      rider.rotation.z = (i === 0 ? -0.04 : 0.1) + 0.1 * carving;
      rider.rotation.x = 0.16 * Math.sin(TAU * u + 0.7);
      const trail = wakes[i];
      trail.position.set(x - sign * 1.55, root.position.y - 0.08, z - 0.45);
      trail.rotation.y = root.rotation.y;
      trail.scale.set(3.3, 1, 1.15);
      trail.material.uniforms.t.value = t;
      trail.visible = root.visible && emerge > 0.3 && !quiet;
    });
    // A mother and calf breach in sequence, then spend most of the swell cycle submerged.
    const event = Math.floor(elapsed / 28),
      eventTime = elapsed - event * 28,
      heading = event % 2 === 0 ? 1 : -1;
    dolphins.forEach((d, i) => {
      const launch = 5.8 + i * 0.88,
        age = eventTime - launch,
        flight = 1.54 - i * 0.09;
      const u = THREE.MathUtils.clamp(age / flight, 0, 1);
      const start = heading === 1 ? -6 : 5.5;
      const x = start + heading * (i * 2 + u * 3.9);
      const z = -18.35 - i * 1.52 - 0.42 * u;
      const wave = waterAt(x, z, t);
      d.visible = !quiet && age >= 0 && age < flight;
      if (d.visible) {
        d.position.set(x, wave - 0.56 + 2.08 * Math.sin(Math.PI * u), z);
        d.rotation.order = 'YXZ';
        d.rotation.y = heading === 1 ? 0.08 : Math.PI - 0.08;
        d.rotation.z = Math.atan2(2.08 * Math.PI * Math.cos(Math.PI * u), 3.9);
        d.scale.setScalar(i === 0 ? 1.35 : 1.02);
      }
      const after = age - flight + 0.08,
        { ring, drops } = splashes[i];
      ring.visible = drops.visible = !quiet && after > 0 && after < 0.92;
      if (ring.visible) {
        ring.position.set(x, wave + 0.11, z);
        ring.scale.setScalar(0.33 + after * 1.32);
        ring.material.opacity = 0.71 * (1 - after / 0.92);
        drops.position.set(x, wave + 0.05, z);
        drops.scale.set(1, Math.sin((Math.PI * after) / 0.92) * 1.36, 1);
      }
    });
    crabs.forEach(({ root, feet }, i) => {
      const cycle = (t / (4.8 + i * 0.6) + i * 0.31) % 1,
        leg = cycle * TAU;
      const step = Math.max(0, Math.sin(leg));
      const x = [-4.1, 4.8, 8.1][i] + (1 - Math.cos(leg)) * 0.51;
      const z = -13.5 - i * 0.4 + 0.16 * Math.sin(leg * 0.999);
      root.position.set(x, sandAt(x, z) + 0.012, z);
      root.rotation.y = [0.17, -0.35, 0.48][i];
      feet[0].rotation.z = 0.12 * step * Math.sin(leg * 12);
      feet[1].rotation.z = -feet[0].rotation.z;
    });
  }
  update(0, false);
  function setLowQuality(low: boolean) {
    if (low === lowQuality) return;
    lowQuality = low;
    const old = ocean.geometry;
    ocean.geometry = waterGeometry(low);
    old.dispose();
  }
  return { group, update, setLowQuality };
}
