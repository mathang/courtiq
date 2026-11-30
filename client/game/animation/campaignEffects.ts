import * as THREE from 'three';
import { COURT_GEOMETRY } from '../../../shared/config/balance';

const SPARKS = 144;
export const FIREWORKS_SECONDS = 1.25;
const colours = [0xffa536, 0xff548b, 0xffed80, 0x57e4ff, 0xa78bff, 0xc8ff85];

/** Keep sparks in one buffer and reuse the fireball materials across every possession. */
export class CampaignEffects {
  readonly group = new THREE.Group();
  private readonly sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly velocities = new Float32Array(SPARKS * 3);
  private readonly origins = new Float32Array(SPARKS * 3);
  private readonly meteor: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly halo: THREE.Sprite;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    const positions = new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3);
    positions.setUsage(THREE.DynamicDrawUsage);
    const tints = new Float32Array(SPARKS * 3);
    for (let i = 0; i < SPARKS; i++) {
      const arm = i % 6;
      const angle = i * 2.399963;
      const speed = 1.2 + 2.8 * ((i * 37 % 101) / 101);
      this.origins.set([((arm % 3) - 1) * .7, arm < 3 ? .35 : -.32, 0], i * 3);
      this.velocities.set([Math.cos(angle) * speed, Math.sin(angle) * speed + 2.1, .2 + (i % 11) * .095], i * 3);
      new THREE.Color(colours[arm]).toArray(tints, i * 3);
    }
    geometry.setAttribute('position', positions);
    geometry.setAttribute('color', new THREE.BufferAttribute(tints, 3));
    this.sparks = new THREE.Points(geometry, new THREE.PointsMaterial({
      vertexColors: true, size: .075, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.sparks.position.set(COURT_GEOMETRY.hoopX, 3.38, COURT_GEOMETRY.backboardZ);
    this.sparks.frustumCulled = false;
    this.sparks.visible = false;

    const flame = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        varying vec3 vLocal;
        void main() {
          vLocal = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vLocal;
        uniform float uTime;
        void main() {
          vec3 n = normalize(vLocal);
          float stream = sin(8.0*n.y - 6.0*uTime + 3.0*sin(5.0*n.x+3.0*n.z+uTime));
          float veins = smoothstep(-0.35,0.75,stream);
          vec3 fire = mix(vec3(1.0,.12,.012),vec3(1.0,.82,.16),veins);
          gl_FragColor = vec4(mix(fire,vec3(1.0,.97,.72),pow(veins,7.0)*.65),1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.meteor = new THREE.Mesh(new THREE.SphereGeometry(.46, 28, 20), flame);
    this.meteor.visible = false;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const glow = ctx.createRadialGradient(32,32,3,32,32,32);
    glow.addColorStop(0, 'rgba(255,231,110,.82)');
    glow.addColorStop(.55, 'rgba(255,124,30,.56)');
    glow.addColorStop(1, 'rgba(255,92,8,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0,0,64,64);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.halo.visible = false;
    this.group.add(this.sparks, this.meteor, this.halo);
  }

  update(fireworkTime: number, meteorScale: number, pos: THREE.Vector3Like, now: number): void {
    this.sparks.visible = fireworkTime > 0;
    if (this.sparks.visible) {
      const age = FIREWORKS_SECONDS - fireworkTime;
      const points = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < SPARKS; i++) {
        const n = i * 3;
        points.setXYZ(i, this.origins[n] + this.velocities[n] * age,
          this.origins[n+1] + this.velocities[n+1] * age - 2.9 * age * age,
          this.velocities[n+2] * age);
      }
      points.needsUpdate = true;
      this.sparks.material.opacity = Math.min(1, fireworkTime * 2);
    }
    this.meteor.visible = this.halo.visible = meteorScale > .01;
    if (this.meteor.visible) {
      this.meteor.position.copy(pos);
      this.halo.position.copy(pos);
      this.meteor.scale.setScalar(meteorScale);
      this.halo.scale.setScalar(1.8 * meteorScale);
      this.meteor.material.uniforms.uTime.value = now;
    }
  }
}
