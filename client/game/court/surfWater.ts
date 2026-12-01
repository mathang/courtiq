import * as THREE from 'three';

const TAU = Math.PI * 2;
const smooth = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;
// Two point-break shoulders and a smaller outside set. Metres, shoreward along +Z.
const lineups = [
  {
    x: -8,
    halfWidth: 17,
    direction: 1,
    seed: 1.4,
    period: 12.6,
    offset: 0.26,
    deepZ: -32,
    travel: 12.4,
    height: 1.31,
  },
  {
    x: 7,
    halfWidth: 15,
    direction: -1,
    seed: 3.8,
    period: 14.8,
    offset: 0.39,
    deepZ: -36,
    travel: 14.7,
    height: 1.39,
  },
  {
    x: -1,
    halfWidth: 37,
    direction: 1,
    seed: 5.2,
    period: 10.3,
    offset: 0.33,
    deepZ: -52,
    travel: 17,
    height: 0.95,
  },
];
export const shorelineHeight = (x: number, z: number) =>
  Math.min(-0.19, -0.24 + (z + 12) * 0.092 + 0.07 * Math.sin(0.36 * x));
const shoreHeightGLSL = 'float sandAt(vec2 p){return min(-.19,-.24+(p.y+12.)*.092+.07*sin(.36*p.x));}';

// Stationary, seamless noise. Mipmapped channels carry different physical scales and a foam-cell boundary field.
let surfaceMap: THREE.DataTexture | undefined;
export function coastalSurfaceMap() {
  if (surfaceMap) return surfaceMap;
  const size = 256,
    data = new Uint8Array(size * size * 4);
  const hash = (x: number, y: number, k: number) => {
    let h =
      Math.imul(x + 127, 374761393) ^ Math.imul(y + 337, 668265263) ^ Math.imul(k + 57, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const blend = (a: number, b: number, s: number) => a + (b - a) * s;
  function noise(x: number, y: number, n: number, k: number) {
    const px = x * n,
      py = y * n,
      ix = Math.floor(px),
      iy = Math.floor(py);
    let a = px - ix,
      b = py - iy;
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    return blend(
      blend(hash(ix % n, iy % n, k), hash((ix + 1) % n, iy % n, k), a),
      blend(hash(ix % n, (iy + 1) % n, k), hash((ix + 1) % n, (iy + 1) % n, k), a),
      b,
    );
  }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = i / size,
        y = j / size,
        id = (j * size + i) * 4;
      const at = [
        noise(x, y, 4, 1),
        noise(x, y, 8, 2),
        noise(x, y, 16, 3),
        noise(x, y, 32, 4),
        noise(x, y, 64, 5),
      ];
      const field = at[0] * 0.38 + at[1] * 0.29 + at[2] * 0.18 + at[3] * 0.1 + at[4] * 0.05;
      const ripple =
        noise(x, y, 12, 16) * 0.38 +
        noise(x, y, 24, 19) * 0.28 +
        noise(x, y, 48, 18) * 0.21 +
        noise(x, y, 96, 11) * 0.13;
      const px = x * 12,
        py = y * 12,
        bx = Math.floor(px),
        by = Math.floor(py);
      let nearest = 10,
        next = 10;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const cx = bx + ox,
            cy = by + oy,
            wx = (cx + 12) % 12,
            wy = (cy + 12) % 12;
          const dx = cx + 0.14 + 0.72 * hash(wx, wy, 6) - px,
            dy = cy + 0.14 + 0.72 * hash(wx, wy, 7) - py,
            d = dx * dx + dy * dy;
          if (d < nearest) {
            next = nearest;
            nearest = d;
          } else if (d < next) next = d;
        }
      data[id] = Math.round(field * 255);
      data[id + 1] = Math.round(ripple * 255);
      data[id + 2] = Math.round(clamp((Math.sqrt(next) - Math.sqrt(nearest)) * 1.65, 0, 1) * 255);
      data[id + 3] = Math.round(255 * hash(i, j, 0));
    }
  surfaceMap = new THREE.DataTexture(data, size, size);
  surfaceMap.wrapS = surfaceMap.wrapT = THREE.RepeatWrapping;
  surfaceMap.magFilter = THREE.LinearFilter;
  surfaceMap.minFilter = THREE.LinearMipmapLinearFilter;
  surfaceMap.generateMipmaps = true;
  surfaceMap.needsUpdate = true;
  return surfaceMap;
}

const fieldGLSL = `
  uniform float t;
  uniform vec4 wave[3], layoutData[3];
  float shelfCrest(vec4 wave,vec4 layoutData,float x) {
    float dx=x-layoutData.x;
    return wave.x-.105*dx*layoutData.z+.0018*dx*dx+.57*sin(x*.235+t*.115+layoutData.w)+.16*sin(x*.59-t*.14);
  }
  vec3 section(vec4 wave,vec4 cfg,float x) {
    float lag=(wave.z-x)*cfg.z;
    float envelope=1.-smoothstep(cfg.y*.47,cfg.y,abs(x-cfg.x));
    float shelf=.87+.13*sin(x*.31+.6*cfg.w+t*.21);
    float height=wave.y*envelope*shelf*(1.-.70*smoothstep(-.2,5.6,lag));
    return vec3(height,lag,envelope);
  }
  float baseHeight(vec2 p) {
    float crossSwell=.130*sin(.32*p.y+.16*p.x-.79*t)+.076*sin(.56*p.y-.24*p.x-1.04*t)+.042*sin(.92*p.y+.245*p.x-1.31*t);
    float swash=.092*sin(t*.71+p.x*.16+.45*sin(.43*p.x)-p.y*.71);
    return -.79+mix(swash,crossSwell,smoothstep(16.,23.,-p.y));
  }
  float waveLift(vec4 wave,vec4 cfg,vec2 p) {
    vec3 sec=section(wave,cfg,p.x);
    float d=p.y-shelfCrest(wave,cfg,p.x);
    float span=d<0.?2.56:mix(.70,1.35,smoothstep(0.,7.,sec.y));
    float wall=exp(-d*d/(span*span));
    float trough=exp(-(d-1.43)*(d-1.43)/2.1025);
    float follower=d+7.7+.70*sin(.19*p.x+cfg.w), inside=d-6.12+.48*sin(.24*p.x+cfg.w);
    float nextLine=.46*exp(-follower*follower/3.15)-.089*exp(-(follower-1.9)*(follower-1.9)/2.);
    float reform=.36*exp(-inside*inside/2.85)*smoothstep(17.,23.,-p.y);
    return sec.x*(wall-.23*trough)+wave.y*sec.z*(nextLine+reform);
  }
  float waterHeight(vec2 p){
    float h=baseHeight(p);
    for(int i=0;i<3;i++)h+=waveLift(wave[i],layoutData[i],p);
    return h;
  }
`;

// Sample one nonuniform grid more densely where the breakers roll over the sandbar.
function oceanGrid(low: boolean) {
  const nx = low ? 88 : 156,
    nz = low ? 70 : 122;
  const geo = new THREE.PlaneGeometry(2, 2, nx, nz);
  const pos = geo.getAttribute('position');
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * 2 - 1,
        v = j / nz;
      const x = Math.sign(u) * (Math.abs(u) * 25 + Math.pow(Math.abs(u), 3.9) * 73);
      const z = -10 - v * 33 - Math.pow(v, 4.4) * 64;
      pos.setXYZ(j * (nx + 1) + i, x, 0, z);
    }
  geo.computeBoundingSphere();
  return geo;
}

const paintedSea = `
  uniform sampler2D detail,skyMap;uniform float skyReady;uniform vec4 boards[2];uniform float railBank[2];
  varying vec3 w,waveNormal;
  ${fieldGLSL}
  ${shoreHeightGLSL}
  void main(){
    vec2 p=w.xz;
    vec4 broad=texture2D(detail,p*vec2(.034,.047)+vec2(.0013*t,-.0031*t));
    vec2 drift=(broad.rg-.5)*.12;
    vec4 small=texture2D(detail,p*vec2(.191,.23)+drift+vec2(-t*.006,t*.008));
    vec4 mid=texture2D(detail,p*vec2(.091,.153)-drift+vec2(.004*t,-.011*t));
    vec4 foamDetail=texture2D(detail,mat2(.34,.24,-.24,.34)*p+drift*1.4+vec2(.011*t,-.019*t));
    vec3 n=normalize(waveNormal);
    float distanceFade=1.-smoothstep(31.,110.,-p.y);
    n=normalize(n+vec3((small.g-.5)*.33+(mid.r-.5)*.25,0.,(mid.g-.5)*.49+(broad.g-.5)*.27)*(.40+.6*distanceFade));
    vec2 capillary=vec2(sin(p.x*2.86+p.y*3.72+t*.81+mid.r*4.),sin(p.y*4.25-p.x*1.18-t*1.79+broad.r*8.));
    n=normalize(n+vec3(capillary.x*.044,0.,capillary.y*.096)*(.34+.66*distanceFade));
    vec3 eye=normalize(cameraPosition-w);
    float fresnel=.055+.76*pow(1.-max(0.,dot(n,eye)),3.);
    float depth=max(0.,w.y-sandAt(p));
    float shelf=mix(.36,1.,smoothstep(.32,.67,broad.r));
    vec3 sand=vec3(.39,.36,.208)*(.80+.20*shelf);
    vec3 shallows=mix(vec3(.012,.276,.245),vec3(.028,.38,.305),shelf);
    vec3 ocean=mix(shallows,vec3(.009,.128,.19),smoothstep(5.,41.,-p.y-15.));
    vec3 transmittance=exp(-depth*vec3(1.58,.56,.60));
    vec3 col=mix(ocean,sand,transmittance);
    vec3 reflected=mix(vec3(.045,.236,.36),vec3(.33,.575,.61),clamp(.36+.57*n.z+.31*broad.r,0.,1.));
    vec3 skyRay=reflect(-eye,n);
    vec2 skyUV=vec2(.5+atan(skyRay.x,-skyRay.z)/3.14159265,.138+(asin(clamp(skyRay.y,.015,.46))+.048)*1.56);
    reflected=mix(reflected,texture2D(skyMap,skyUV).rgb*.84,.63*skyReady);
    col=mix(col,reflected,fresnel);
    float caustic=pow(max(0.,1.-small.b),5.)*smoothstep(.49,.65,mid.r);
    col+=vec3(.065,.105,.055)*caustic*exp(-depth*1.4);
    float foam=0., crestLight=0., underLip=0.;
    for(int i=0;i<3;i++) {
      vec4 v=wave[i],cfg=layoutData[i];
      vec3 sec=section(v,cfg,p.x);
      float d=p.y-shelfCrest(v,cfg,p.x),lag=sec.y;
      float after=smoothstep(-.36,1.55,lag)*(1.-smoothstep(8.,24.,lag));
      float noise=mid.r*.68+small.g*.32;
      float collapse=(d-.24-lag*.125)+(noise-.5)*1.40;
      float foamLine=exp(-collapse*collapse/(.32+.16*max(lag,0.)));
      float broken=pow(1.-foamDetail.b,3.4)*smoothstep(.39,.69,small.r);
      float feather=.36*broken+.26*pow(1.-small.b,2.1)*smoothstep(.47,.65,foamDetail.g)+.62*smoothstep(.38,.67,noise+.15*(foamDetail.g-.5));
      float crest=exp(-d*d/.18)*smoothstep(-6.,-.65,lag)*(1.-smoothstep(1.,4.8,lag));
      float follower=d+7.7+.70*sin(.19*p.x+cfg.w),inside=d-6.12+.48*sin(.24*p.x+cfg.w);
      float fissures=smoothstep(.39,.66,mid.g)*(.55+.40*small.r);
      float setFoam=(.56*exp(-follower*follower/.43)+.68*exp(-inside*inside/.66))*fissures*(.44+.56*after);
      foam=max(foam,sec.z*v.w*(after*foamLine*feather+.51*crest+setFoam));
      underLip=max(underLip,exp(-(d-.71)*(d-.71)/.25)*sec.x*smoothstep(-3.8,-.3,lag)*(1.-smoothstep(.5,3.2,lag)));
      crestLight=max(crestLight,sec.x*exp(-(d-.33)*(d-.33)/.8464));
    }
    col=mix(col,vec3(.071,.54,.43),.24*clamp(crestLight,0.,1.6));
    col*=1.-.52*clamp(underLip,0.,1.);
    float faceRib=pow(.5+.5*sin(p.x*7.3+mid.g*5.5+p.y*3.64-t*1.71),3.);
    col+=vec3(.028,.072,.061)*crestLight*faceRib*smoothstep(.34,.69,foamDetail.r);
    float longWave=.5+.5*sin(.84*p.y+.15*p.x-.84*t+4.7*broad.r);
    float feathered=smoothstep(.86,.988,longWave)*smoothstep(.55,.69,mid.r)*(.16+.4*small.g);
    foam=max(foam,feathered*smoothstep(24.,34.,-p.y)*(1.-smoothstep(56.,93.,-p.y)));
    col*=.92+.12*longWave+.088*(mid.r-.5);
    float streak=smoothstep(.89,.99,longWave)*smoothstep(.53,.7,small.r);
    col+=vec3(.046,.068,.068)*streak*distanceFade;
    float swashBand=1.-smoothstep(.02,.32+mid.r*.21,depth);
    float lace=smoothstep(.39,.62,small.g)*.43+pow(1.-small.b,3.)*.63;
    foam=max(foam,swashBand*(.21+.85*lace));
    float sun=pow(max(dot(n,normalize(eye+normalize(vec3(-.48,.23,-.70)))),0.),95.);
    col+=vec3(.71,.61,.36)*sun*(.50+.5*small.r);
    for(int i=0;i<2;i++){
      vec2 fromBoard=p-boards[i].xy,heading=boards[i].zw,side=vec2(-heading.y,heading.x);
      float ahead=dot(fromBoard,heading),across=abs(dot(fromBoard,side));
      float footprint=length(vec2(ahead/1.31,across/.33));
      col*=1.-.38*(1.-smoothstep(.60,1.65,footprint));
      // Turbulence starts at the tail. A full ellipse would put whitewater ahead of the nose.
      float aft=-ahead-.72, width=.18+.19*max(0.,aft);
      float edge=(across-width)/(.065+.040*max(0.,aft));
      float breakingRail=exp(-edge*edge)*smoothstep(0.,.30,aft)*(1.-smoothstep(1.1,2.6,aft));
      foam=max(foam,breakingRail*(.23+.54*foamDetail.g));
      // A banked shortboard compresses one rail on the face; the lifted rail and nose stay clean.
      float u=clamp(.5+ahead/2.45,0.,1.);
      float halfBeam=.003+.325*pow(max(0.,sin(3.14159*u)),.61)*(1.16-.30*u);
      float bank=railBank[i], inside=dot(fromBoard,side)*sign(bank);
      float railDistance=inside-halfBeam*cos(bank)-.014;
      float contact=smoothstep(-.39,-.12,ahead)*(1.-smoothstep(.53,.86,ahead))*smoothstep(.06,.34,abs(bank));
      float bead=exp(-railDistance*railDistance/.00155)*contact;
      col*=1.-.14*exp(-(railDistance-.055)*(railDistance-.055)/.0009)*contact;
      foam=max(foam,bead*(.58+.32*foamDetail.g));
    }
    col=mix(col,vec3(.805,.89,.81),clamp(foam*1.28,0.,.94));
    col=mix(col,vec3(.37,.59,.67),smoothstep(43.,104.,-p.y)*.66);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }
`;

function lipGeometry(low: boolean) {
  // Coordinates encode a longitudinal and a cross-section parameter in [0,1].
  return new THREE.PlaneGeometry(1, 1, low ? 48 : 96, low ? 7 : 13);
}

export type SurfSky = { panorama: { value: THREE.Texture }; ready: { value: number } };
export function makeSurfWater(lowQuality: boolean, sky: SurfSky) {
  const group = new THREE.Group(),
    time = { value: 0 },
    values = lineups.map(() => new THREE.Vector4());
  const layout = lineups.map((l) => new THREE.Vector4(l.x, l.halfWidth, l.direction, l.seed));
  const uniforms = {
    t: time,
    skyMap: sky.panorama,
    skyReady: sky.ready,
    railBank: { value: new Float32Array(2) },
    boards: { value: [new THREE.Vector4(1000, 1000, 1, 0), new THREE.Vector4(1000, 1000, 1, 0)] },
    wave: { value: values },
    layoutData: { value: layout },
    detail: { value: coastalSurfaceMap() },
  };
  const surface = new THREE.Mesh(
    oceanGrid(lowQuality),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: `varying vec3 w,waveNormal;${fieldGLSL}void main(){w=position;w.y=waterHeight(w.xz);
        float hx=waterHeight(w.xz+vec2(.09,0.)),hz=waterHeight(w.xz+vec2(0.,.09));
        waveNormal=normalize(vec3(w.y-hx,.09,w.y-hz));gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);}`,
      fragmentShader: paintedSea,
    }),
  );
  surface.name = 'Peeling point-break swell';
  group.add(surface);
  const lipGeo = lipGeometry(lowQuality);
  const lips = lineups.map((_, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 w; varying vec4 curl; varying vec2 ribbon;
        ${fieldGLSL}
        void main(){
          vec4 v=wave[${i}],cfg=layoutData[${i}];vec2 st=uv;
          float x=v.z+cfg.z*mix(-5.2,5.2,st.x),crest=shelfCrest(v,cfg,x);
          vec3 sec=section(v,cfg,x);
          float roll=smoothstep(-3.9,-.36,sec.y)*(1.-smoothstep(1.1,4.7,sec.y));
          float reach=sec.x*roll*(.61+.08*sin(x*2.82+t*1.37));
          float theta=st.y*(3.41+.21*sin(1.52*x-t*2.));
          w=vec3(x,waterHeight(vec2(x,crest))+.012,crest);
          w.y-=reach*.62*(1.-cos(theta));
          w.z+=reach*(sin(theta)*.77+theta*.28);
          float ruffle=sin(x*8.9+t*2.8+st.y*1.7)*.55+sin(x*14.5-t*3.6)*.45;
          w.y+=reach*ruffle*.075*st.y;w.z+=reach*ruffle*.046*st.y;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);
          curl=vec4(roll,sec.x,v.w,sec.y);ribbon=st;
        }`,
      fragmentShader: `uniform float t;uniform sampler2D detail;varying vec3 w;varying vec4 curl;varying vec2 ribbon;
        void main(){
          float u=ribbon.y;
          vec4 blotch=texture2D(detail,vec2(w.x*.138,u*.53-t*.04));
          vec2 warp=(blotch.rg-.5)*.18;
          vec4 cells=texture2D(detail,vec2(w.x*.43-t*.017,u*.68-t*.052)+warp);
          vec4 fizz=texture2D(detail,vec2(w.x*.73+t*.016,u*.58+t*.047)-warp);
          float alpha=smoothstep(.055,.23,curl.x*curl.y)*curl.z;
          float leading=smoothstep(.53,.99,u+blotch.g*.17);
          alpha*=1.-smoothstep(.82,1.45,u+cells.r*.45)*smoothstep(.26,.82,cells.b);
          if(alpha<.015)discard;
          vec3 crest=mix(vec3(.043,.48,.38),vec3(.31,.71,.55),blotch.r);
          float lacing=.23*(1.-smoothstep(.06,.37,cells.b))+.38*smoothstep(.35,.72,cells.g)+.39*smoothstep(.39,.62,fizz.r);
          float froth=clamp(.07+leading*(.27+.63*lacing)+.49*lacing+.14*(1.-u)*blotch.g,0.,1.);
          vec3 c=mix(crest,vec3(.86,.94,.84),froth);
          gl_FragColor=vec4(c,alpha*(.55+.44*froth));
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(lipGeo, mat);
    m.frustumCulled = false;
    m.name = 'Pitching wave lip';
    m.renderOrder = 1;
    group.add(m);
    return m;
  });
  const sprayGeo = new THREE.BufferGeometry(),
    particleSeeds: number[] = [];
  for (let k = 0; k < 3; k++)
    for (let j = 0; j < 96; j++)
      particleSeeds.push(
        k,
        ((j * 61 + 13 * k) % 97) / 97,
        ((j * 41 + k * 9) % 101) / 101,
        ((j * 53 + k * 5) % 103) / 103,
      );
  sprayGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute((particleSeeds.length / 4) * 3, 3),
  );
  sprayGeo.setAttribute('seed', new THREE.Float32BufferAttribute(particleSeeds, 4));
  const mistUniforms = { ...uniforms, pixels: { value: 640 }, low: { value: lowQuality ? 1 : 0 } };
  const spray = new THREE.Points(
    sprayGeo,
    new THREE.ShaderMaterial({
      uniforms: mistUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 seed;uniform float pixels,low;varying float fade;varying float cloud;
      ${fieldGLSL}
      void main(){int i=int(seed.x+.1);vec4 v=wave[i],cfg=layoutData[i];
        float age=fract(t*(.95+.49*seed.z)+seed.y);
        float x=v.z+cfg.z*(seed.z*5.-2.15-age*1.19);
        vec3 sec=section(v,cfg,x);float ridge=shelfCrest(v,cfg,x);
        vec3 w=vec3(x,waterHeight(vec2(x,ridge)),ridge);
        float h=sec.x*(.27+.73*seed.w);
        w.y+=h*(.09+3.25*age*(1.-age));w.z+=age*(.10+1.17*seed.z)-.21*seed.w;
        w.x+=cfg.z*age*(.15+seed.w*.48);
        vec4 mv=modelViewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mv;
        cloud=step(.61,seed.w);float radius=mix(.054,.22,cloud)*(.72+seed.y*.80)*(1.+age*.85);
        gl_PointSize=clamp(pixels*radius/max(1.,-mv.z),1.,12.);
        fade=v.w*sec.z*smoothstep(.07,.59,sec.x)*sin(3.14159*age)*(1.-low*step(.56,seed.y));
      }`,
      fragmentShader: `varying float fade,cloud;void main(){float d=length(gl_PointCoord-.5);
      float cover=1.-smoothstep(.02,.49,d);gl_FragColor=vec4(.87,.94,.89,fade*cover*mix(.66,.23,cloud));
      #include <colorspace_fragment>
    }`,
    }),
  );
  spray.name = 'Windblown crest spray';
  spray.frustumCulled = false;
  spray.renderOrder = 2;
  const bufferSize = new THREE.Vector2();
  spray.onBeforeRender = (r) => {
    mistUniforms.pixels.value = r.getDrawingBufferSize(bufferSize).y;
  };
  group.add(spray);
  function update(t: number, quiet = false) {
    spray.visible = !quiet;
    time.value = t;
    for (let i = 0; i < lineups.length; i++) {
      const l = lineups[i],
        n = t / l.period + l.offset,
        u = n - Math.floor(n);
      const setSize = 0.85 + 0.15 * Math.sin(Math.floor(n) * 2.05 + l.seed);
      const growth = smooth(u, 0, 0.18) * (1 - smooth(u, 0.78, 1));
      const front = clamp((u - 0.07) / 0.86, 0, 1);
      values[i].set(
        l.deepZ + l.travel * u,
        l.height * setSize * growth,
        l.x + l.direction * l.halfWidth * (-1.0 + front * 2.05),
        growth,
      );
    }
  }
  function crest(i: number, x: number) {
    const l = lineups[i],
      dx = x - l.x;
    return (
      values[i].x -
      0.105 * dx * l.direction +
      0.0018 * dx * dx +
      0.57 * Math.sin(x * 0.235 + time.value * 0.115 + l.seed) +
      0.16 * Math.sin(x * 0.59 - time.value * 0.14)
    );
  }
  function height(x: number, z: number, _t: number) {
    const t = time.value;
    const base =
      0.13 * Math.sin(0.32 * z + 0.16 * x - 0.79 * t) +
      0.076 * Math.sin(0.56 * z - 0.24 * x - 1.04 * t) +
      0.042 * Math.sin(0.92 * z + 0.245 * x - 1.31 * t);
    const wash = 0.092 * Math.sin(t * 0.71 + x * 0.16 + 0.45 * Math.sin(0.43 * x) - z * 0.71);
    let y = -0.79 + THREE.MathUtils.lerp(wash, base, smooth(-z, 16, 23));
    for (let i = 0; i < lineups.length; i++) {
      const l = lineups[i],
        v = values[i],
        dx = x - l.x;
      const lag = (v.z - x) * l.direction;
      const h =
        v.y *
        (0.87 + 0.13 * Math.sin(x * 0.31 + 0.6 * l.seed + t * 0.21)) *
        (1 - smooth(Math.abs(dx), l.halfWidth * 0.47, l.halfWidth)) *
        (1 - 0.7 * smooth(lag, -0.2, 5.6));
      const d = z - crest(i, x),
        span = d < 0 ? 2.56 : THREE.MathUtils.lerp(0.7, 1.35, smooth(lag, 0, 7));
      const follower = d + 7.7 + 0.7 * Math.sin(0.19 * x + l.seed),
        inside = d - 6.12 + 0.48 * Math.sin(0.24 * x + l.seed);
      const nextLine =
        0.46 * Math.exp((-follower * follower) / 3.15) - 0.089 * Math.exp(-((follower - 1.9) ** 2) / 2);
      const reform = 0.36 * Math.exp((-inside * inside) / 2.85) * smooth(-z, 17, 23);
      y +=
        h * (Math.exp((-d * d) / (span * span)) - 0.23 * Math.exp(-Math.pow((d - 1.43) / 1.45, 2))) +
        v.y * (1 - smooth(Math.abs(dx), l.halfWidth * 0.47, l.halfWidth)) * (nextLine + reform);
    }
    return y;
  }
  function ride(i: number) {
    const l = lineups[i],
      v = values[i],
      n = time.value / l.period + l.offset,
      u = n - Math.floor(n);
    // The rider trims ahead of breaking whitewater and periodically cuts down the clean face.
    const arc = Math.sin(u * TAU * 2 + l.seed),
      turn = Math.cos(u * TAU * 2 + l.seed);
    const exit = 12 * (smooth(u, 0.76, 0.99) - (1 - smooth(u, 0.02, 0.2)) * 0.95);
    const x = v.z + l.direction * (2.5 + arc * 0.59 + exit);
    const z = crest(i, x) + 0.42 + 0.38 * arc;
    return { x, z, y: height(x, z, time.value), turn, arc, u, direction: l.direction };
  }
  function setLowQuality(low: boolean) {
    if (low === lowQuality) return;
    lowQuality = low;
    mistUniforms.low.value = low ? 1 : 0;
    const previous = surface.geometry;
    surface.geometry = oceanGrid(low);
    previous.dispose();
    const old = lips[0].geometry,
      next = lipGeometry(low);
    lips.forEach((m) => {
      m.geometry = next;
    });
    old.dispose();
  }
  update(0);
  function boardContact(i: number, root: THREE.Group) {
    uniforms.railBank.value[i] = root.rotation.x;
    const loc = uniforms.boards.value[i],
      p = root.position,
      yaw = root.rotation.y;
    loc.set(root.visible ? p.x : 1000, p.z, Math.cos(yaw), -Math.sin(yaw));
  }
  return { group, update, height, ride, boardContact, setLowQuality };
}
