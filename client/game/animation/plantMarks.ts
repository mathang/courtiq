import * as THREE from 'three';
import type { PlayerSimState } from '../../../shared/rules/matchStateMachine';

/** A planted pivot leaves a short sole mark in the grit, aligned with the incoming slide. */
export class PlantMarks {
  private static readonly count = 24;
  private readonly poses = Array.from({ length: PlantMarks.count }, () => new THREE.Object3D());
  private readonly age = new Float32Array(PlantMarks.count).fill(Infinity);
  private readonly lastVelocity = [new THREE.Vector2(), new THREE.Vector2()];
  private readonly cooldown = [0, 0];
  private next = 0;
  readonly mesh: THREE.InstancedMesh;

  constructor() {
    const sole = document.createElement('canvas');
    sole.width = 128;
    sole.height = 64;
    const ctx = sole.getContext('2d')!;
    const fade = ctx.createLinearGradient(0, 0, 128, 0);
    fade.addColorStop(0, '#13232a00');
    fade.addColorStop(.6, '#13232a9e');
    fade.addColorStop(1, '#13232a44');
    ctx.fillStyle = fade;
    for (let groove = 0; groove < 5; groove++) {
      ctx.beginPath();
      ctx.ellipse(60 + groove * 2, 13 + groove * 8, 56 - groove * 2, 3, -.06, 0, Math.PI * 2);
      ctx.fill();
    }
    const texture = new THREE.CanvasTexture(sole);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, PlantMarks.count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
    for (const [i, pose] of this.poses.entries()) {
      pose.scale.setScalar(0);
      pose.updateMatrix();
      this.mesh.setMatrixAt(i, pose.matrix);
    }
  }

  update(players: [PlayerSimState, PlayerSimState], dt: number, active: boolean): void {
    if (dt === 0 && active) return;
    if (!active) {
      if (this.mesh.visible) this.age.fill(Infinity);
      this.mesh.visible = false;
      this.lastVelocity.forEach(v => v.set(0, 0));
      return;
    }
    for (const p of players) {
      const slot = p.slot, previous = this.lastVelocity[slot], speed = previous.length();
      this.cooldown[slot] = Math.max(0, this.cooldown[slot] - dt);
      const braking = speed > 2.9 && (speed - (previous.x * p.vx + previous.y * p.vz) / speed) / Math.max(.001, dt) > 13;
      if (braking && this.cooldown[slot] === 0 && !p.finishKind && !p.defenseAction) {
        const i = this.next, pose = this.poses[i];
        this.next = (i + 1) % this.age.length;
        const foot = (p.moveSide || p.dribbleHand || 1) * .15;
        pose.position.set(p.x - previous.x / speed * .23 - previous.y / speed * foot, .012 + .0001 * i,
          p.z - previous.y / speed * .23 + previous.x / speed * foot);
        pose.rotation.y = -Math.atan2(previous.y, previous.x);
        this.age[i] = 0;
        this.cooldown[slot] = .30;
      }
      previous.set(p.vx, p.vz);
    }
    let visible = false;
    for (let i = 0; i < this.age.length; i++) {
      this.age[i] += dt;
      const life = Math.max(0, 1 - this.age[i] / 2.6);
      const pose = this.poses[i];
      if (life === 0 && pose.scale.x === 0) continue;
      visible ||= life > 0;
      pose.scale.set(life > 0 ? .54 : 0, 1, .21 * Math.min(1, life * 2));
      pose.updateMatrix();
      this.mesh.setMatrixAt(i, pose.matrix);
    }
    this.mesh.visible = visible;
    if (visible) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
