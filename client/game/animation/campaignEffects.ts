import * as THREE from 'three';
import { MeteorFireball } from './meteorFireball';
import type { CampaignStunt } from './campaignDunk';
import { COURT_GEOMETRY } from '../../../shared/config/balance';

const SPARKS = 144;
export const FIREWORKS_SECONDS = 1.25;
const victoryBursts = [
  { x: -6.6, y: 2.3, z: -5.4, delay: 0 },
  { x: 6.6, y: 2.7, z: -5.7, delay: .13 },
  { x: -5.2, y: 2.1, z: .8, delay: .36 },
  { x: 5.6, y: 2.35, z: .3, delay: .5 },
  { x: 0, y: 4.25, z: -8, delay: .7 },
  { x: -3.8, y: 3.25, z: -7, delay: .95 },
  { x: 3.8, y: 3.5, z: -7, delay: 1.05 },
];
const sparksPerBurst = 32;
const colours = [0xffa536, 0xff548b, 0xffed80, 0x57e4ff, 0xa78bff, 0xc8ff85];

/** Keep sparks in one buffer and reuse the fireball materials across every possession. */
export class CampaignEffects {
  readonly group = new THREE.Group();
  private readonly victory: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly velocities = new Float32Array(SPARKS * 3);
  private readonly origins = new Float32Array(SPARKS * 3);
  private readonly fireball = new MeteorFireball();
  readonly meteorForm = this.fireball.group;
  readonly meteorBounds = this.fireball.bounds;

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

    const count = sparksPerBurst * victoryBursts.length;
    const victoryGeometry = new THREE.BufferGeometry();
    const victoryPositions = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    victoryPositions.setUsage(THREE.DynamicDrawUsage);
    victoryGeometry.setAttribute('position', victoryPositions);
    const victoryColors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) new THREE.Color(colours[Math.floor(i / sparksPerBurst) % colours.length]).toArray(victoryColors, i * 3);
    victoryGeometry.setAttribute('color', new THREE.BufferAttribute(victoryColors, 3));
    this.victory = new THREE.Points(victoryGeometry, new THREE.PointsMaterial({
      size: .11, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.victory.visible = false;
    this.victory.frustumCulled = false;
    this.group.add(this.sparks, this.meteorForm, this.victory);
  }

  updateVictory(seconds: number): void {
    const time = seconds - 1.45;
    this.victory.visible = time > 0 && time < 2.42;
    if (!this.victory.visible) return;
    const positions = this.victory.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (const [index, burst] of victoryBursts.entries()) {
      const age = time - burst.delay;
      for (let i = 0; i < sparksPerBurst; i++) {
        const point = index * sparksPerBurst + i;
        if (age < 0 || age > 1.35) {
          positions.setXYZ(point, burst.x, -10, burst.z);
          continue;
        }
        const angle = i * 2.39996;
        const speed = 2.1 + ((i * 23) % 17) / 13;
        positions.setXYZ(point, burst.x + Math.cos(angle) * speed * age,
          burst.y + (Math.sin(angle) * speed + 1.35) * age - 2.7 * age * age,
          burst.z + Math.sin(i * 1.72) * age * 1.7);
      }
    }
    positions.needsUpdate = true;
    this.victory.material.opacity = Math.min(1, (2.42 - time) * 3);
  }

  update(fireworkTime: number, stunt: CampaignStunt | undefined, pos: THREE.Vector3Like, reduced: boolean): void {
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
    this.fireball.update(stunt,pos,reduced);
  }
}
