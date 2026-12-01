import * as THREE from "three";
import { COURT_GEOMETRY } from "../../../shared/config/balance";
import type {
  MatchPhase,
  PlayerSimState,
} from "../../../shared/rules/matchStateMachine";
import type { Vector3D } from "../../../shared/rules/shot";
import { MountedGameCamera, PlayfieldLens, type GameplayView } from "./gameplayViews";
export { gameplayViews, type GameplayView } from "./gameplayViews";
import { getAirPose } from "../../../shared/rules/streetMoves";

/** Phone-landscape class: wide and short enough that height, not width, limits framing. */
export function isShortLandscapeViewport(width: number, height: number): boolean {
  return height <= 560 && width / Math.max(1, height) >= 1.3;
}
/** Horizontal clearance for the joystick/action clusters in phone landscape. */
export const SHORT_LANDSCAPE_SIDE_MARGIN = 0.17;
/** Never move closer than this fraction of the default fitted distance. */
export const SHORT_LANDSCAPE_MIN_DISTANCE_SCALE = 0.55;

/** A possession director using airborne actors and the space above the question. */
export class CourtCameraController {
  public readonly camera: THREE.PerspectiveCamera;
  private gameplayView: GameplayView = 'broadcast';
  private cutOnUpdate = false;
  private readonly mountedCamera = new MountedGameCamera();
  private readonly indoorLens = new PlayfieldLens();
  private indoorLensActive = false;
  private readonly right = new THREE.Vector3();
  private fittingCamera: THREE.PerspectiveCamera;
  private currentPos = new THREE.Vector3(2.3, 7.8, 12.5);
  private currentLookAt = new THREE.Vector3(0, 1.1, -1.3);
  private width = 1280;
  private height = 720;
  private viewCenter = 0.5;
  private horizontalCenter = .5;
  private mode = "broadcast";
  private shotSide = 1;
  private wasFinishing = false;
  private impact = 0;
  private subjects: THREE.Vector3[] = [];
  private safeRect = { top: 0.12, bottom: 0.9 };

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.1, 120);
    this.fittingCamera = this.camera.clone();
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
  }
  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.aspect = this.width / this.height;
    this.camera.fov = this.camera.aspect < 1 ? 54 : 43;
    this.camera.updateProjectionMatrix();
  }
  public setGameplayView(view: GameplayView): void {
    if (view === this.gameplayView) return;
    this.gameplayView = view;
    this.cutOnUpdate = true;
  }
  /** The horizontal screen-right direction in court coordinates; Broadcast uses legacy controls. */
  public movementBasis(): {x:number; z:number} | null {
    if (this.gameplayView === 'broadcast') return null;
    this.right.setFromMatrixColumn(this.camera.matrixWorld, 0);
    const length = Math.hypot(this.right.x, this.right.z) || 1;
    return { x: this.right.x / length, z: this.right.z / length };
  }
  public triggerImpact(kind: "basket" | "block" | "miss"): void {
    this.impact = kind === "basket" ? 0.65 : kind === "block" ? 0.45 : 0.22;
  }
  private compose(camera: THREE.PerspectiveCamera, center: number, horizontal = .5): void {
    camera.setViewOffset(
      this.width,
      this.height,
      (.5 - horizontal) * this.width,
      (0.5 - center) * this.height,
      this.width,
      this.height,
    );
  }
  public update(params: {
    phase: MatchPhase;
    players: [PlayerSimState, PlayerSimState];
    ballPos: Vector3D;
    attackerSlot?: 0 | 1;
    reducedMotion: boolean;
    deltaSec: number;
    coastalCourt?: boolean;
    safeTop?: number;
    safeBottom?: number;
  }): void {
    const { phase, players, ballPos, reducedMotion } = params;
    const dt = THREE.MathUtils.clamp(params.deltaSec, 0, 0.1);
    const attacker = players[params.attackerSlot ?? 0],
      defender = players[(params.attackerSlot ?? 0) === 0 ? 1 : 0];
    const shot = Boolean(attacker.finishKind);
    const duel = phase === "QuestionReady" || phase === "Duel";
    const attackPose = getAirPose(attacker),
      defendPose = getAirPose(defender);
    const approach =
      phase === "Possession" &&
      Math.hypot(attacker.x, attacker.z - COURT_GEOMETRY.hoopZ) < 4.1;
    const splitDuel = (duel || phase === "Resolution" || phase === "Feedback") && this.width >= 560 && isShortLandscapeViewport(this.width,this.height);
    this.safeRect = {
      top: params.safeTop ?? 0.12,
      bottom: splitDuel ? .91 : duel ? (params.safeBottom ?? 0.55) : .855,
    };
    if (shot && !this.wasFinishing) {
      const end = getAirPose({
        ...attacker,
        finishElapsedSec: 0.84,
        finishResolutionSec: 0.3,
      });
      this.shotSide =
        Math.abs(end.x) > 0.06 ? Math.sign(end.x) : Math.sign(attacker.x) || 1;
    }
    this.wasFinishing = shot;
    const cut = this.cutOnUpdate;
    this.cutOnUpdate = false;
    if (reducedMotion && this.gameplayView === 'broadcast') {
      this.mode = "steady";
      this.impact = 0;
      this.viewCenter = 0.5;
      this.horizontalCenter = splitDuel && !params.coastalCourt ? .235 : .5;
      this.currentPos.set(0, 8.8, 11.6);
      this.currentLookAt.set(0, 1.35, -1.7);
      if (this.horizontalCenter !== .5) this.compose(this.camera, .5, this.horizontalCenter);
      else this.camera.clearViewOffset();
      this.camera.position.copy(this.currentPos);
      this.camera.lookAt(this.currentLookAt);
      this.camera.fov = this.camera.aspect < 1 ? 56 : 44;
      this.camera.updateProjectionMatrix();
      return;
    }
    const midX = (players[0].x + players[1].x) * 0.5,
      midZ = (players[0].z + players[1].z) * 0.5;
    const look = new THREE.Vector3(midX * .72, 1.3, midZ * .70 + COURT_GEOMETRY.hoopZ * .30);
    // The indoor broadcast sits one camera row higher to show the far supporters behind the rim.
    const position = new THREE.Vector3(
      (params.coastalCourt ? 2.95 : 3.55) + midX * .58,
      params.coastalCourt ? 4.08 : 4.45,
      midZ + (params.coastalCourt ? 7.35 : 7.75),
    );
    this.mode = approach ? "drive" : "broadcast";
    if (approach) {
      const comboEnergy = attacker.onFire
        ? 0.45
        : attacker.trickCombo >= 2
          ? 0.28
          : 0;
      look.set(
        attacker.x * 0.42,
        1.14 + comboEnergy * 0.12,
        (attacker.z + COURT_GEOMETRY.hoopZ) * 0.5,
      );
      position.set(
        2.8 + attacker.x * 0.34,
        (params.coastalCourt ? 4.15 : 4.65) - comboEnergy * 0.55,
        (params.coastalCourt ? 6.55 : 7.20) - comboEnergy * 0.45,
      );
    }
    if (shot && (duel || phase === "Resolution")) {
      this.mode = duel
        ? attacker.finishElapsedSec < 0.84
          ? "gather"
          : "hang"
        : "finish";
      look.set(
        attackPose.x * 0.4,
        Math.max(1.35, attackPose.y + 1.0),
        COURT_GEOMETRY.hoopZ + 0.25,
      );
      position.set(this.shotSide * 4.85, 4.78, 3.05);
    } else if (phase === "Feedback") {
      this.mode = "recovery";
    }
    const points: THREE.Vector3[] = [];
    const include = (pose: { x: number; y: number; z: number }) => {
      points.push(
        new THREE.Vector3(pose.x, Math.max(0.04, pose.y + 0.03), pose.z),
      );
      points.push(new THREE.Vector3(pose.x, pose.y + 2.12, pose.z));
    };
    include(attackPose);
    if (
      this.gameplayView !== 'broadcast' || !shot ||
      Math.hypot(defendPose.x - attackPose.x, defendPose.z - attackPose.z) < 2.8
    )
      include(defendPose);
    points.push(
      new THREE.Vector3(COURT_GEOMETRY.hoopX, 3.45, COURT_GEOMETRY.hoopZ),
    );
    if (shot || phase === 'Possession')
      points.push(new THREE.Vector3(ballPos.x, ballPos.y + 0.16, ballPos.z));
    if (this.gameplayView !== 'broadcast') {
      for (const x of [-.94, .94]) {
        points.push(new THREE.Vector3(x, 3.96, COURT_GEOMETRY.backboardZ));
        points.push(new THREE.Vector3(x, 2.82, COURT_GEOMETRY.backboardZ));
      }
    }
    if (params.coastalCourt === false && (this.gameplayView !== 'broadcast' || this.camera.aspect < 1 || isShortLandscapeViewport(this.width, this.height))) {
      // The clock housing extends above the backboard. Protect its top corners under the HUD.
      for (const x of [-.48, .48]) {
        points.push(new THREE.Vector3(COURT_GEOMETRY.hoopX + x, 4.59, COURT_GEOMETRY.backboardZ - .065));
      }
    }
    this.subjects = points;
    if (this.gameplayView !== 'broadcast') {
      const answering = duel || phase === 'Resolution' || phase === 'Feedback';
      if (answering && !splitDuel) this.safeRect.bottom = params.safeBottom ?? .55;
      if (reducedMotion) this.mode = 'steady';
      const portrait = this.width < this.height;
      const outerMargin = isShortLandscapeViewport(this.width,this.height) && !answering
        ? SHORT_LANDSCAPE_SIDE_MARGIN : portrait ? .085 : .045;
      look.set(
        attackPose.x * .49 + defendPose.x * .27,
        1.22 + attackPose.y * .38 + defendPose.y * .12,
        attackPose.z * .49 + defendPose.z * .27 + COURT_GEOMETRY.hoopZ * .24,
      );
      this.mountedCamera.update(this.camera, this.gameplayView, points, look, this.width, this.height,
        {left: outerMargin, right: splitDuel ? .465 : 1 - outerMargin,
         top: this.safeRect.top + .022, bottom: this.safeRect.bottom - .022},
        dt, reducedMotion, cut);
      return;
    }
    let center = duel
      ? (this.safeRect.top + this.safeRect.bottom) * 0.5
      : 0.5;
    const baseFov = this.camera.aspect < 1 ? 54 : 43;
    const direction = position.clone().sub(look).normalize();
    let distance = position.distanceTo(look);
    const test = this.fittingCamera;
    test.aspect = this.camera.aspect;
    test.fov = baseFov;
    const horizontal = splitDuel ? .235 : .5;
    this.compose(test, center, horizontal);
    const shortLandscape = isShortLandscapeViewport(this.width, this.height);
    // Phone landscape keeps both thumbs' controls in the lower corners, so athletes
    // are framed inside the central band instead of across the full width.
    const sideMargin = shortLandscape && !duel && !splitDuel ? SHORT_LANDSCAPE_SIDE_MARGIN : this.camera.aspect < 1 ? .13 : 0.065;
    const projected = new THREE.Vector3();
    const framed = () => {
      test.updateMatrixWorld(true);
      return points.every((p) => {
        const n = projected.copy(p).project(test);
        const x = (n.x + 1) * 0.5,
          y = (1 - n.y) * 0.5;
        return (
          x > sideMargin &&
          x < (splitDuel ? .475 - sideMargin : 1 - sideMargin) &&
          y > this.safeRect.top + 0.015 &&
          y < this.safeRect.bottom - 0.015
        );
      });
    };
    const fits = (d: number) => {
      test.position.copy(look).addScaledVector(direction, d);
      test.lookAt(look);
      if (params.coastalCourt === false && shortLandscape && phase === 'Possession') {
        // Use unoccupied room below the clock before backing away from the athletes.
        this.compose(test, .5, horizontal);
        test.updateMatrixWorld(true);
        let top = 1, bottom = 0;
        for (const point of points) {
          const y = (1 - projected.copy(point).project(test).y) / 2;
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
        center = .5 + THREE.MathUtils.clamp((this.safeRect.top + this.safeRect.bottom - top - bottom) / 2, -.13, .16);
        this.compose(test, center, horizontal);
      }
      return framed();
    };
    for (let i = 0; i < 18; i++) {
      if (fits(distance)) break;
      distance *= 1.1;
    }
    if (shortLandscape) {
      // A short, wide screen has spare width but little height. The default
      // broadcast distance left athletes ~40-60px tall; move in while every
      // subject (both athletes, rim, airborne ball) still fits the safe band.
      const nearest = distance * SHORT_LANDSCAPE_MIN_DISTANCE_SCALE;
      while (distance * 0.95 >= nearest && fits(distance * 0.95)) distance *= 0.95;
    }
    if (params.coastalCourt === false && shortLandscape && phase === 'Possession') fits(distance);
    // A long jump shot can demand a wide portrait composition. Keep the lens below the
    // fieldhouse roof and in front of its entry wall; solve any remaining width optically.
    const physicalLimit = params.coastalCourt === false ? Math.min(
      direction.y > 0 ? (7.25-look.y)/direction.y : Infinity,
      direction.z > 0 ? (11.7-look.z)/direction.z : Infinity,
      direction.x > 0 ? (12-look.x)/direction.x : direction.x < 0 ? (-12-look.x)/direction.x : Infinity,
    ) : Infinity;
    const useIndoorLens = distance > physicalLimit;
    position.copy(look).addScaledVector(direction, Math.min(distance, physicalLimit));
    const rate = duel || phase === "Resolution" ? 5.8 : 3.8;
    const alpha = cut ? 1 : 1 - Math.exp(-dt * rate);
    this.currentPos.lerp(position, alpha);
    this.currentLookAt.lerp(look, alpha);
    this.viewCenter = cut ? center : THREE.MathUtils.damp(this.viewCenter, center, 8, dt);
    this.horizontalCenter = cut ? horizontal : THREE.MathUtils.damp(this.horizontalCenter, horizontal, 9, dt);
    // The destination fits both athletes, but damping alone can leave the ball
    // carrier outside the actual frame after an explosive change of direction.
    if ((phase === 'Possession' || (duel && params.coastalCourt === false && this.camera.aspect < 1)) && dt > 0) {
      const candidateLook = new THREE.Vector3();
      const fitsBlend = (amount: number) => {
        test.position.lerpVectors(this.currentPos, position, amount);
        test.lookAt(candidateLook.lerpVectors(this.currentLookAt, look, amount));
        this.compose(test, THREE.MathUtils.lerp(this.viewCenter, center, amount), THREE.MathUtils.lerp(this.horizontalCenter, horizontal, amount));
        return framed();
      };
      if (!fitsBlend(0) && fitsBlend(1)) {
        let low = 0, high = 1;
        for (let i = 0; i < 6; i++) {
          const mid = (low + high) / 2;
          if (fitsBlend(mid)) high = mid;
          else low = mid;
        }
        this.currentPos.lerp(position, high);
        this.currentLookAt.lerp(look, high);
        this.viewCenter = THREE.MathUtils.lerp(this.viewCenter, center, high);
        this.horizontalCenter = THREE.MathUtils.lerp(this.horizontalCenter,horizontal,high);
      }
    }
    this.impact = THREE.MathUtils.damp(this.impact, 0, 15, dt);
    this.camera.fov = cut ? baseFov : THREE.MathUtils.damp(
      this.camera.fov,
      baseFov + this.impact,
      10,
      dt,
    );
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
    this.compose(this.camera, this.viewCenter, this.horizontalCenter);
    this.camera.updateMatrixWorld(true);
    if (useIndoorLens) {
      if (!this.indoorLensActive) {
        this.indoorLens.centerX = this.horizontalCenter;
        this.indoorLens.centerY = this.viewCenter;
      }
      this.indoorLens.fit(this.camera,points,this.width,this.height,
        {left:sideMargin, right:splitDuel ? .475-sideMargin : 1-sideMargin,
         top:this.safeRect.top+.015, bottom:this.safeRect.bottom-.015},
        dt,cut,false,baseFov);
      this.horizontalCenter = this.indoorLens.centerX;
      this.viewCenter = this.indoorLens.centerY;
    }
    this.indoorLensActive=useIndoorLens;
  }
  public snapshot() {
    return {
      mode: this.mode,
      gameplayView: this.gameplayView,
      position: this.camera.position.toArray(),
      fov: +this.camera.fov.toFixed(2),
      safeRect: this.safeRect,
      subjects: this.subjects.map((p) => {
        const n = p.clone().project(this.camera);
        return {
          x: +((n.x + 1) * 0.5).toFixed(3),
          y: +((1 - n.y) * 0.5).toFixed(3),
        };
      }),
    };
  }
}
