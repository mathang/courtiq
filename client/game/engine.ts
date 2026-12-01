import type { CourseCode } from '../../shared/content/courses';
import * as THREE from 'three';
import { COURT_GEOMETRY } from '../../shared/config/balance';
import { MatchPhase, PlayerSimState } from '../../shared/rules/matchStateMachine';
import { Vector3D } from '../../shared/rules/shot';
import { campaignStunt, moveHeldBall, type CampaignStunt } from './animation/campaignDunk';
import { drawTacticalMeteor } from './animation/meteorFireball';
import { CampaignEffects, FIREWORKS_SECONDS } from './animation/campaignEffects';
import { sameLook, type CampaignLook } from './characters/campaignLook';
export type { CampaignLook } from './characters/campaignLook';
import { getAirPose } from '../../shared/rules/streetMoves';
import { dunkContact } from '../../shared/rules/dunks';
import { BallVisualController } from './animation/ballTrajectory';
import { PlantMarks } from './animation/plantMarks';
import { createIndoorHardwoodCanvas } from './court/indoorHardwood';
import { drawBlacktopPaint } from './court/blacktopPaint';
import { VenueCameras, portraitTurn, type VenueView } from './camera/venueCameras';
import { CourtCameraController, type GameplayView } from './camera/courtCamera';
import { PlayerCharacter3D } from './characters/playerCharacter';
import { CourtIqArena3D } from './court/arena';
import { forecastFloorPosition, paintShotForecast, ShotForecastDecal } from './court/shotForecast';

export type RenderQualityMode = 'high' | 'low' | 'fallback2d';

export interface RenderFrameState {
  phase: MatchPhase;
  coachDefeatSeconds?: number;
  players: [PlayerSimState, PlayerSimState];
  attackerSlot: 0 | 1;
  scores: readonly [number, number];
  shotClockSec: number;
  ballPos: Vector3D;
  blockEligible: boolean;
  reducedMotion: boolean;
  shotForecast?: number | null;
}

export class CourtIqRenderer {
  private container: HTMLElement;
  private qualityMode: RenderQualityMode = 'high';
  public webglAvailable = true;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private cameraCtrl: CourtCameraController | null = null;
  private preferredGameplayView: GameplayView = 'broadcast';
  private readonly venueCameras = new VenueCameras();
  private arena: CourtIqArena3D | null = null;
  private plantMarks: PlantMarks | null = null;
  private tacticalHardwood: HTMLCanvasElement | null = null;
  private tacticalBlacktop: HTMLCanvasElement | null = null;
  private course: CourseCode = 'SPX101';
  private hemisphere: THREE.HemisphereLight | null = null;
  private chars: [PlayerCharacter3D, PlayerCharacter3D] | null = null;
  private ballCtrl: BallVisualController | null = null;
  private forecastDecal: ShotForecastDecal | null = null;
  private currentForecast: number | null = null;
  private campaignLooks: [CampaignLook, CampaignLook] = [{}, {}];
  private dunkTier = 0;
  private finaleTier = 12;
  private fireworkTime = 0;
  private finaleInFlight = false;
  private meteorScale = 0;
  private coachSlump = 0;
  private victoryFireworks = false;
  private activeSignature = 0;
  private campaignEffects: CampaignEffects | null = null;
  private readonly displayedBall = new THREE.Vector3();

  private fallbackCanvas: HTMLCanvasElement | null = null;
  private fallbackCtx: CanvasRenderingContext2D | null = null;
  private fallbackForecastCanvas: HTMLCanvasElement | null = null;
  private fallbackForecastValue: number | null = null;

  private currentPresets: [number, number] = [0, 1];
  private overlayBounds = { top: 0.13, bottom: 0.55 };
  private previousPhase: MatchPhase | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.initWebGLOrFallback();
    window.addEventListener('resize', () => this.handleResize());
  }

  private initWebGLOrFallback(): void {
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: this.qualityMode === 'high',
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(
        this.qualityMode === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.setSize(
        this.container.clientWidth || window.innerWidth,
        this.container.clientHeight || window.innerHeight
      );
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      renderer.shadowMap.enabled = this.qualityMode === 'high';
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.renderer = renderer;
      this.container.innerHTML = '';
      this.container.appendChild(renderer.domElement);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x091324);
      this.scene.fog = new THREE.FogExp2(0x0d1d35, 0.013);

      // Floodlit streetball stadium lighting + real directional shadow map in High quality
      const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.55);
      this.hemisphere = hemi;
      this.scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.75);
      keyLight.position.set(5.8, 14.5, 8.2);
      keyLight.castShadow = this.qualityMode === 'high';
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 34;
      keyLight.shadow.camera.left = -10.5;
      keyLight.shadow.camera.right = 10.5;
      keyLight.shadow.camera.top = 10.5;
      keyLight.shadow.camera.bottom = -10.5;
      keyLight.shadow.bias = -0.0005;
      this.keyLight = keyLight;
      this.scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
      rimLight.position.set(-8.5, 9.5, -6.5);
      this.scene.add(rimLight);

      const warmFill = new THREE.DirectionalLight(0xfdb913, 0.34);
      warmFill.position.set(8.5, 7.5, -7.2);
      this.scene.add(warmFill);

      this.cameraCtrl = new CourtCameraController(
        (this.container.clientWidth || window.innerWidth) /
          Math.max(1, this.container.clientHeight || window.innerHeight)
      );

      this.cameraCtrl.setGameplayView(this.preferredGameplayView);
      this.arena = new CourtIqArena3D(this.qualityMode === 'low');
      this.cameraCtrl.resize(
        this.container.clientWidth || window.innerWidth,
        this.container.clientHeight || window.innerHeight
      );
      const observer = new ResizeObserver(() => this.updateOverlayBounds());
      for (const element of [document.getElementById('hud-top'), document.querySelector('.question-panel'), document.querySelector('.feedback-card')]) {
        if (element) observer.observe(element);
      }
      this.scene.add(this.arena.group);
      this.applyCourse();
      this.forecastDecal = new ShotForecastDecal();
      this.scene.add(this.forecastDecal.mesh);
      this.plantMarks = new PlantMarks();
      this.scene.add(this.plantMarks.mesh);

      this.chars = [
        new PlayerCharacter3D(0, this.currentPresets[0], this.campaignLooks[0]),
        new PlayerCharacter3D(1, this.currentPresets[1], this.campaignLooks[1]),
      ];
      this.scene.add(this.chars[0].root);
      this.scene.add(this.chars[1].root);

      this.campaignEffects = new CampaignEffects();
      this.scene.add(this.campaignEffects.group);
      this.ballCtrl = new BallVisualController();
      this.scene.add(this.ballCtrl.group);
      this.webglAvailable = true;
    } catch {
      this.webglAvailable = false;
      this.qualityMode = 'fallback2d';
      this.initFallback2D();
    }
  }

  private initFallback2D(): void {
    const canvas = this.fallbackCanvas ?? document.createElement('canvas');
    this.container.replaceChildren(canvas);
    canvas.width = this.container.clientWidth || window.innerWidth;
    canvas.height = this.container.clientHeight || window.innerHeight;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.fallbackCanvas = canvas;
    this.fallbackCtx = canvas.getContext('2d');
  }

  public setQualityMode(mode: RenderQualityMode): void {
    const availableMode = this.webglAvailable ? mode : 'fallback2d';
    if (availableMode === this.qualityMode) return;
    this.qualityMode = availableMode;
    if (availableMode === 'fallback2d') {
      this.initFallback2D();
      return;
    }
    if (!this.renderer) {
      this.initWebGLOrFallback();
      return;
    }
    // Switching between the two views should keep the loaded characters, court
    // and observing callbacks alive exactly once, including during a possession.
    if (this.renderer.domElement.parentElement !== this.container) {
      this.container.replaceChildren(this.renderer.domElement);
      this.handleResize();
    }
    this.renderer.setPixelRatio(
      mode === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = mode === 'high';
    if (this.keyLight) {
      this.keyLight.castShadow = mode === 'high';
    }
    this.arena?.setQualityMode(mode === 'low');
  }

  public get gameplayView(): GameplayView { return this.preferredGameplayView; }

  public setGameplayView(view: GameplayView): void {
    this.preferredGameplayView = view;
    this.cameraCtrl?.setGameplayView(view);
  }

  public movementBasis() {
    return this.qualityMode === 'fallback2d' ? null : this.cameraCtrl?.movementBasis() ?? null;
  }

  public get canViewCourtside(): boolean {
    return this.qualityMode !== 'fallback2d' && !!this.renderer && this.webglAvailable;
  }
  public setVenueView(view: VenueView | null): void {
    this.venueCameras.select(view, this.scene);
    this.arena?.setCameraFocus(view === 'surf' || view === 'dolphins' ? view : null);
  }

  public setCourse(course: CourseCode): void {
    if (this.course === course) return;
    this.course = course;
    this.applyCourse();
  }

  private applyCourse(): void {
    const beach = this.course === 'SPX100';
    this.arena?.setCourse(this.course);
    if (this.scene) {
      this.scene.background = new THREE.Color(beach ? 0x88c6e0 : 0x091324);
      this.scene.fog = beach ? new THREE.Fog(0xd7eff3, 22, 87) : new THREE.FogExp2(0x0d1d35, .013);
    }
    if (this.hemisphere) {
      this.hemisphere.groundColor.setHex(beach ? 0x9e8761 : 0x1e293b);
      this.hemisphere.intensity = beach ? 1.35 : 1.20;
    }
    if (this.keyLight) {
      this.keyLight.position.set(beach ? -9 : 5.8, beach ? 10 : 14.5, 8.2);
      this.keyLight.color.setHex(beach ? 0xffe2b5 : 0xfff1dc);
      this.keyLight.intensity = beach ? 2.75 : 1.90;
    }
  }

  public setCampaignLook(human: CampaignLook, boss: CampaignLook, dunkTier = 0, finaleTier = 12): void {
    this.dunkTier = dunkTier;
    this.finaleTier = finaleTier;
    if (!dunkTier) {
      this.fireworkTime = 0;
      this.finaleInFlight = false;
    }
    if (sameLook(this.campaignLooks[0], human) && sameLook(this.campaignLooks[1], boss)) return;
    this.campaignLooks = [{ ...human }, { ...boss }];
    this.rebuildCharacters();
  }

  public setPlayerAppearances(preset0: number, preset1: number): void {
    if (
      this.currentPresets[0] === preset0 &&
      this.currentPresets[1] === preset1
    ) {
      return;
    }
    this.currentPresets = [preset0, preset1];
    this.rebuildCharacters();
  }

  private rebuildCharacters(): void {
    if (this.scene && this.chars) {
      this.scene.remove(this.chars[0].root);
      this.scene.remove(this.chars[1].root);
      this.chars[0].dispose();
      this.chars[1].dispose();
      this.chars = [
        new PlayerCharacter3D(0, this.currentPresets[0], this.campaignLooks[0]),
        new PlayerCharacter3D(1, this.currentPresets[1], this.campaignLooks[1]),
      ];
      this.scene.add(this.chars[0].root);
      this.scene.add(this.chars[1].root);
    }
  }

  public triggerBasketCelebration(isDunk = false): void {
    if (isDunk && this.finaleInFlight) this.fireworkTime = FIREWORKS_SECONDS;
    this.arena?.triggerNetSwish(isDunk);
    this.ballCtrl?.triggerRimBurst(0xfdb913);
    this.cameraCtrl?.triggerImpact('basket');
  }

  public triggerRimMissEffect(): void {
    this.arena?.triggerRimFlex(0.42);
    this.cameraCtrl?.triggerImpact('miss');
  }

  public getPlayerAssetStates(): string[] {
    return this.chars?.map(c => c.assetState) ?? [];
  }
  public getPresentationState() {
    return {
      campaign: { looks: this.campaignLooks, dunkTier: this.dunkTier, activeSignature: this.activeSignature, meteor: this.meteorScale, fireworks: this.fireworkTime > 0, coachSlump: this.coachSlump, victoryFireworks: this.victoryFireworks },
      camera: this.cameraCtrl?.snapshot(),
      gameplayView: this.gameplayView,
      courtsideView: this.venueCameras.view,
      rendering: {
        mode: this.qualityMode,
        drawCalls: this.qualityMode === 'fallback2d' ? 0 : this.renderer?.info.render.calls ?? 0,
        triangles: this.qualityMode === 'fallback2d' ? 0 : this.renderer?.info.render.triangles ?? 0,
      },
      shotForecast: this.currentForecast,
      shotForecastBounds: this.forecastDecal?.screenBounds ?? null,
      shotForecastPlayerOverlap: this.forecastDecal?.playerOverlap ?? null,
      animations: this.chars?.map(c => c.getAnimationState()),
      palms: this.chars?.map(c => c.getPalmPosition()?.toArray() ?? null),
      avatarRoots: this.chars?.map(c => c.root.position.toArray()),
    };
  }
  public consumeFootContacts() {
    return this.chars?.flatMap((c, slot) => c.consumeFootContacts().map(intensity => ({ intensity, slot }))) ?? [];
  }

  public triggerBlockEffect(): void {
    this.arena?.triggerRimFlex(0.62, 'block');
    this.ballCtrl?.triggerRimBurst(0xef4444);
    this.cameraCtrl?.triggerImpact('block');
  }
  private updateOverlayBounds(): void {
    const h = this.container.clientHeight || window.innerHeight;
    const hud = document.getElementById('hud-top')?.getBoundingClientRect();
    const panel = document.querySelector('#question-overlay:not(.hidden) .question-panel, #feedback-overlay:not(.hidden) .feedback-card')
      ?.getBoundingClientRect();
    const top = Math.min(0.3, Math.max(0.09, (hud?.bottom ?? h * 0.1) / h + 0.02));
    this.overlayBounds = {
      top,
      bottom: panel?.height ? Math.max(top + 0.16, Math.min(0.58, panel.top / h - 0.025)) : 0.55
    };
  }

  public handleResize(): void {
    this.updateOverlayBounds();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    if (this.renderer && this.cameraCtrl) {
      this.renderer.setSize(w, h);
      this.cameraCtrl.resize(w, h);
    }
    if (this.fallbackCanvas) {
      this.fallbackCanvas.width = w;
      this.fallbackCanvas.height = h;
    }
  }

  public renderFrame(
    state: RenderFrameState,
    realDeltaSec: number,
    nowSec: number,
    draw = true
  ): void {
    this.currentForecast = state.shotForecast ?? null;
    const attacker = state.players[state.attackerSlot];
    const seconds = state.coachDefeatSeconds ?? 0;
    this.coachSlump = Math.min(1, seconds / .88);
    this.victoryFireworks = seconds > 1.45 && seconds < 3.87;
    const tier = attacker.campaignDunkLevel ?? 0;
    this.finaleInFlight = tier === this.finaleTier && attacker.finishKind === 'dunk';
    const stunt = campaignStunt(attacker, tier, this.finaleTier, state.reducedMotion);
    this.meteorScale = stunt?.fireball ?? 0;
    this.activeSignature = stunt ? tier : 0;
    this.fireworkTime = state.reducedMotion || state.phase === 'Lobby' ? 0 : Math.max(0, this.fireworkTime - realDeltaSec);
    this.displayedBall.copy(state.ballPos);
    // Slow-motion presentation clock scaling during QuestionReady & Duel (Section 9)
    const presentationScale =
      state.phase === 'QuestionReady' || state.phase === 'Duel' ? 0.14 : 1.0;
    const presentationDeltaSec = realDeltaSec * presentationScale;
    if (this.previousPhase !== state.phase) {
      this.previousPhase = state.phase;
      this.updateOverlayBounds();
    }

    if (
      this.qualityMode === 'fallback2d' ||
      !this.webglAvailable ||
      !this.renderer ||
      !this.scene ||
      !this.cameraCtrl ||
      !this.arena ||
      !this.chars ||
      !this.ballCtrl
    ) {
      if (stunt) {
        const air = getAirPose(attacker);
        moveHeldBall(this.displayedBall, stunt, new THREE.Vector3(air.x, 0, air.z));
      }
      if (draw) this.renderFallback2D(state, stunt);
      return;
    }

    this.setPlayerAppearances(
      state.players[0].appearancePreset,
      state.players[1].appearancePreset
    );

    const anyOnFire = state.players[0].onFire || state.players[1].onFire;

    this.arena.updateScoreboard({
      p0Name: state.players[0].pseudonym,
      p1Name: state.players[1].pseudonym,
      score0: state.scores[0],
      score1: state.scores[1],
      shotClockSec: state.shotClockSec,
      attackerSlot: state.attackerSlot,
      onFire: anyOnFire,
      comboCount: attacker.trickCombo,
    });
    this.arena.update(realDeltaSec, nowSec, state.reducedMotion, {
      handlerX: attacker.x,
      handlerZ: attacker.z,
      phase: state.phase,
      shotClockSec: state.shotClockSec,
      onFire: anyOnFire,
    });

    this.chars[0].update({
      sim: state.players[0],
      stunt: state.attackerSlot === 0 ? stunt : undefined,
      isAttacker: state.attackerSlot === 0,
      indoorFloor: this.course === 'SPX101',
      showBlockEligibleRing: state.blockEligible,
      presentationDeltaSec,
      realDeltaSec,
      ballPosition: state.ballPos,
    });
    this.chars[1].update({
      sim: state.players[1],
      stunt: state.attackerSlot === 1 ? stunt : undefined,
      slump: this.coachSlump,
      isAttacker: state.attackerSlot === 1,
      indoorFloor: this.course === 'SPX101',
      showBlockEligibleRing: state.blockEligible,
      presentationDeltaSec,
      realDeltaSec,
      ballPosition: state.ballPos,
    });

    if (stunt) moveHeldBall(this.displayedBall, stunt, this.chars[state.attackerSlot].courtPosition);
    this.arena.setBackboardVisible(this.fireworkTime <= .52);
    this.campaignEffects?.updateVictory(seconds);
    this.campaignEffects?.update(this.fireworkTime, stunt, this.displayedBall, state.reducedMotion);
    const contact = dunkContact(attacker);
    this.ballCtrl.update({
      pos: this.displayedBall,
      phase: state.phase,
      reducedMotion: state.reducedMotion,
      deltaSec: realDeltaSec,
      onFire: attacker.onFire || this.meteorScale > .01,
      comboCount: attacker.trickCombo,
      meteorMorph: this.meteorScale,
      heldForDunk: contact.hands !== 'free' && contact.phase !== 'released',
    });

    this.plantMarks?.update(state.players, realDeltaSec, this.course === 'SPX100' && state.phase === 'Possession' && !state.reducedMotion);

    this.cameraCtrl.update({
      phase: state.phase,
      players: state.players,
      attackerSlot: state.attackerSlot,
      ballPos: this.displayedBall,
      meteorBounds: this.campaignEffects?.meteorBounds,
      reducedMotion: state.reducedMotion,
      deltaSec: realDeltaSec,
      coastalCourt: this.course === 'SPX100',
      safeTop: this.overlayBounds.top,
      safeBottom: this.overlayBounds.bottom,
    });

    const venueCamera = this.venueCameras.view && state.phase === 'Lobby' && this.canViewCourtside;
    const portrait = venueCamera && (this.venueCameras.view==='player' || this.venueCameras.view==='rival') ? this.venueCameras.view : null;
    this.ballCtrl.group.visible = !portrait;
    if (portrait) {
      this.chars[0].poseCourtside(portraitTurn.player, state.reducedMotion ? 0 : Math.sin(nowSec * 1.3));
      this.chars[1].poseCourtside(portraitTurn.rival, state.reducedMotion ? 0 : Math.sin(nowSec * 1.2 + 1.6));
    }
    if (venueCamera) {
      this.venueCameras.update(state.players, this.cameraCtrl.camera.aspect, realDeltaSec, state.reducedMotion);
    }
    if (draw) {
      this.forecastDecal?.update(attacker, state.players[state.attackerSlot === 0 ? 1 : 0],
        this.currentForecast, this.cameraCtrl.camera, this.course === 'SPX101' ? .78 : 1, this.movementBasis());
      this.renderer.render(this.scene, venueCamera ? this.venueCameras.camera : this.cameraCtrl.camera);
    }
  }

  private renderFallback2D(state: RenderFrameState, stunt?: CampaignStunt): void {
    if (!this.fallbackCanvas || !this.fallbackCtx) return;
    const ctx = this.fallbackCtx;
    const w = this.fallbackCanvas.width;
    const h = this.fallbackCanvas.height;

    const beach = this.course === 'SPX100';
    const coast = ctx.createLinearGradient(0, 0, 0, h);
    coast.addColorStop(0, '#57a7bc');
    coast.addColorStop(.16, '#408d97');
    coast.addColorStop(.17, '#bbaa87');
    coast.addColorStop(1, '#746f59');
    ctx.fillStyle = beach ? coast : '#091324';
    ctx.fillRect(0, 0, w, h);

    const courtSize = Math.min(w * 0.85, h * 0.65);
    const ox = (w - courtSize) * 0.5;
    const finisher = state.players[state.attackerSlot];
    const dunking = finisher.finishKind === 'dunk';
    const liftScale = dunking ? courtSize / 28 : 0;
    const floorOffset = (z: number) => ((z + 6.5) / 14) * (courtSize * .88);
    const meteorRadiusPx = this.meteorScale * Math.max(18,Math.min(28,courtSize*.041));
    let oy = h * 0.1;
    if (dunking) {
      const air = getAirPose(finisher);
      const highest = Math.min(floorOffset(air.z) - (air.y + .95) * liftScale,
        floorOffset(this.displayedBall.z) - this.displayedBall.y * liftScale);
      // Keep the merged core below the two single-line play callouts at takeoff.
      const callouts = state.phase === 'QuestionReady' ? 38 * this.meteorScale : 0;
      const padding = Math.max(16, 6 + 1.4 * meteorRadiusPx);
      oy = Math.max(oy, h * this.overlayBounds.top + padding + callouts - highest);
    }

    const mx = courtSize / 15, mz = courtSize * .88 / 14;
    if (beach) {
      if (!this.tacticalBlacktop) {
        this.tacticalBlacktop = document.createElement('canvas');
        this.tacticalBlacktop.width = this.tacticalBlacktop.height = 768;
        const surface = this.tacticalBlacktop.getContext('2d');
        if (surface) drawBlacktopPaint(surface, this.tacticalBlacktop.width);
      }
      ctx.drawImage(this.tacticalBlacktop, ox - 1.7 * mx, oy - 1.5 * mz, mx * 18.4, mz * 16.8);
    } else {
      this.tacticalHardwood ??= createIndoorHardwoodCanvas(768);
      ctx.drawImage(this.tacticalHardwood, ox - 1.7 * mx, oy - 1.5 * mz, mx * 18.4, mz * 16.8);
    }
    const toX = (wx: number) => ox + ((wx + 7.5) / 15) * courtSize;
    const toY = (wz: number) => oy + floorOffset(wz);

    if (beach) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(ox, oy, courtSize, courtSize * 0.88);

      const paint = COURT_GEOMETRY.paint;
      ctx.fillStyle = '#256965';
      ctx.fillRect(toX(paint.minX), toY(paint.minZ), toX(paint.maxX) - toX(paint.minX), toY(paint.maxZ) - toY(paint.minZ));
      ctx.strokeRect(toX(paint.minX), toY(paint.minZ), toX(paint.maxX) - toX(paint.minX), toY(paint.maxZ) - toY(paint.minZ));

      // 3PT arc
      ctx.beginPath();
      ctx.arc(
        toX(COURT_GEOMETRY.hoopX),
        toY(COURT_GEOMETRY.hoopZ),
        (COURT_GEOMETRY.threePointRadiusM / 15) * courtSize,
        0.15 * Math.PI,
        0.85 * Math.PI
      );
      ctx.stroke();

    }

    // Show the glass in elevation so the self-pass has a visible point of contact.
    if (dunking && finisher.dunkStyle === 'backboard-self-oop') {
      const x = toX(COURT_GEOMETRY.hoopX), y = toY(COURT_GEOMETRY.backboardZ);
      ctx.fillStyle = 'rgba(177,221,231,.35)';
      ctx.strokeStyle = '#e7f8ff';
      ctx.lineWidth = 2;
      ctx.fillRect(x - .91 * mx, y - 3.92 * liftScale, 1.82 * mx, 1.08 * liftScale);
      ctx.strokeRect(x - .91 * mx, y - 3.92 * liftScale, 1.82 * mx, 1.08 * liftScale);
      ctx.strokeRect(x - .295 * mx, y - 3.5 * liftScale, .59 * mx, .45 * liftScale);
    }

    // Hoop
    ctx.fillStyle = '#ff5722';
    ctx.beginPath();
    ctx.arc(
      toX(COURT_GEOMETRY.hoopX),
      toY(COURT_GEOMETRY.hoopZ) - COURT_GEOMETRY.hoopY * liftScale,
      9,
      0,
      Math.PI * 2
    );
    ctx.fill();

    if (this.currentForecast !== null) {
      const floor = forecastFloorPosition(state.players[state.attackerSlot]);
      const width = Math.max(92, courtSize * 0.24);
      const height = width * 0.625;
      ctx.save();
      ctx.translate(toX(floor.x) - width / 2, toY(floor.z) - height / 2);
      ctx.scale(width / 512, height / 320);
      // Paint on a separate surface so its transparent corners leave the floor intact.
      const decal = this.fallbackForecastCanvas ??= document.createElement('canvas');
      if (this.fallbackForecastValue !== this.currentForecast) {
        decal.width = 512;
        decal.height = 320;
        const decalContext = decal.getContext('2d');
        if (decalContext) paintShotForecast(decalContext, this.currentForecast);
        this.fallbackForecastValue = this.currentForecast;
      }
      ctx.drawImage(decal, 0, 0);
      ctx.restore();
    }

    // Players
    for (const slot of [0, 1] as const) {
      const p = state.players[slot];
      const signature = this.activeSignature && slot === state.attackerSlot;
      const air = dunking ? getAirPose(p) : { x: p.x, y: 0, z: p.z };
      const px = toX(air.x);
      const floorY = toY(air.z);
      const py = floorY - (air.y + .95) * liftScale;
      if (dunking) {
        ctx.fillStyle = 'rgba(38,28,20,.32)';
        ctx.beginPath();
        ctx.ellipse(px, floorY, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const morph = signature ? this.meteorScale : 0;
      if (morph >= .999) continue;
      ctx.save();
      if (morph > 0) {
        ctx.translate(px,py);ctx.scale(1-morph,1-morph);ctx.translate(-px,-py);
      }
      if (signature && stunt) {
        const rotation = stunt.turn;
        // Project a rotating jersey into the top-down plane; names remain upright.
        const shoulder = new THREE.Vector3(1, 0, 0).applyQuaternion(rotation);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rotation);
        ctx.translate(px, py);
        ctx.rotate(Math.atan2(shoulder.z, shoulder.x));
        ctx.scale(1, .55 + .45 * Math.abs(up.y));
        ctx.translate(-px, -py);
      }
      const look = this.campaignLooks[slot];
      ctx.fillStyle = look.jersey ?? (slot === 0 ? '#fdb913' : '#38bdf8');
      ctx.beginPath();
      ctx.arc(px, py, 14, 0, Math.PI * 2);
      ctx.fill();
      if (look.shorts) {
        ctx.fillStyle = look.shorts;
        ctx.fillRect(px - 9, py + 6, 18, 5);
      }
      if (look.hair && look.hairStyle !== 'bald') {
        ctx.fillStyle = look.hair;
        ctx.fillRect(px - 9, py - 13, 18, 4);
        if (look.rewardHair === 'puffs') {
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(px + side * 7, py - 14, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      if (look.headband && look.headband !== 'none') {
        ctx.fillStyle = look.headband;
        ctx.fillRect(px - 9, py - 9, 18, 2);
      }
      if (look.armSleeve && look.armSleeve !== 'none') {
        ctx.fillStyle = look.armSleeve;
        ctx.fillRect(px + 10, py - 4, 5, 9);
      }
      if (look.shoes) {
        ctx.fillStyle = look.shoes;
        ctx.fillRect(px - 12, py + 10, 9, 4);
        ctx.fillRect(px + 3, py + 10, 9, 4);
      }
      ctx.restore();
      if (morph > .18) continue;
      ctx.fillStyle = look.jersey && new THREE.Color(look.jersey).getHSL({ h: 0, s: 0, l: 0 }).l < .35
        ? '#ffffff' : '#091324';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(look.jerseyNumber?.toString() ?? p.pseudonym.slice(0, 4), px, py + 4);
    }

    const bx=toX(this.displayedBall.x), by=toY(this.displayedBall.z) - this.displayedBall.y * liftScale;
    if (this.meteorScale < .999) {
      ctx.fillStyle='#ea580c';
      ctx.beginPath(); ctx.arc(bx,by,dunking ? 6 : 8 + this.displayedBall.y * 1.5,0,Math.PI*2);ctx.fill();
    }
    const wake=stunt?.meteorWake;
    if (wake) {
      drawTacticalMeteor(ctx,bx,by,meteorRadiusPx,
        wake.direction.x*mx,wake.direction.z*mz-wake.direction.y*liftScale,wake.seconds,state.reducedMotion);
    }
    if (this.victoryFireworks) {
      const time = (state.coachDefeatSeconds ?? 0) - 1.45;
      for (const [index, position] of [[-5, -4], [5, -4], [-4, 1], [4, 1], [0, -5]].entries()) {
        const age = time - index * .2;
        if (age < 0 || age > 1.4) continue;
        for (let spark = 0; spark < 24; spark++) {
          const angle = spark * 2.39996;
          ctx.fillStyle = ['#fff1a0', '#ff83a0', '#56e5ff', '#c6ff9a', '#d6abff'][index];
          ctx.fillRect(toX(position[0]) + Math.cos(angle) * age * courtSize / 7,
            toY(position[1]) + Math.sin(angle) * age * courtSize / 7, 4, 4);
        }
      }
    }
    if (this.fireworkTime > 0) {
      const age = FIREWORKS_SECONDS - this.fireworkTime;
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.fireworkTime * 2);
      for (let i = 0; i < 36; i++) {
        const angle = i * 2.39996;
        const distance = (.12 + (i % 5) * .018) * age * courtSize;
        ctx.fillStyle = ['#ffe055','#ff6585','#5de8ff'][i % 3];
        ctx.fillRect(toX(COURT_GEOMETRY.hoopX) + Math.cos(angle) * distance,
          toY(COURT_GEOMETRY.hoopZ) + Math.sin(angle) * distance + age * age * 9, 4, 4);
      }
      ctx.restore();
    }

    // Compatibility notice banner
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      this.webglAvailable
        ? '2D Tactical Court Mode Active (Switch to 3D Arena in Settings)'
        : 'WebGL Unavailable — Running 2D Tactical Court & Question Practice Fallback',
      w * 0.5,
      oy + courtSize * 0.88 + 24
    );
  }
}
