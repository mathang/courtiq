import * as THREE from 'three';
import { COURT_GEOMETRY } from '../../../shared/config/balance';
import type { CourtPoint2D } from '../../../shared/rules/block';

const WIDTH = 2.5;
const DEPTH = 1.56;
const FLOOR_Y = 0.038;
type Bounds = { left: number; right: number; top: number; bottom: number };

function overlapFraction(panel: Bounds, other: Bounds): number {
  const width = Math.max(0, Math.min(panel.right, other.right) - Math.max(panel.left, other.left));
  const height = Math.max(0, Math.min(panel.bottom, other.bottom) - Math.max(panel.top, other.top));
  return width * height / ((panel.right - panel.left) * (panel.bottom - panel.top));
}

function floorPosition(x: number, z: number): CourtPoint2D {
  return {
    x: THREE.MathUtils.clamp(x, COURT_GEOMETRY.minX + WIDTH / 2, COURT_GEOMETRY.maxX - WIDTH / 2),
    z: THREE.MathUtils.clamp(z, COURT_GEOMETRY.minZ + DEPTH / 2, COURT_GEOMETRY.maxZ - DEPTH / 2),
  };
}

export function forecastFloorPosition(attacker: CourtPoint2D): CourtPoint2D {
  const inward = attacker.x > 0 ? -1 : 1;
  return floorPosition(attacker.x + inward * 2.25, attacker.z - .95);
}

export function paintShotForecast(ctx: CanvasRenderingContext2D, percent: number): void {
  ctx.clearRect(0, 0, 512, 320);
  ctx.beginPath();
  ctx.roundRect(12, 10, 488, 300, 18);
  ctx.fillStyle = '#11252bef';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#b2e7d0';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffef5';
  ctx.font = 'italic 900 174px system-ui, sans-serif';
  ctx.fillText(`${percent}%`, 256, 125);
  ctx.fillStyle = '#a1ffef';
  ctx.font = '850 63px system-ui, sans-serif';
  ctx.fillText('IF CORRECT', 256, 249);
}

export class ShotForecastDecal {
  private readonly canvas = document.createElement('canvas');
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private readonly context: CanvasRenderingContext2D;
  private previous: number | null = null;
  private readonly sample = new THREE.Vector3();
  public readonly mesh: THREE.Mesh;
  public screenBounds: Bounds | null = null;
  public playerOverlap = 0;

  constructor() {
    this.canvas.width = 512;
    this.canvas.height = 320;
    this.context = this.canvas.getContext('2d')!;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, DEPTH),
      new THREE.MeshBasicMaterial({
        map: this.texture, transparent: true, depthWrite: false, toneMapped: false, fog: false,
      }),
    );
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  public update(
    attacker: CourtPoint2D,
    defender: CourtPoint2D,
    percent: number | null,
    camera: THREE.PerspectiveCamera,
    preferredScale = 1,
    screenRight: Readonly<CourtPoint2D> | null = null,
  ): void {
    const wasVisible = this.mesh.visible;
    this.mesh.visible = percent !== null;
    this.screenBounds = null;
    this.playerOverlap = 0;
    if (percent === null) return;
    camera.updateMatrixWorld();
    const rightX = screenRight?.x ?? 1, rightZ = screenRight?.z ?? 0;
    this.mesh.rotation.z = Math.atan2(-rightZ, rightX);
    const inward = attacker.x > 0 ? -1 : 1;
    const attackerBounds = this.projectBounds(attacker.x, attacker.z, .46, .28, [.10, 2.12], camera);
    const defenderBounds = this.projectBounds(defender.x, defender.z, .46, .28, [.10, 2.12], camera);
    const positions = [
      forecastFloorPosition(attacker),
      floorPosition(attacker.x - inward * 2.25, attacker.z - .95),
      floorPosition(attacker.x + inward * 2.4, attacker.z + .9),
      floorPosition(attacker.x - inward * 2.4, attacker.z + .9),
      floorPosition(attacker.x + inward * 1.65, attacker.z - 2.25),
      floorPosition(attacker.x - inward * 1.65, attacker.z - 2.25),
      floorPosition(attacker.x + inward * 3.7, attacker.z - 1.55),
      floorPosition(attacker.x - inward * 3.7, attacker.z - 1.55),
      floorPosition(attacker.x + inward * 3.6, attacker.z + .30),
      floorPosition(attacker.x - inward * 3.6, attacker.z + .30),
      floorPosition(attacker.x + inward * 2.5, attacker.z - 3.0),
      floorPosition(attacker.x - inward * 2.5, attacker.z - 3.0),
      floorPosition(attacker.x, attacker.z - 2.45),
    ];
    const { x: previousX, z: previousZ } = this.mesh.position;
    let bestScore = Infinity;
    for (const { x, z } of positions) {
      const distance = Math.hypot(x - attacker.x, z - attacker.z);
      const movement = wasVisible ? Math.hypot(x - previousX, z - previousZ) : 0;
      for (const factor of [1, .82, .70]) {
        const scale = preferredScale * factor;
        const bounds = this.projectBounds(x, z, WIDTH * scale / 2, DEPTH * scale / 2, [FLOOR_Y], camera, rightX, rightZ);
        const edge = Math.max(0, .025 - bounds.left) + Math.max(0, bounds.right - .975)
          + Math.max(0, .14 - bounds.top) + Math.max(0, bounds.bottom - .865);
        const overlap = overlapFraction(bounds, attackerBounds) + overlapFraction(bounds, defenderBounds);
        const score = edge * 65 + overlap * 8 + (1 - factor) * 1.35 + distance * .12 + movement * .045;
        if (score >= bestScore) continue;
        bestScore = score;
        this.screenBounds = bounds;
        this.playerOverlap = overlap;
        this.mesh.position.set(x, FLOOR_Y, z);
        this.mesh.scale.set(scale, scale, 1);
      }
    }
    if (this.previous !== percent) {
      paintShotForecast(this.context, percent);
      this.texture.needsUpdate = true;
      this.previous = percent;
    }
  }

  private projectBounds(
    x: number, z: number, halfWidth: number, halfDepth: number, heights: readonly number[],
    camera: THREE.PerspectiveCamera, rightX = 1, rightZ = 0,
  ): Bounds {
    const bounds = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const y of heights) {
      for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
          const sample = this.sample.set(x + side * halfWidth * rightX - end * halfDepth * rightZ, y,
            z + side * halfWidth * rightZ + end * halfDepth * rightX).project(camera);
          const screenX = (1 + sample.x) / 2;
          const screenY = (1 - sample.y) / 2;
          bounds.left = Math.min(bounds.left, screenX);
          bounds.right = Math.max(bounds.right, screenX);
          bounds.top = Math.min(bounds.top, screenY);
          bounds.bottom = Math.max(bounds.bottom, screenY);
        }
      }
    }
    return bounds;
  }

  public dispose(): void {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
