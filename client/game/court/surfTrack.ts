import * as THREE from 'three';
import { coastalSurfaceMap } from './surfWater';

type Sample = { x: number; z: number };
const STATIONS = 19;
/** A rail carves a short-lived track in the water, then the turbulent streaks spread and break up. */
export function makeSurfTrack(height: (x: number, z: number, t: number) => number) {
  const group = new THREE.Group(),
    history: Sample[] = [],
    verts = new Float32Array(STATIONS * 6),
    uvs: number[] = [],
    faces: number[] = [];
  for (let i = 0; i < STATIONS; i++) {
    const a = i / (STATIONS - 1);
    uvs.push(0, a, 1, a);
    if (i < STATIONS - 1) {
      const j = 2 * i;
      faces.push(j, j + 2, j + 3, j, j + 3, j + 1);
    }
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute(
    'position',
    new THREE.BufferAttribute(verts, 3).setUsage(THREE.DynamicDrawUsage),
  );
  surface.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  surface.setIndex(faces);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { detail: { value: coastalSurfaceMap() }, t: { value: 0 } },
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float t;uniform sampler2D detail;varying vec2 v;
    void main(){vec4 n=texture2D(detail,vec2(v.y*.77-t*.018,v.x*.22+v.y*.18));
      float edges=abs(v.x-.5);
      float sd=(edges-(.26+.11*v.y+.08*(n.r-.5)))/(.068+.07*v.y);float streak=exp(-sd*sd);
      float sheet=(1.-smoothstep(.23,.49,edges))*(1.-smoothstep(.17,.91,v.y));
      float alpha=(streak*.91+pow(1.-n.b,4.)*.36+sheet*(.42+.57*n.r))*smoothstep(.001,.06,v.y)*(1.-smoothstep(.61,1.,v.y));
      gl_FragColor=vec4(.78,.91,.83,alpha*(.62+.43*n.g));
      #include <colorspace_fragment>
    }`,
  });
  const trail = new THREE.Mesh(surface, mat);
  trail.name = 'Rail wake in the surf';
  trail.frustumCulled = false;
  trail.renderOrder = 2;
  group.add(trail);
  // The shear sheet breaks into fine drops on the outside of each cutback.
  const drops = new THREE.BufferGeometry(),
    seeds: number[] = [];
  for (let i = 0; i < 36; i++)
    seeds.push(((i * 31) % 37) / 37, ((i * 17) % 41) / 41, ((i * 23) % 43) / 43);
  drops.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const sprayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: { value: 0 }, turn: { value: 0 }, strength: { value: 0 }, pixels: { value: 640 } },
    vertexShader: `uniform float t,turn,strength,pixels;varying float alpha;
    void main(){float a=fract(position.x+t*(1.48+position.y*.53));float side=turn<0.?-1.:1.;
      vec3 local=vec3(-.61-a*(.7+position.y*.86),.055+a*(1.-a)*(1.08+1.91*strength),
        side*(.18+a*(.18+.75*strength)*(.42+position.z)));
      vec4 mv=modelViewMatrix*vec4(local,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(pixels*(.056+.071*position.y)*(1.+a*.65)/max(1.,-mv.z),1.,8.);
      alpha=(.25+.64*strength)*sin(3.14159*a);
    }`,
    fragmentShader: `varying float alpha;void main(){float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(.85,.95,.91,(1.-smoothstep(.1,.48,r))*alpha);
      #include <colorspace_fragment>
    }`,
  });
  const plume = new THREE.Points(drops, sprayMat);
  plume.name = 'Spray lifted by the outside rail';
  plume.frustumCulled = false;
  const size = new THREE.Vector2();
  plume.onBeforeRender = (r) => {
    sprayMat.uniforms.pixels.value = r.getDrawingBufferSize(size).y;
  };
  group.add(plume);
  let previousTime = -1;
  function update(board: THREE.Group, t: number, turn: number, active: boolean, low: boolean) {
    group.visible = active;
    if (!active) {
      history.length = 0;
      previousTime = -1;
      return;
    }
    if (t < previousTime || t - previousTime > 0.35) {
      previousTime = -1;
      history.length = 0;
    }
    const origin = board.position;
    if (t - previousTime >= 0.07 || previousTime < 0) {
      if (history.length && Math.hypot(history[0].x - origin.x, history[0].z - origin.z) > 2.2)
        history.length = 0;
      history.unshift({ x: origin.x, z: origin.z });
      if (history.length > STATIONS) history.pop();
      previousTime = t;
    }
    for (let i = 0; i < STATIONS; i++) {
      const point = history[Math.min(i, history.length - 1)],
        adjacent = history[Math.min(i + 1, history.length - 1)];
      let dx = point.x - adjacent.x,
        dz = point.z - adjacent.z;
      if (Math.abs(dx) + Math.abs(dz) < 0.0001) {
        dx = Math.cos(board.rotation.y);
        dz = -Math.sin(board.rotation.y);
      }
      const len = Math.hypot(dx, dz),
        f = i / (STATIONS - 1),
        width = 0.18 + f * 1.09;
      for (let edge = 0; edge < 2; edge++) {
        const side = (edge * 2 - 1) * width;
        const x = point.x - (0.83 * dx) / len - (dz / len) * side,
          z = point.z - (0.83 * dz) / len + (dx / len) * side;
        const k = (i * 2 + edge) * 3;
        verts[k] = x;
        verts[k + 1] = height(x, z, t) + 0.068;
        verts[k + 2] = z;
      }
    }
    surface.getAttribute('position').needsUpdate = true;
    trail.visible = history.length > 2;
    mat.uniforms.t.value = t;
    plume.position.copy(origin);
    plume.rotation.copy(board.rotation);
    sprayMat.uniforms.t.value = t;
    sprayMat.uniforms.turn.value = turn;
    sprayMat.uniforms.strength.value = Math.abs(turn);
    drops.setDrawRange(0, low ? 15 : 36);
  }
  return { group, update };
}
