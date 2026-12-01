import * as THREE from 'three';
import { makeCrab, makeSurfer } from './coastalModels';
import { makeDolphinPod } from './dolphinPod';
import { makeSurfWater, shorelineHeight, coastalSurfaceMap, type SurfSky } from './surfWater';
import { makeSurfTrack } from './surfTrack';

const TAU = Math.PI * 2;
function beachSand(clock: { value: number }) {
  const geometry = new THREE.PlaneGeometry(85, 15, 100, 12);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -14.5);
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, shorelineHeight(pos.getX(i), pos.getZ(i)));
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: clock, detail: { value: coastalSurfaceMap() } },
    vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec3 p;
      uniform float t;uniform sampler2D detail;
      void main(){
        vec4 pattern=texture2D(detail,p.xz*vec2(.114,.163));
        vec3 eye=normalize(cameraPosition-p);
        float wet=1.-smoothstep(-.82,-.34,p.y+.045*sin(p.x*.8)+pattern.r*.054);
        float wetEdge=1.-smoothstep(.01,.27,abs(p.y+.73+.055*sin(p.x*.22+t*.38)));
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
        float ridges=pow(.5+.5*sin(26.*p.z+pattern.g*4.+sin(p.x*.58)),4.);
        vec3 dry=mix(c*.91,c*1.07,pattern.r);
        vec3 glaze=mix(vec3(.235,.195,.132),vec3(.54,.54,.402),.28*pattern.g+.47*pow(1.-max(0.,eye.y),3.));
        c=mix(dry,glaze,.78*wet)+vec3(.021,.019,.014)*ridges;
        float fringe=texture2D(detail,p.xz*vec2(.21,.31)+vec2(0.,t*.009)).b;
        c+=vec3(.15,.17,.11)*wetEdge*pow(1.-fringe,5.)*.60;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(geometry, mat);
}

export function buildPointBreak(lowQuality: boolean, sky: SurfSky) {
  const group = new THREE.Group();
  const clock = { value: 0 },
    ocean = makeSurfWater(lowQuality, sky);
  const pod = makeDolphinPod(ocean.height);
  group.add(beachSand(clock), ocean.group, pod.group);
  const surfers = [makeSurfer(0xae593c, 0xe95237, 0xf3d04a), makeSurfer(0x985436, 0x33b9be, 0xfc7554)];
  const buriedRail = new THREE.Vector3();
  const tracks = surfers.map(() => makeSurfTrack(ocean.height));
  surfers.forEach((s, i) => {
    s.root.name = 'Surfer ' + (i + 1);
    s.root.rotation.order = 'YXZ';
    s.root.scale.setScalar(i === 0 ? 1.03 : 0.96);
    group.add(s.root, tracks[i].group);
  });
  const crabs = [0, 1, 2].map(makeCrab);
  crabs.forEach((c, i) => {
    c.root.scale.setScalar([0.76, 0.6, 0.89][i]);
    group.add(c.root);
  });

  let elapsed = 0,
    cameraElapsed = 0;
  let focus: 'surf' | 'dolphins' | null = null;
  function setCameraFocus(next: typeof focus) {
    focus = next;
    cameraElapsed = 0;
  }
  function update(delta: number, quiet: boolean) {
    if (!quiet) elapsed += Math.min(0.1, Math.max(0, delta));
    if (focus && !quiet) cameraElapsed += Math.min(0.1, Math.max(0, delta));
    const sceneTime =
      focus === 'surf'
        ? 2.5 + cameraElapsed
        : focus === 'dolphins'
          ? quiet
            ? 6.18
            : 5.12 + (cameraElapsed % 6.6)
          : elapsed;
    const t = sceneTime + 1.65;
    clock.value = t;
    ocean.update(t, quiet);
    surfers.forEach((surfer, i) => {
      const { x, y, z, u, arc, turn, direction } = ocean.ride(i),
        root = surfer.root;
      const edge =
        THREE.MathUtils.smoothstep(u, 0.035, 0.135) * (1 - THREE.MathUtils.smoothstep(u, 0.86, 0.96));
      root.userData.ridePhase = u;
      root.visible = u > 0.014 && u < 0.99;
      root.position.set(x, y - 0.038, z);
      root.rotation.y = (direction > 0 ? 0 : Math.PI) - direction * (0.34 + 0.26 * turn);
      const aheadX = Math.cos(root.rotation.y) * 0.82,
        aheadZ = -Math.sin(root.rotation.y) * 0.82;
      const front = ocean.height(x + aheadX, z + aheadZ, t),
        tail = ocean.height(x - aheadX, z - aheadZ, t);
      root.rotation.z = THREE.MathUtils.clamp(Math.atan2(front - tail, 1.64), -0.39, 0.39) + 0.08 * arc;
      root.rotation.x = -direction * (0.18 + 0.38 * turn);
      // Fit the buried forward quarter of the rail to the sloping face as the board banks.
      buriedRail
        .set(0.28, 0.016, Math.sign(root.rotation.x) * 0.285)
        .multiply(root.scale)
        .applyQuaternion(root.quaternion);
      const face = ocean.height(x + buriedRail.x, z + buriedRail.z, t);
      root.position.y += THREE.MathUtils.clamp(
        face - (root.position.y + buriedRail.y) - 0.018,
        -0.17,
        0.025,
      );
      const crouch = 0.36 + 0.46 * (0.5 + 0.5 * arc);
      surfer.pose(crouch, turn, t * 2.05 + i);
      ocean.boardContact(i, root);
      tracks[i].update(root, t, turn, edge > 0.5 && !quiet, lowQuality);
    });
    pod.update(sceneTime, t, quiet && focus !== 'dolphins');
    crabs.forEach(({ root, pose }, i) => {
      // Side-run in short bursts, then rest and lift the claws. Both feet stop on the sand.
      const cycle = t / (6.3 + i * 0.57) + i * 0.29,
        phase = cycle - Math.floor(cycle);
      const out = THREE.MathUtils.smoothstep(phase, 0.03, 0.29),
        back = THREE.MathUtils.smoothstep(phase, 0.49, 0.83);
      const x = [-3.8, 4.1, 8.1][i] + (out - back) * (1.24 + i * 0.17);
      const z = -13.25 - i * 0.48 - 0.19 * (out - back);
      const moving = Math.min(1, Math.sin(Math.PI * out) * 1.7 + Math.sin(Math.PI * back) * 1.7);
      root.position.set(x, shorelineHeight(x, z) + 0.012, z);
      root.rotation.y = [0.26, -0.38, 0.45][i] + 0.08 * (out - back);
      pose(phase * TAU * 14, moving, t + i * 0.83);
    });
  }

  update(0, false);
  return {
    group,
    update,
    setCameraFocus,
    setLowQuality(low: boolean) {
      lowQuality = low;
      ocean.setLowQuality(low);
    },
  };
}
