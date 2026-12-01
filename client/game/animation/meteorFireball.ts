import * as THREE from 'three';
import type { CampaignStunt } from './campaignDunk';

export const METEOR_RADIUS_M = .66;
const WORLD_UP = new THREE.Vector3(0,1,0);
const EMBERS = 24;

// Continuous 3D noise keeps the fire attached around the sphere without a UV seam.
const turbulence = `
  float hash(vec3 p) {
    p = fract(p * .1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 a = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(
      mix(mix(hash(a), hash(a+vec3(1,0,0)),f.x),
          mix(hash(a+vec3(0,1,0)),hash(a+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash(a+vec3(0,0,1)), hash(a+vec3(1,0,1)),f.x),
          mix(hash(a+vec3(0,1,1)),hash(a+vec3(1,1,1)),f.x),f.y),f.z);
  }`;

function glowTexture() {
  const size=32, pixels=new Uint8Array(size*size*4);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const r=Math.hypot(2*(x+.5)/size-1,2*(y+.5)/size-1);
    const index=4*(x+y*size);
    pixels[index]=255; pixels[index+1]=133; pixels[index+2]=34;
    pixels[index+3]=Math.round(255*Math.pow(Math.max(0,1-r*r),4));
  }
  const texture=new THREE.DataTexture(pixels,size,size);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

/** An opaque molten core with a velocity-aligned flame shell and a sparse ember wake. */
export class MeteorFireball {
  readonly group = new THREE.Group();
  readonly bounds = new THREE.Box3();
  private readonly core: THREE.Mesh<THREE.SphereGeometry,THREE.ShaderMaterial>;
  private readonly plume: THREE.Mesh<THREE.LatheGeometry,THREE.ShaderMaterial>;
  private readonly embers: THREE.Points<THREE.BufferGeometry,THREE.PointsMaterial>;
  private readonly light: THREE.PointLight;
  private readonly halo: THREE.Sprite;
  private readonly tip = new THREE.Vector3();
  private readonly edge = new THREE.Vector3();
  private readonly clock = {value:0};

  constructor() {
    this.group.name = 'Meteor form';
    this.group.visible = false;
    this.core = new THREE.Mesh(new THREE.SphereGeometry(METEOR_RADIUS_M,40,28), new THREE.ShaderMaterial({
      uniforms:{time:this.clock},
      vertexShader:`
        varying vec3 surface;
        varying vec3 normalEye;
        varying vec3 viewDir;
        void main() {
          surface=normal;
          vec4 eye=modelViewMatrix*vec4(position,1.);
          normalEye=normalMatrix*normal; viewDir=-eye.xyz;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        varying vec3 surface; varying vec3 normalEye; varying vec3 viewDir; uniform float time;
        ${turbulence}
        void main() {
          vec3 n=normalize(surface), advect=vec3(.52,-1.95,.37)*time;
          float warp=noise3(n*3.+advect);
          float cell=noise3(n*5.6+2.*warp+advect);
          float grain=noise3(n*18.-advect*.5);
          float seams=1.-smoothstep(.012,.105,abs(cell-.51+.115*(grain-.5)));
          float fresnel=pow(1.-max(0.,dot(normalize(normalEye),normalize(viewDir))),1.55);
          float crust=smoothstep(.18,.82,warp*.68+grain*.32);
          vec3 c=mix(vec3(.095,.006,.002),vec3(.94,.115,.003),crust);
          c=mix(c,vec3(3.4,.95,.038),seams);
          c=mix(c,vec3(4.6,3.25,1.04),pow(seams,4.)*.82);
          c+=vec3(.92,.19,.009)*fresnel;
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.core.castShadow=true;
    this.core.name='Meteor molten core';
    // The broad root of the flame emerges from the rear hemisphere. Broken, tapered
    // filaments farther back reveal the court through the wake from every camera.
    const profile=[[.38,.12],[.58,.24],[.65,.39],[.63,.55],[.56,.74],[.46,.92],
      [.37,1.13],[.31,1.30],[.23,1.48],[.15,1.67],[.075,1.85],[.015,2.02]];
    this.plume=new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),48),
      new THREE.ShaderMaterial({
        uniforms:{time:this.clock}, transparent:true, depthWrite:false, side:THREE.DoubleSide,
        vertexShader:`
          uniform float time; varying vec3 surface; varying float height;
          void main() {
            vec3 p=position; height=clamp(p.y/2.,0.,1.);
            float a=atan(p.z,p.x);
            float curl=sin(3.*a-7.*height+4.*time)+.36*sin(7.*a+8.*height-6.*time);
            p.xz*=1.+(.045+.14*height)*curl;
            p.y+=.16*height*curl;
            p.x+=height*height*.14*sin(6.*height-3.5*time);
            p.z+=height*height*.12*cos(5.*height-3.5*time);
            surface=p; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          }`,
        fragmentShader:`
          uniform float time; varying vec3 surface; varying float height;
          ${turbulence}
          void main() {
            float a=atan(surface.z,surface.x);
            float streak=.5+.5*sin(5.*a-8.*height+3.*time+2.5*noise3(surface*3.-time*2.));
            float gust=noise3(vec3(surface.x*5.,surface.y*3.-time*5.,surface.z*5.));
            float fire=.58*gust+.42*streak;
            float alpha=smoothstep(.13+.44*height,.47+.32*height,fire)*(1.-smoothstep(.77,1.,height));
            alpha*=smoothstep(.01,.18,height);
            if (alpha<.025) discard;
            vec3 c=mix(vec3(.48,.009,.001),vec3(1.55,.19,.003),fire);
            c=mix(c,vec3(2.9,1.12,.067),smoothstep(.48,.92,fire)*(1.-height*.7));
            gl_FragColor=vec4(c,alpha*.91);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
    this.plume.name='Meteor flame wake';
    const glow=glowTexture();
    this.halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,opacity:.38,
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    this.halo.name='Meteor corona';
    this.halo.scale.setScalar(3.35);
    const dots = new THREE.BufferGeometry();
    dots.setAttribute('position',new THREE.BufferAttribute(new Float32Array(3*EMBERS),3).setUsage(THREE.DynamicDrawUsage));
    this.embers=new THREE.Points(dots,new THREE.PointsMaterial({color:0xffd767,size:.061,map:glow,
      blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,sizeAttenuation:true}));
    this.embers.frustumCulled=false;
    this.light = new THREE.PointLight(0xff7626,0,3.2,2);
    this.group.add(this.core,this.plume,this.embers,this.halo,this.light);
  }

  update(stunt:CampaignStunt|undefined,center:THREE.Vector3Like,reduced:boolean) {
    const amount=stunt?.fireball ?? 0, wake=stunt?.meteorWake;
    this.group.visible=Boolean(wake) && amount>.001;
    this.bounds.makeEmpty();
    if (!this.group.visible || !wake) return;
    this.clock.value=wake.seconds;
    this.group.position.copy(center);
    this.group.scale.setScalar(amount);
    this.group.quaternion.setFromUnitVectors(WORLD_UP,wake.direction);
    this.core.rotation.y=wake.seconds*.8;
    this.light.intensity=6*amount*amount;
    this.embers.visible=!reduced;
    // Keep a static, shorter flame in reduced motion.
    const plumeLength=reduced ? .62 : 1;
    this.plume.scale.y=plumeLength;
    if (!reduced) {
      const points=this.embers.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i=0;i<EMBERS;i++) {
        const age=(i*.618033989+wake.seconds*(.9+.12*(i%5)))%1;
        const angle=i*2.39996+age*1.4;
        const spread=.40+.26*Math.sin(age*Math.PI)+.12*(i%3);
        points.setXYZ(i,Math.cos(angle)*spread,.38+1.86*age,Math.sin(angle)*spread);
      }
      points.needsUpdate=true;
    }
    const radius=(METEOR_RADIUS_M+.09)*amount;
    this.edge.setScalar(radius);
    this.bounds.min.copy(center).sub(this.edge);
    this.bounds.max.copy(center).add(this.edge);
    this.tip.copy(center).addScaledVector(wake.direction,2.1*amount*plumeLength);
    this.edge.setScalar(.17*amount);
    this.bounds.expandByPoint(this.tip.sub(this.edge));
    this.bounds.expandByPoint(this.tip.addScaledVector(this.edge,2));
  }
}

/** The same single core and directional flame, drawn on the tactical canvas. */
export function drawTacticalMeteor(ctx:CanvasRenderingContext2D,x:number,y:number,radius:number,
  wakeX:number,wakeY:number,time:number,reduced:boolean):void {
  if (radius<.1) return;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(Math.atan2(wakeY,wakeX)-Math.PI/2);
  ctx.scale(radius,radius);
  const glow=ctx.createRadialGradient(0,0,.35,0,0,1.75);
  glow.addColorStop(0,'rgba(255,213,85,.9)');glow.addColorStop(.58,'rgba(255,113,14,.4)');glow.addColorStop(1,'rgba(255,70,10,0)');
  ctx.fillStyle=glow;ctx.fillRect(-1.75,-1.75,3.5,3.5);
  const flame=ctx.createLinearGradient(0,.1,0,3);
  flame.addColorStop(0,'#fff7b2');flame.addColorStop(.28,'#ffbf23');flame.addColorStop(.65,'#fa5913');flame.addColorStop(1,'rgba(196,40,21,0)');
  ctx.fillStyle=flame;
  for (let i=0;i<5;i++) {
    const off=(i-2)*.29, wav=Math.sin(3*time+i*1.7);
    const height=(2.6-.35*Math.abs(i-2)+.32*wav)*(reduced ? .70 : 1);
    ctx.beginPath();ctx.moveTo(off-.38,.36);
    ctx.bezierCurveTo(off-.42,1.35,off+.12+.18*wav,height-.46,off+.31*wav,height);
    ctx.bezierCurveTo(off+.18,1.42,off+.30,.88,off+.41,.33);ctx.fill();
  }
  if (!reduced) {
    ctx.fillStyle='#ffbd3c';
    for(let i=0;i<7;i++){
      const age=(i*.618+time*1.65)%1;
      ctx.beginPath();ctx.arc(Math.sin(i*2.4+age)*(.8+.19*age),.51+2.45*age,.065-.035*age,0,Math.PI*2);ctx.fill();
    }
  }
  const core=ctx.createRadialGradient(-.32,-.4,0,.08,.08,1.1);
  core.addColorStop(0,'#fff1a0');core.addColorStop(.35,'#ffa41c');core.addColorStop(.72,'#d4530b');core.addColorStop(1,'#8d290a');
  ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fillStyle=core;ctx.fill();ctx.clip();
  ctx.rotate(.5*time);ctx.lineWidth=.07;ctx.lineCap='round';ctx.strokeStyle='#ffed79';
  for(let i=0;i<4;i++){
    ctx.beginPath();ctx.moveTo(-1.1,-.56+.38*i);
    ctx.bezierCurveTo(-.53,-1+.37*i,.08,.37+.31*i,.48,-.89+.43*i);
    ctx.quadraticCurveTo(.73,-.97+.51*i,1.12,-.85+.41*i);ctx.stroke();
  }
  ctx.restore();
}
