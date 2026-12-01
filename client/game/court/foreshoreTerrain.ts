import * as THREE from 'three';
import { coastalSurfaceMap } from './surfWater';

const trees = [
  [-13.8, -6.3, 8.7],
  [-10.65, -11.8, 7.7],
  [-18.8, -9.5, 9.5],
  [13.4, -8.4, 8.4],
  [19.8, -13.3, 7.5],
  [23, -13.4, 8.1],
];

function pineFallback() {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6d6049';
  ctx.fillRect(77, 7, 6, 232);
  for (let tier = 0; tier < 13; tier++) {
    const y = 23 + tier * 13,
      spread = 5 + tier * 5;
    for (const side of [-1, 1]) {
      ctx.fillStyle = tier % 2 ? '#456249' : '#3b5943';
      ctx.beginPath();
      ctx.moveTo(80, y - 7);
      ctx.quadraticCurveTo(80 + side * spread * 0.4, y + 5, 80 + side * spread, y - 3);
      ctx.quadraticCurveTo(80 + side * spread * 0.51, y + 11, 80, y + 8);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function coastalPines() {
  const geometry = new THREE.PlaneGeometry(1, 1, 14, 24);
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      v = pos.getY(i) + 0.5;
    const crown =
      THREE.MathUtils.smoothstep(v, 0.19, 0.3) * (1 - THREE.MathUtils.smoothstep(v, 0.77, 1));
    pos.setXYZ(i, x, v, crown * (1 - 4 * x * x) * (0.063 + 0.026 * Math.sin(v * 55)));
  }
  const fallback = pineFallback();
  const mat = new THREE.ShaderMaterial({
    uniforms: { needles: { value: fallback } },
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 v;varying float lightness;
      void main(){
        vec3 origin=instanceMatrix[3].xyz;float h=instanceMatrix[1].y;
        vec3 toward=normalize(vec3(cameraPosition.x-origin.x,0.,cameraPosition.z-origin.z));
        vec3 right=vec3(toward.z,0.,-toward.x);
        vec3 w=origin+right*position.x*instanceMatrix[0].x+vec3(0.,position.y*h,0.)+toward*position.z*h;
        lightness=instanceMatrix[2].z;v=uv;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
    fragmentShader: `uniform sampler2D needles;varying vec2 v;varying float lightness;
      void main(){vec4 leaf=texture2D(needles,v);if(leaf.a<.32)discard;
        gl_FragColor=vec4(leaf.rgb*lightness,1.);
        #include <colorspace_fragment>
      }`,
  });
  new THREE.TextureLoader().load('/assets/courts/blacktop/norfolk-pine.webp', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    mat.uniforms.needles.value = tex;
    fallback.dispose();
  });
  const pines = new THREE.InstancedMesh(geometry, mat, trees.length),
    node = new THREE.Object3D();
  trees.forEach(([x, z, h], i) => {
    node.position.set(x, -0.19, z);
    node.scale.set(h * (0.5 + 0.043 * (i % 3)) * (i % 3 === 0 ? -1 : 1), h, 0.92 + 0.045 * (i % 4));
    node.updateMatrix();
    pines.setMatrixAt(i, node.matrix);
  });
  pines.frustumCulled = false;
  pines.name = 'Norfolk pines · coastal canopy';
  return pines;
}

export function coastalGround() {
  const group = new THREE.Group(),
    map = coastalSurfaceMap();
  function patch(width: number, depth: number, z: number, y: number, grass: boolean) {
    const geo = new THREE.PlaneGeometry(width, depth);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, y, z);
    const mat = new THREE.ShaderMaterial({
      uniforms: { detail: { value: map } },
      vertexShader: `
      varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: grass
        ? `
        uniform sampler2D detail;varying vec2 p;
        void main(){vec4 broad=texture2D(detail,p*.112);vec4 fine=texture2D(detail,p*.87);
          float sun=smoothstep(.30,.73,broad.r+.16*fine.g);
          vec3 c=mix(vec3(.134,.157,.068),vec3(.361,.345,.174),sun);
          float fence=1.-smoothstep(.045,.20,abs(p.y+9.48-.028*sin(p.x*2.1)));
          float posts=(1.-smoothstep(.04,.13,abs(fract((p.x+.17)/2.63)-.5)*2.63))*smoothstep(-9.9,-9.79,p.y)*(1.-smoothstep(-9.44,-9.16,p.y));
          float trees=1.-smoothstep(.38,1.1,length((p-vec2(-12.9,-5.8))/vec2(2.8,1.35)));
          c*=1.-.23*max(trees,max(posts,fence));
          c+=(fine.g-.5)*.075;
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`
        : `
        uniform sampler2D detail;varying vec2 p;
        void main(){vec4 n=texture2D(detail,p*.39);vec4 large=texture2D(detail,p*.115);
          float joint=min(abs(fract(p.x/2.7+.5)-.5)*2.7,abs(fract((p.y+.37)/2.9+.5)-.5)*2.9);
          float bevel=smoothstep(.008,.032+fwidth(joint)*.3,joint);
          vec3 c=mix(vec3(.274,.265,.219),vec3(.511,.449,.350),large.r*.83+n.g*.17);
          c*=.87+.13*bevel; c+=.036*(n.r-.5);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    group.add(new THREE.Mesh(geo, mat));
  }
  patch(61, 27, 2.4, -0.079, true);
  patch(22, 18.8, 0.05, -0.015, false);
  return group;
}

export function sandstoneHeadland() {
  const geo = new THREE.PlaneGeometry(1, 1, 108, 13),
    pos = geo.getAttribute('position'),
    colors: number[] = [];
  const rock = new THREE.Color(0x866d55),
    scrub = new THREE.Color(0x4f6655),
    haze = new THREE.Color(0x647e79);
  for (let j = 0; j <= 13; j++)
    for (let i = 0; i <= 108; i++) {
      const u = i / 108,
        v = j / 13,
        x = 7 + 61 * u;
      const bank = THREE.MathUtils.smoothstep(u, 0, 0.35);
      const bed =
        -43.5 + 20 * u + Math.sin(4 * u) * 1.7 + 0.42 * Math.sin(23 * u) + 0.14 * Math.sin(77 * u);
      const ridge =
        (2.55 + 1.25 * Math.sin(1.9 * u) + 0.29 * Math.sin(20 * u) + 0.12 * Math.sin(79 * u)) * bank;
      const slope = THREE.MathUtils.smoothstep(v, 0, 0.66);
      const y =
        -0.92 + ridge * slope * (1 - 0.17 * v) + 0.13 * Math.sin(i * 1.47 + j * 0.75) * bank * (1 - v);
      const z = bed - v * (6 + 6 * bank);
      pos.setXYZ(j * 109 + i, x, y, z);
      const c = rock
        .clone()
        .lerp(scrub, THREE.MathUtils.smoothstep(v, 0.23, 0.54))
        .lerp(haze, 0.26 + (0.3 - u * 0.23));
      c.multiplyScalar(
        0.87 + 0.095 * Math.sin(i * 0.47 + j * 0.52) + 0.063 * Math.sin(i * 1.89 - j * 0.6),
      );
      colors.push(c.r, c.g, c.b);
    }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  );
  m.name = 'Sandstone point and coastal scrub';
  return m;
}
