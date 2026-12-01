import * as THREE from 'three';
import { FINAL_DUNK_LEVEL } from '../../../shared/campaign/progression';
import { dunkTiming } from '../../../shared/rules/dunkFlight';

export const gameplayViews = ['broadcast', 'sideline', 'baseline'] as const;
export type GameplayView = (typeof gameplayViews)[number];
type MountedView = Exclude<GameplayView, 'broadcast'>;
type ScreenRect = { left: number; right: number; top: number; bottom: number };

const maximumRiseM = dunkTiming(FINAL_DUNK_LEVEL).peakRiseM;

/** A ground-level shot for standard dunks, rising smoothly alongside the larger arcs. */
export function dunkCraneTravel(riseM: number): number {
  return THREE.MathUtils.smoothstep(riseM, 1.5, maximumRiseM);
}

/**
 * Sideline and baseline positions stay inside the venue shell. The jibs rise alongside
 * high dunks, while reduced motion uses fixed tripods at court level.
 */
export class MountedGameCamera {
  private readonly aim = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly lens = new PlayfieldLens();

  update(camera: THREE.PerspectiveCamera, view: MountedView, points: THREE.Vector3[], focus: THREE.Vector3,
    width: number, height: number, safe: ScreenRect, dt: number, quiet: boolean, cut: boolean, dunkRise: number): void {
    const steadyHeight = quiet ? 1.35 : 0;
    // From this baseline corner, the sight line to the rim passes outside the glass backboard.
    const crane = quiet ? 0 : dunkCraneTravel(dunkRise);
    if (view === 'baseline') {
      camera.position.set(7.92 - 4.15 * crane, 5.45 + steadyHeight + 6.65 * crane, -7.57);
    } else {
      camera.position.set(quiet ? -11.3 : -8.75 + 5.7 * crane, 5.05 + steadyHeight + 7.4 * crane, 1.7 - 5.35 * crane);
    }

    if (quiet) this.target.set(0, 1.45, -.3);
    else this.target.copy(focus);
    if (cut || quiet) this.aim.copy(this.target);
    else this.aim.lerp(this.target, 1 - Math.exp(-dt * 4.7));
    camera.lookAt(this.aim);
    camera.updateMatrixWorld(true);

    this.lens.fit(camera,points,width,height,safe,dt,cut,quiet,width<height ? 43 : 33);
  }
}

/** Fits a full projected subject rectangle without changing the physical camera position or bearing. */
export class PlayfieldLens {
  private readonly projected = new THREE.Vector3();
  private readonly rect: ScreenRect = { left: 0, right: 1, top: 0, bottom: 1 };
  public centerX = .5;
  public centerY = .5;

  fit(camera:THREE.PerspectiveCamera,subjects:THREE.Vector3[],width:number,height:number,
    safe:ScreenRect,dt:number,cut:boolean,steady:boolean,minimum:number):void {
    const previousFov = camera.fov;
    camera.clearViewOffset();
    camera.fov = 45;
    camera.updateProjectionMatrix();
    this.projectBounds(camera, subjects);
    const r = this.rect;
    // With the same optical axis, projection extents scale with 1/tan(fov/2).
    const scale = Math.max((r.right - r.left) / (safe.right - safe.left),
      (r.bottom - r.top) / (safe.bottom - safe.top));
    const requiredFov = Math.max(minimum, THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(Math.PI / 8) * scale * 1.015)));
    // In reduced motion the tripod, aim and lens stay still while the current frame remains usable.
    camera.fov = cut ? requiredFov : Math.max(requiredFov, steady ? previousFov : THREE.MathUtils.damp(previousFov, requiredFov, 3.3, dt));
    camera.updateProjectionMatrix();
    this.projectBounds(camera, subjects);
    const minX = safe.left - r.left + .5, maxX = safe.right - r.right + .5;
    const minY = safe.top - r.top + .5, maxY = safe.bottom - r.bottom + .5;
    const goalX = (minX + maxX) * .5, goalY = (minY + maxY) * .5;
    this.centerX = cut ? goalX : THREE.MathUtils.clamp(steady ? this.centerX : THREE.MathUtils.damp(this.centerX, goalX, 5.5, dt), minX, maxX);
    this.centerY = cut ? goalY : THREE.MathUtils.clamp(steady ? this.centerY : THREE.MathUtils.damp(this.centerY, goalY, 5.5, dt), minY, maxY);
    camera.setViewOffset(width, height, (.5 - this.centerX) * width, (.5 - this.centerY) * height, width, height);
  }

  private projectBounds(camera: THREE.PerspectiveCamera, points: THREE.Vector3[]): void {
    const r = this.rect;
    r.left = r.top = Infinity;
    r.right = r.bottom = -Infinity;
    for (const point of points) {
      const p = this.projected.copy(point).project(camera);
      const x = (p.x + 1) * .5, y = (1 - p.y) * .5;
      r.left = Math.min(r.left, x); r.right = Math.max(r.right, x);
      r.top = Math.min(r.top, y); r.bottom = Math.max(r.bottom, y);
    }
  }
}
